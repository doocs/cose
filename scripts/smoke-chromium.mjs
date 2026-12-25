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
  } else if (req.url === '/embed/') {
    res.end(`<!doctype html><title>Embedded editor host</title>
      <iframe id="editor-frame" src="/legacy/"></iframe>`)
  } else if (req.url === '/embed-cross/') {
    const port = server.address().port
    res.end(`<!doctype html><title>Cross-origin embed host</title>
      <iframe id="editor-frame" src="http://localhost:${port}/legacy/"></iframe>`)
  } else if (req.url === '/host/') {
    res.end('<!doctype html><title>Ordinary host page</title><p>no editor</p>')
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
  for (const url of [origin, origin.replace('127.0.0.1', 'localhost')]) {
    await page.goto(url)
    const ordinary = await page.evaluate(async () => {
      let answered = false
      window.addEventListener('message', event => {
        if (event.data?.source === 'cose-extension' && event.data.requestId === 'ordinary-page')
          answered = true
      })
      window.postMessage(
        { source: 'cose-page', type: 'SYNC_TO_PLATFORM', requestId: 'ordinary-page' },
        location.origin
      )
      await new Promise(resolve => setTimeout(resolve, 500))
      return {
        api: typeof window.$cose,
        loaded: performance
          .getEntriesByType('resource')
          .some(({ name }) => name.endsWith('/bundles/inject.js')),
        answered,
      }
    })
    assert.deepEqual(ordinary, { api: 'undefined', loaded: false, answered: false })
  }

  const officialEditor = 'https://md.doocs.org/'
  await page.route(officialEditor, route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Official editor</title>',
    })
  )
  await page.goto(officialEditor)
  await page.waitForFunction(() => typeof window.$cose?.getPlatforms === 'function')
  await page.goto(`${origin}/legacy/`)
  await page.waitForFunction(() => typeof window.$cose?.getPlatforms === 'function')
  await page.goto(`${origin}/self-hosted/editor/`)
  await page.waitForFunction(() => typeof window.$cose?.getPlatforms === 'function', null, {
    timeout: 15000,
  })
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
  console.log(
    'COSE loads on official and self-hosted editors and leaves ordinary pages without a bridge'
  )

  await page.goto(`${origin}/embed/`)
  const embedded = page.frames().find(frame => frame.url().includes('/legacy/'))
  assert.ok(embedded, 'The host page must keep the same-origin editor iframe')
  await embedded.waitForFunction(() => typeof window.$cose?.getPlatforms === 'function')
  const embeddedPlatforms = await embedded.evaluate(() => window.$cose.getPlatforms())
  assert.ok(
    embeddedPlatforms.some(p => p.uid === 'wechat'),
    'A same-origin editor iframe must expose the publishing bridge'
  )
  assert.equal(await page.evaluate(() => typeof window.$cose), 'undefined')

  await page.goto(`${origin}/embed-cross/`)
  const crossOrigin = page.frames().find(frame => frame.url().includes('localhost'))
  assert.ok(crossOrigin, 'The host page must keep the cross-origin editor iframe')
  await new Promise(resolve => setTimeout(resolve, 1500))
  assert.equal(await crossOrigin.evaluate(() => typeof window.$cose), 'undefined')
  console.log('COSE loads in same-origin editor iframes and skips cross-origin embeds')

  await page.goto(`${origin}/self-hosted/editor/`)
  await page.waitForFunction(() => typeof window.$cose?.getPlatforms === 'function', null, {
    timeout: 15000,
  })

  assert.ok(platforms.some(p => p.uid === 'devto'))
  assert.ok(reply.result.platforms.some(p => p.id === 'devto'))
  await checkDevto(context, page)
  console.log('DEV.to creates drafts through COSE only from an authorized editor')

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
        new Promise(resolve => {
          const requestId = 'devto-status-smoke'
          window.addEventListener('message', function receive(event) {
            if (event.data?.source !== 'cose-extension' || event.data.requestId !== requestId)
              return
            window.removeEventListener('message', receive)
            resolve(event.data.result.status.devto)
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
    p.evaluate(
      () =>
        new Promise(resolve => {
          let account
          const post = {
            title: 'Selected title',
            markdown:
              '---\npublished: true\ntitle: Ignore me\n---\n\n# Hello\n\n![Image](https://example.com/a.png)',
          }
          window.$cose.addTask(
            { post, accounts: [{ uid: 'devto', checked: true }] },
            status => {
              account = status.accounts[0]
            },
            () => resolve(account)
          )
        })
    )

  const unrelated = await context.newPage()
  await unrelated.goto(page.url().replace('127.0.0.1', 'localhost'))
  await unrelated.waitForFunction(() => typeof window.$cose?.addTask === 'function')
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
}
