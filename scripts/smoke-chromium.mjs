import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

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
    channel: 'chromium',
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
  await page.route(officialEditor, route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Official editor</title>',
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
  console.log('COSE opens the bridge on official MD and rejects lookalike pages')
  await checkRichText(context, page)

  // Use a pre-granted platform host so the popup can exercise real origin grants
  // and dynamic script registration without a native browser permission prompt.
  await context.route(/^https:\/\/smoke\.csdn\.net(:8443)?\//, route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<div id="app"><div id="editor"></div><div id="preview"><div id="output"></div></div></div>',
    })
  )
  await page.goto('https://smoke.csdn.net/editor/')
  await assertUntrusted(page)
  await setEditorAccess(page, true)
  await page.reload()
  await page.waitForFunction(() => typeof window.$cose?.getPlatforms === 'function')
  assert.ok(platforms.some(p => p.uid === 'devto'))
  assert.ok(reply.result.platforms.some(p => p.id === 'devto'))
  // A connection frame cannot rely on document.referrer (empty in Firefox).
  const setup = await page.evaluate(() => {
    const url = window.$cose.getDevtoSetupUrl()
    const frame = document.createElement('iframe')
    frame.referrerPolicy = 'no-referrer'
    frame.src = url
    document.body.append(frame)
    return url
  })
  const connect = page.frameLocator('iframe').locator('#devtoConnect')
  await connect.waitFor({ state: 'visible' })
  await page.waitForFunction(() =>
    document.querySelector('iframe')?.src.startsWith('chrome-extension:')
  )
  assert.ok(setup.endsWith('/devto-connect.html'))
  await checkDevto(context, page)
  await setEditorAccess(page, false)
  await connect.waitFor({ state: 'hidden' })
  await assertUntrusted(page, { revoked: true })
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

async function assertUntrusted(page, { revoked = false } = {}) {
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
  if (!revoked) {
    assert.equal(state.api, 'undefined')
    assert.equal(state.loaded, false)
  }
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

  for (const scenario of ['loaded', 'failed', 'missing', 'text']) {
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
              content: '<p>Article text</p>' + `<img src="${image}">`.repeat(count),
            })
          }
          setTimeout(() => {
            if (scenario === 'failed') rendered.innerHTML += '<figure><div>上传失败</div></figure>'
            else count = 1
          }, 1000)
          if (scenario === 'loaded')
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
      await page.clock.runFor(scenario === 'missing' ? 31000 : 6500)
      const actual = await result
      assert.equal(actual.success, scenario === 'loaded' || scenario === 'text', actual.message)
      if (scenario === 'failed') assert.match(actual.message, /上传失败/)
      if (scenario === 'missing') assert.match(actual.message, /已确认 1 张，原文 2 张/)
      assert.equal(reloads, actual.success ? 1 : 0)
    } finally {
      globalThis.chrome = oldChrome
    }
  }
  await page.close()
}

async function checkDevto(context, page) {
  const worker = context.serviceWorkers()[0]
  const apiKey = 'smoke-test-key'
  await worker.evaluate(
    async ({ apiKey, editorOrigin }) => {
      await chrome.storage.local.set({
        devtoConnection: { apiKey, username: 'tester', editorOrigin },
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

  const progress = await page.evaluate(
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
  console.log(
    'DEV.to checks, progressive account updates and draft sync stay scoped to the authorized origin'
  )
}
