import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

import { checkEditorFill } from './smoke-editor-fill.mjs'
import { checkArticlePlatforms, checkWechatArticle } from './smoke-article-platforms.mjs'
import { checkPasteEditors } from './smoke-paste-editors.mjs'
import { editorMessages } from '../apps/extension/src/editor-access.js'
import { mcpPopupMessages } from '../apps/extension/src/mcp-popup-messages.js'
import { platformSessions } from '../apps/extension/src/platform-sessions.js'
import { prepareToutiaoArticle } from '../packages/core/src/platforms/toutiao-article.js'
import { syncZhihuContent } from '../packages/core/src/platforms/zhihu.js'

const extension = resolve(process.argv[2] ?? 'apps/extension/dist')
const server = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' })
  const preview = '<div id="preview"><div id="output"></div></div>'
  if (req.url === '/self-hosted/editor/') {
    const layout = '<div id="editor"></div>' + preview
    res.end(`<!doctype html><title>Custom editor</title><div id="app"></div>
      <script>setTimeout(() => { document.getElementById('app').innerHTML = ${JSON.stringify(layout)} }, 1200)</script>`)
  } else if (req.url === '/legacy/') {
    res.end(`<!doctype html><div id="app"><textarea id="editor"></textarea>${preview}</div>`)
  } else if (req.url === '/embed/') {
    res.end(`<!doctype html><title>Embedded editor host</title>
      <iframe id="editor-frame" src="/legacy/"></iframe>`)
  } else {
    res.end(`<!doctype html><title>微信 Markdown 编辑器 | Doocs</title>
      <meta name="keywords" content="doocs,markdown-editor">
      <meta name="description" content="Wechat Markdown Editor">
      <div id="app"><div id="editor" class="codemirror-container"><div class="cm-editor"></div></div>
      <div id="preview"></div></div>`)
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')

let context
try {
  context = await chromium.launchPersistentContext('', {
    ...(process.env.COSE_CHROME_EXECUTABLE_PATH
      ? { executablePath: process.env.COSE_CHROME_EXECUTABLE_PATH }
      : { channel: 'chromium' }),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  })
  const page = await context.newPage()
  const origin = `http://127.0.0.1:${server.address().port}`
  for (const url of [origin, origin.replace('127.0.0.1', 'localhost'), `${origin}/legacy/`]) {
    await page.goto(url)
    await assertUntrusted(page)
  }
  await page.goto(`${origin}/self-hosted/editor/`)
  await page.locator('#app #preview #output').waitFor({ state: 'attached' })
  await assertUntrusted(page)

  await page.goto(`${origin}/embed/`)
  await assertUntrusted(page)
  await assertUntrusted(page.frames().find(frame => frame.url().endsWith('/legacy/')))

  // This host needs the account cache script, but must not acquire editor capabilities.
  await context.route('https://*.huaweicloud.com/**', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<div id="editor"></div><div id="preview"></div>',
    })
  )
  await page.goto('https://smoke.huaweicloud.com/')
  await assertUntrusted(page)

  const officialEditor = 'https://md.doocs.org/'
  const frameMarkup = '<iframe id="editor-frame" src="/legacy/"></iframe>'
  const foreignContainer = officialEditor + 'foreign-container/'
  const nestedEditor = 'https://smoke.csdn.net/nested/'
  await page.route(foreignContainer, route =>
    route.fulfill({ contentType: 'text/html', body: `<iframe src="${nestedEditor}"></iframe>` })
  )
  await page.route(officialEditor + 'legacy/', route =>
    route.fulfill({ contentType: 'text/html', body: '<title>Inner MD</title>' })
  )
  await page.route(officialEditor, route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Official editor</title>' + frameMarkup,
    })
  )
  await page.goto(officialEditor)
  await page.waitForFunction(() => typeof window.$cose?.getPlatforms === 'function')
  const platforms = await page.evaluate(() => window.$cose.getPlatforms())
  assert.ok(
    platforms.some(p => p.uid === 'wechat'),
    'The editor API must expose WeChat'
  )

  // getPlatforms() reads a page-side list. Also exercise the message bridge to the worker.
  const reply = await page.evaluate(() => {
    return new Promise((resolve, reject) => {
      const requestId = 'smoke-platforms'
      const timeout = setTimeout(() => reject(new Error('No response from the COSE worker')), 10000)
      window.addEventListener('message', function receive(event) {
        if (event.source !== window || event.data?.source !== 'cose-extension') return
        if (event.data.requestId !== requestId) return
        window.removeEventListener('message', receive)
        clearTimeout(timeout)
        resolve(event.data)
      })
      window.postMessage({ source: 'cose-page', type: 'GET_PLATFORMS', requestId }, location.origin)
    })
  })
  assert.ifError(reply.error ?? reply.result?.error)
  assert.ok(
    reply.result?.platforms?.some(p => p.id === 'wechat'),
    'The worker must expose WeChat'
  )
  for (const platform of platforms) {
    const workerPlatform = reply.result.platforms.find(item => item.id === platform.uid)
    assert.ok(workerPlatform, `Missing platform: ${platform.uid}`)
    assert.equal(workerPlatform.type, platform.type, `Progress key for ${platform.uid}`)
    assert.ok(workerPlatform.title, `Missing title for ${platform.uid}`)
  }
  await checkEmbeddedEditor(page)
  console.log('COSE opens the bridge on official MD and rejects lookalike pages')
  await checkEditorLogout(context, page)
  await checkPopupLanguages(context, page)
  await checkRichText(context, page)
  await checkWechatArticle(context, page, syncPost)
  await checkEditorFill(context, page, syncPost)
  await checkPasteEditors(context, page, syncPost)
  await checkArticlePlatforms(context, page, syncPost)

  // Use a pre-granted platform host so the popup can exercise real origin grants
  // and dynamic script registration without a native browser permission prompt.
  await context.route(/^https:\/\/smoke\.csdn\.net(:8443)?\//, route =>
    route.fulfill({
      contentType: 'text/html',
      body:
        '<html lang="zh-CN"><meta charset="utf-8"><title>微信 Markdown 编辑器</title><div id="app"><div id="editor"></div><div id="preview"><div id="output"></div></div></div>' +
        (route.request().url() === 'https://smoke.csdn.net/editor/'
          ? frameMarkup + `<iframe src="${foreignContainer}"></iframe>`
          : ''),
    })
  )
  await page.goto('https://smoke.csdn.net/editor/')
  await assertUntrusted(page)
  await assertUntrusted(page.frame({ url: 'https://smoke.csdn.net/legacy/' }))
  await setEditorAccess(page, true)
  // Check already-open frames as well as frames registered for future navigations.
  await checkEmbeddedEditor(page)
  await page.reload()
  await page.waitForFunction(() => typeof window.$cose?.getPlatforms === 'function')
  const embedded = await checkEmbeddedEditor(page)
  // Both origins are trusted independently. Neither grant applies to a cross-origin embed.
  await assertUntrusted(page.frame({ url: foreignContainer }))
  // Matching the top-level origin alone is insufficient with an untrusted intermediary.
  await assertUntrusted(page.frame({ url: nestedEditor }))
  assert.ok(platforms.some(p => p.uid === 'devto'))
  assert.ok(reply.result.platforms.some(p => p.id === 'devto'))
  const { connect, embeddedConnect } = await checkDevto(context, page, embedded)
  await setEditorAccess(page, false)
  await connect.waitFor({ state: 'hidden' })
  await embeddedConnect.waitFor({ state: 'hidden' })
  await assertUntrusted(page, { revoked: true })
  await assertUntrusted(embedded, { revoked: true })
  await page.reload()
  await assertUntrusted(page)
  console.log('Self-hosted access is origin-specific and revocation stops the active bridge')

  const first = 'https://example.com/first.png'
  const second = 'https://example.com/second.png'
  const prepared = await page.evaluate(
    prepareToutiaoArticle,
    `<p>Before<img src="${first}">Between</p>
     <div class="katex-block"><svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"
     viewBox="0 0 40 30"><text x="2" y="20">x=y</text></svg></div>
     <p><img src="${second}">After</p>`
  )
  assert.deepEqual(
    prepared.images.map(image => image.src),
    [first, undefined, second]
  )
  assert.match(prepared.images[1].dataUrl, /^data:image\/png;base64,/)
  assert.doesNotMatch(prepared.html, /<img\b/)
  assert.ok(prepared.html.indexOf('Before') < prepared.html.indexOf(prepared.images[0].marker))
  assert.ok(prepared.html.indexOf(prepared.images[0].marker) < prepared.html.indexOf('Between'))
  assert.ok(prepared.html.indexOf(prepared.images[2].marker) < prepared.html.indexOf('After'))
  console.log('Toutiao queues ordinary images and rendered formulas in article order')

  await checkZhihu(context)
  console.log('Zhihu checks saved images before reloading and preserves incomplete drafts')
} finally {
  await context?.close()
  server.close()
}

async function checkEmbeddedEditor(page) {
  const frame = page.frame({ url: new URL('/legacy/', page.url()).href })
  assert.ok(frame, 'Missing same-origin editor frame')
  await frame.waitForFunction(() => typeof window.$cose?.getPlatforms === 'function')
  assert.ok(await frame.evaluate(() => window.$cose.getPlatforms().some(p => p.uid === 'wechat')))
  // getPlatforms is local. This second request also verifies background authorization.
  assert.ok(
    await frame.evaluate(async () => (await window.$cose.getLogoutPlatforms()).includes('zhihu'))
  )
  return frame
}

async function openDevtoForm(editor) {
  // An extension frame cannot rely on document.referrer (empty in Firefox).
  const setup = await editor.evaluate(() => {
    const frame = document.createElement('iframe')
    frame.id = 'devto-form'
    frame.referrerPolicy = 'no-referrer'
    frame.src = window.$cose.getDevtoSetupUrl()
    document.body.append(frame)
    return frame.src
  })
  assert.ok(setup.startsWith('chrome-extension:') && setup.endsWith('/devto-connect.html'))
  const connect = editor.frameLocator('#devto-form').locator('#devtoConnect')
  await connect.waitFor({ state: 'visible' })
  return connect
}

async function assertUntrusted(page, { revoked = false } = {}) {
  assert.ok(page, 'Missing untrusted page or frame')
  const state = await page.evaluate(async () => {
    let answered = false
    function receive(event) {
      if (event.data?.source !== 'cose-extension') return
      if (event.data.requestId === 'untrusted-page' || event.data.type === 'PLATFORM_STATUS_UPDATE')
        answered = true
    }
    window.addEventListener('message', receive)
    for (const type of [
      'CHECK_PLATFORM_STATUS',
      'CHECK_PLATFORM_STATUS_PROGRESSIVE',
      'SYNC_TO_PLATFORM',
    ]) {
      window.postMessage(
        {
          source: 'cose-page',
          type,
          requestId: 'untrusted-page',
          payload: { platforms: [{ id: 'devto' }], platformId: 'devto', content: {} },
        },
        location.origin
      )
    }
    await new Promise(resolve => setTimeout(resolve, 500))
    window.removeEventListener('message', receive)
    return {
      api: typeof window.$cose,
      loaded: performance
        .getEntriesByType('resource')
        .some(({ name }) => name.endsWith('/bundles/inject.js')),
      answered,
    }
  })
  assert.equal(state.answered, false, `Unexpected reply to ${page.url()}`)
  // Revocation disables messaging even if a page keeps a reference to the old API.
  assert.equal(state.api, 'undefined')
  if (!revoked) assert.equal(state.loaded, false)
}

async function checkEditorLogout(context, page) {
  const platforms = await page.evaluate(() => window.$cose.getLogoutPlatforms())
  assert.deepEqual(
    platforms,
    platformSessions.map(platform => platform.id)
  )

  const url = 'https://smoke.zhihu.com/'
  await context.addCookies([
    { url, name: 'z_c0', value: 'test-only', httpOnly: true },
    { url, name: 'theme', value: 'dark' },
  ])
  for (const accept of [false, true]) {
    let message
    page.once('dialog', dialog => {
      message = dialog.message()
      return accept ? dialog.accept() : dialog.dismiss()
    })
    const result = await page.evaluate(() => window.$cose.clearPlatformSession('zhihu', 'zh-CN'))
    assert.match(message, /退出.*知乎/)
    assert.equal(result.status, accept ? 'cleared' : 'cancelled')
    const cookies = await context.cookies(url)
    assert.equal(
      cookies.some(cookie => cookie.name === 'z_c0'),
      !accept
    )
    assert.equal(cookies.find(cookie => cookie.name === 'theme')?.value, 'dark')
  }
  console.log('MD logout respects cancellation and clears only the selected login cookie')
}

async function checkPopupLanguages(context, page) {
  const popup = await context.newPage()
  const worker = context.serviceWorkers()[0]
  const url = new URL('/popup.html', worker.url()).href
  await popup.setViewportSize({ width: 320, height: 600 })
  await page.bringToFront()
  const locales = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'es-ES', 'fr-FR', 'de-DE', 'ru-RU', 'pt-BR']
  for (const locale of locales) {
    await page.evaluate(lang => {
      document.documentElement.lang = lang
    }, locale)
    await popup.goto(url)
    await popup.locator('#mcpPanel:not([hidden])').waitFor()
    assert.equal(await popup.locator('html').getAttribute('lang'), locale)
    assert.equal(await popup.locator('h1').textContent(), editorMessages[locale].title)
    assert.equal(
      await popup.locator('#editor-access summary').textContent(),
      editorMessages[locale].summary
    )
    assert.equal(await popup.locator('#sessionSummary, #sessionPlatform, #clearSession').count(), 0)
    assert.equal(await popup.getByText('Log out', { exact: true }).count(), 0)
    assert.equal(
      await popup.locator('#mcpPanel > summary').textContent(),
      mcpPopupMessages[locale].title
    )
    await popup.locator('details').evaluateAll(items =>
      items.forEach(item => {
        item.open = true
      })
    )
    await popup.locator('#toggleMcpSetup').click()
    const labels = await popup
      .locator('h1, summary, .editor-intro, #openOfficial, [data-mcp]')
      .allTextContents()
    for (const label of labels) {
      assert.ok(label.trim(), 'Missing popup label for ' + locale)
      assert.doesNotMatch(label, /undefined|\{editor\}/)
      if (!/^(zh|ja)/.test(locale)) assert.doesNotMatch(label, /\p{Script=Han}/u)
    }
    assert.ok(
      (await popup.locator('#mcpSetupText').inputValue()).startsWith(
        mcpPopupMessages[locale].setupPrompt
      )
    )
    assert.ok(
      await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Horizontal overflow: ' + locale
    )
  }
  await popup.close()
  console.log('COSE popup follows all nine MD languages without a separate logout panel')
}

async function setEditorAccess(page, allow) {
  const context = page.context()
  const worker = context.serviceWorkers()[0]
  const origin = new URL(page.url()).origin
  const popup = await context.newPage()
  await page.bringToFront()
  await popup.goto(new URL('/popup.html', worker.url()).href)
  await popup.locator('#editor-access').evaluate(details => {
    details.open = true
  })
  const revoke = popup.locator(`#trusted-editors button[data-origin="${origin}"]`)
  if (allow) {
    await popup.locator('#editor-origin').filter({ hasText: origin }).waitFor()
    assert.equal(await popup.locator('#authorize-editor').textContent(), '授权此站点')
    await assertUntrusted(page)
    await popup.locator('#authorize-editor').click()
    await revoke.waitFor()
    await page.waitForFunction(() => typeof window.$cose?.addTask === 'function')
  } else {
    await revoke.click()
    await revoke.waitFor({ state: 'detached' })
  }
  await popup.close()
}

function syncPost(page, uid, post) {
  return page.evaluate(
    ({ uid, post }) =>
      new Promise(resolve => {
        let account
        window.$cose.addTask(
          { post, accounts: [{ uid, checked: true }] },
          status => {
            account = status.accounts[0]
          },
          () => resolve(account)
        )
      }),
    { uid, post }
  )
}

async function checkRichText(context, page) {
  await context.route('https://card.weibo.com/**', route =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<textarea placeholder="标题"></textarea><div class="ProseMirror" contenteditable="true"></div>',
    })
  )
  const post = {
    title: 'Title <b>as text</b>',
    content:
      '<p><strong onclick="void(0)">Formatted</strong><a href="javascript:void(0)">link</a></p>',
  }
  // A tab opened by the worker may navigate before Playwright attaches.
  // Start with a routed tab so no draft can reach the real service.
  const draft = await context.newPage()
  await draft.goto('https://card.weibo.com/article/v5/editor#/draft')
  await page.bringToFront()
  const worker = context.serviceWorkers()[0]
  await worker.evaluate(async url => {
    const tab = (await chrome.tabs.query({})).find(tab => tab.url === url)
    if (!tab) throw new Error('Missing fixture tab')
    globalThis.createTab = chrome.tabs.create
    chrome.tabs.create = async options => {
      if (options.url !== url) throw new Error('Unexpected destination')
      return tab
    }
  }, draft.url())
  try {
    const result = await syncPost(page, 'weibo', post)
    assert.equal(result.status, 'done', result.error)
  } finally {
    await worker.evaluate(() => {
      chrome.tabs.create = globalThis.createTab
      delete globalThis.createTab
    })
  }
  assert.equal(await draft.locator('textarea').inputValue(), post.title)
  const article = draft.locator('.ProseMirror')
  assert.equal(await article.locator('p strong').textContent(), 'Formatted')
  assert.equal(await article.locator('[onclick], [href^="javascript:"]').count(), 0)
  const sanitized = await worker.evaluate(() =>
    chrome.runtime.sendMessage({
      type: 'OFFSCREEN_SANITIZE_ARTICLE',
      payload: {
        body: '<p style="color: teal">Text<img src="https://example.org/photo.jpg" onerror="bad()"></p><script>bad()</script><style>body{display:none}</style><iframe srcdoc="other"></iframe>',
        wechatHtml:
          '<mjx-container jax="SVG"><svg viewBox="0 0 16 16"><defs><path id="glyph" d="M0,0 L0,1"/></defs><use href="#glyph"/><use href="https://example.org/other.svg#g"/></svg></mjx-container><p style="background:url(https://example.org/pixel)">Safe text</p>',
      },
    })
  )
  assert.match(sanitized.body, /color: teal/)
  assert.match(sanitized.body, /photo\.jpg/)
  assert.doesNotMatch(sanitized.body, /onerror|<script|<style|<iframe|srcdoc/i)
  assert.match(sanitized.wechatHtml, /<mjx-container jax="SVG">/)
  assert.match(sanitized.wechatHtml, /<use href="#glyph"/)
  assert.doesNotMatch(sanitized.wechatHtml, /other\.svg|pixel/)
  await draft.close()
  console.log('COSE preserves article formatting and strips unsafe markup in the Weibo editor')
}

async function checkZhihu(context) {
  const page = await context.newPage()
  const image = 'https://pica.zhimg.com/test.png'
  const draftUrl = 'https://zhuanlan.zhihu.com/p/123/edit'
  await page.route(draftUrl, route =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<textarea placeholder="请输入标题"></textarea>
        <div class="public-DraftEditor-content" contenteditable="true"></div>
        <button hidden>确认并解析</button><button hidden>确认</button>`,
    })
  )

  for (const scenario of ['loaded', 'failed', 'missing', 'missing-text', 'text']) {
    await page.goto(draftUrl)
    await page.clock.install()
    await page.evaluate(
      ({ scenario, image }) => {
        const editor = document.querySelector('[contenteditable="true"]')
        const [parse, confirm] = document.querySelectorAll('button')
        editor.addEventListener('paste', event => {
          event.preventDefault()
          if (scenario === 'text') {
            editor.textContent = event.clipboardData.getData('text/plain')
            return
          }
          parse.hidden = false
        })
        parse.onclick = () => {
          parse.hidden = true
          confirm.hidden = false
        }
        confirm.onclick = () => {
          confirm.hidden = true
          // Simulate the editor remounting after parsing.
          const rendered = editor.cloneNode()
          rendered.innerHTML = '<p>Article text</p>'
          editor.replaceWith(rendered)
          let count = 0
          window.fetch = async url => {
            if (url !== '/api/articles/123/draft') throw new Error('Unexpected API URL')
            return Response.json({
              title: document.querySelector('textarea').value,
              content:
                (scenario === 'missing-text' ? '<p><br></p>' : '<p>Article text</p>') +
                `<img src="${image}">`.repeat(count),
            })
          }
          setTimeout(() => {
            if (scenario === 'failed') rendered.innerHTML += '<figure><div>上传失败</div></figure>'
            else count = 1
          }, 1000)
          if (scenario === 'loaded' || scenario === 'missing-text')
            setTimeout(() => {
              count = 2
            }, 2500)
        }
      },
      { scenario, image }
    )

    let reloads = 0
    const oldChrome = globalThis.chrome
    globalThis.chrome = {
      tabs: { update: async () => {}, reload: async () => ++reloads },
      scripting: {
        executeScript: async ({ func, args = [] }) => {
          // Use a fresh browser realm, as chrome.scripting does, with only the provided args.
          const result = page.evaluate(({ source, args }) => window.eval(`(${source})`)(...args), {
            source: String(func),
            args,
          })
          return [{ result: await result }]
        },
      },
    }
    try {
      const hasImages = scenario !== 'text'
      let settled = false
      const result = syncZhihuContent(
        { id: 1 },
        {
          title: 'Zhihu smoke test',
          body: '<p>Article text</p>' + (hasImages ? `<img src="${image}">`.repeat(2) : ''),
          markdown: 'Article text' + (hasImages ? `\n\n![image](${image})`.repeat(2) : ''),
        },
        { waitForTab: async () => {} }
      ).finally(() => {
        settled = true
      })
      await page.waitForFunction(() => typeof window.setInputValue === 'function')
      await page.clock.runFor(4500)
      if (scenario === 'loaded' || scenario === 'missing') {
        assert.equal(settled, false, 'The first autosave must not complete the article')
      }
      await page.clock.runFor(scenario.startsWith('missing') ? 31000 : 6500)
      const actual = await result
      assert.equal(actual.success, scenario === 'loaded' || scenario === 'text', actual.message)
      if (scenario === 'failed') assert.match(actual.message, /上传失败/)
      if (scenario === 'missing') assert.match(actual.message, /已确认 1 张，原文 2 张/)
      if (scenario === 'missing-text') assert.match(actual.message, /未检测到正文文字/)
      assert.equal(reloads, actual.success ? 1 : 0)
    } finally {
      globalThis.chrome = oldChrome
    }
  }
  await page.close()
}

async function checkDevto(context, page, embedded) {
  const worker = context.serviceWorkers()[0]
  const apiKey = 'smoke-test-key'
  await worker.evaluate(
    async ({ apiKey, editorOrigin }) => {
      await chrome.storage.local.set({
        devtoConnection: { apiKey: 'official-test-key', username: 'official' },
        [`devtoConnection:${editorOrigin}`]: { apiKey, username: 'tester' },
      })
      const originalFetch = globalThis.fetch
      globalThis.devtoCalls = []
      globalThis.fetch = async (url, options) => {
        if (!String(url).startsWith('https://dev.to/api/')) return originalFetch(url, options)
        globalThis.devtoCalls.push({ url, options })
        if (url.endsWith('/users/me')) return Response.json({ username: 'tester' })
        return Response.json(
          { id: 42, path: '/tester/test-draft', published_at: null },
          { status: globalThis.devtoStatus ?? 201 }
        )
      }
    },
    { apiKey, editorOrigin: new URL(page.url()).origin }
  )

  const connect = await openDevtoForm(page)
  const embeddedConnect = await openDevtoForm(embedded)
  const sendStatus = p =>
    p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const requestId = 'devto-status-smoke'
          const timeout = setTimeout(() => reject(new Error('No DEV.to status response')), 10000)
          window.addEventListener('message', function receive(event) {
            if (event.data?.source !== 'cose-extension' || event.data.requestId !== requestId)
              return
            window.removeEventListener('message', receive)
            clearTimeout(timeout)
            resolve(event.data.result?.status?.devto)
          })
          window.postMessage(
            {
              source: 'cose-page',
              type: 'CHECK_PLATFORM_STATUS',
              requestId,
              payload: { platforms: [{ id: 'devto' }] },
            },
            location.origin
          )
        })
    )
  const sync = p =>
    syncPost(p, 'devto', {
      title: 'Selected title',
      markdown:
        '---\npublished: true\ntitle: Ignore me\n---\n\n# Hello\n\n![Image](https://example.com/a.png)',
    })

  const unrelated = await context.newPage()
  await unrelated.goto('https://smoke.csdn.net:8443/editor/')
  await assertUntrusted(unrelated)
  await setEditorAccess(unrelated, true)
  assert.deepEqual(await sendStatus(unrelated), { loggedIn: false })
  assert.equal((await sync(unrelated)).status, 'failed')
  assert.equal(await worker.evaluate(() => globalThis.devtoCalls.length), 0)
  await unrelated.close()

  assert.deepEqual(await sendStatus(page), { loggedIn: true, username: 'tester' })
  const result = await sync(page)
  assert.equal(result.status, 'done')
  assert.equal(result.editResp.draftLink, 'https://dev.to/tester/test-draft/edit')
  assert.ok(!JSON.stringify(result).includes(apiKey))
  const calls = await worker.evaluate(() =>
    globalThis.devtoCalls.map(({ url, options }) => ({
      url,
      method: options.method,
      headers: options.headers,
      body: options.body,
      redirect: options.redirect,
    }))
  )
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'https://dev.to/api/users/me')
  assert.equal(calls[1].url, 'https://dev.to/api/articles')
  assert.equal(calls[1].method, 'POST')
  assert.equal(calls[1].redirect, 'error')
  assert.equal(calls[1].headers['api-key'], apiKey)
  const { article } = JSON.parse(calls[1].body)
  assert.equal(article.title, 'Selected title')
  assert.equal(article.published, false)
  assert.match(article.body_markdown, /^---\npublished: false\n---/)
  assert.match(article.body_markdown, /# Hello\n\n!\[Image\]\(https:\/\/example.com\/a.png\)/)
  assert.doesNotMatch(article.body_markdown, /Ignore me|published: true/)

  await worker.evaluate(() => {
    globalThis.devtoStatus = 422
  })
  const failed = await sync(page)
  assert.equal(failed.status, 'failed')
  assert.match(failed.error, /422/)
  assert.equal(await worker.evaluate(() => globalThis.devtoCalls.length), 3)

  assert.deepEqual(await sendStatus(embedded), { loggedIn: true, username: 'tester' })
  await checkProgress(page, apiKey)
  await page.evaluate(() => {
    window.addEventListener('message', event => {
      if (event.data?.source === 'cose-extension' && event.data.type === 'PLATFORM_STATUS_UPDATE') {
        window.receivedFrameProgress = true
      }
    })
  })
  await checkProgress(embedded, apiKey)
  assert.equal(await page.evaluate(() => Boolean(window.receivedFrameProgress)), false)
  const disconnect = page.frameLocator('#devto-form').locator('#devtoDisconnect')
  await disconnect.click()
  await disconnect.waitFor({ state: 'hidden' })
  assert.deepEqual(await sendStatus(embedded), { loggedIn: false })
  assert.equal(
    await worker.evaluate(
      async () => (await chrome.storage.local.get('devtoConnection')).devtoConnection?.username
    ),
    'official'
  )
  console.log(
    'DEV.to checks, progressive account updates and draft sync stay scoped to the authorized document'
  )
  return { connect, embeddedConnect }
}

async function checkProgress(editor, apiKey) {
  const progress = await editor.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Missing progressive status')), 10000)
        const updates = []
        function receive({ data }) {
          if (data?.source !== 'cose-extension') return
          if (data.type === 'PLATFORM_STATUS_UPDATE') updates.push(data)
          if (data.type === 'PLATFORM_STATUS_COMPLETE') {
            clearTimeout(timeout)
            window.removeEventListener('message', receive)
            resolve(updates)
          }
        }
        window.addEventListener('message', receive)
        window.postMessage(
          {
            type: 'CHECK_PLATFORM_STATUS_PROGRESSIVE',
            source: 'cose-page',
            requestId: 'status',
            payload: {
              platforms: [{ id: 'devto', title: 'Untrusted metadata' }, { id: 'unknown' }],
            },
          },
          location.origin
        )
      })
  )
  assert.equal(progress.length, 1)
  assert.equal(progress[0].platform.id, 'devto')
  assert.notEqual(progress[0].platform.title, 'Untrusted metadata')
  assert.deepEqual(progress[0].result, { loggedIn: true, username: 'tester' })
  assert.ok(!JSON.stringify(progress).includes(apiKey))
  assert.equal(progress[0].channel, undefined)
}
