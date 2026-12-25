import assert from 'node:assert/strict'

const post = {
  title: '标题 <b>literal</b> & COSE',
  markdown: '**开头**\n\n[链接](https://example.test/)\n\n`<code>测试</code>`\n\n结尾',
  content:
    '<p><strong onclick="void(0)">开头</strong> <a href="https://example.test/">链接</a></p>' +
    '<p><code>&lt;code&gt;测试&lt;/code&gt;</code></p><p>结尾</p>',
}

const title = '<input id="title" placeholder="标题">'
const fixtures = [
  {
    uid: 'xiaohongshu',
    url: 'https://creator.xiaohongshu.com/publish/publish?from=menu&target=article',
    html: '<button>新的创作</button>' + title + '<div id="body" contenteditable="true"></div>',
  },
  {
    uid: 'infoq',
    url: 'https://xie.infoq.cn/draft/fixture',
    html: title + '<div id="body" class="gk-editor" contenteditable="true"></div>',
  },
  {
    uid: 'sohu',
    url: 'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?contentStatus=1',
    html: title + '<div id="body" class="ql-editor" contenteditable="true"></div>',
  },
  {
    uid: 'douyin',
    url: 'https://creator.douyin.com/creator-micro/content/post/article?default-tab=5&enter_from=publish_page&media_type=article&type=new',
    html: title + '<div id="body" contenteditable="true"></div>',
  },
  {
    uid: 'alipayopen',
    url: 'https://open.alipay.com/portal/forum/post/add#article',
    html: title + '<div id="body" class="ne-engine" contenteditable="true"></div>',
  },
  {
    uid: 'elecfans',
    url: 'https://www.elecfans.com/d/article/md/',
    html:
      title +
      '<div class="vditor-wysiwyg"><div id="body" class="vditor-reset" contenteditable="true"></div></div>',
  },
  {
    uid: 'medium',
    url: 'https://medium.com/new-story',
    html: '<h3 id="title" class="graf--title" contenteditable="true"></h3><p id="body" class="graf--p" contenteditable="true"></p>',
  },
  {
    uid: 'weibo',
    url: 'https://card.weibo.com/article/v5/editor#/draft',
    html: '<button>保存草稿</button>',
  },
]

function observePaste(uid) {
  if (uid === 'weibo') {
    window.saveClicks = 0
    document.querySelector('button').addEventListener('click', () => window.saveClicks++)
    return
  }

  const title = document.querySelector('#title')
  title.addEventListener('input', () => {
    window.receivedTitle = title.value ?? title.textContent
  })
  const editor = document.querySelector('#body')
  if (uid === 'infoq') {
    const view = {
      dom: editor,
      focus: () => editor.focus(),
      state: {
        doc: {
          content: { size: 0 },
          get textContent() {
            return editor.textContent
          },
        },
        tr: { delete: () => ({}) },
      },
      dispatch: () => editor.replaceChildren(),
    }
    editor.__vue__ = { editorAPI: { editor: { view } } }
  }
  editor.addEventListener('input', () => {
    window.receivedInput = editor.textContent
  })
  editor.addEventListener('paste', event => {
    event.preventDefault()
    const plain = ['elecfans', 'infoq'].includes(uid)
    window.receivedPaste = event.clipboardData.getData(plain ? 'text/plain' : 'text/html')
    // Ignore the synthetic paste in Douyin to exercise the extension's DOM fallback.
    if (uid === 'douyin' || uid === 'xiaohongshu') return
    if (plain) editor.textContent = window.receivedPaste
    else {
      const parsed = new DOMParser().parseFromString(window.receivedPaste, 'text/html')
      editor.replaceChildren(...parsed.body.childNodes)
    }
  })
}

async function checkPaste(context, page, syncPost, { uid, url, html }) {
  const draft = await context.newPage()
  try {
    await draft.route('**/*', route => {
      const request = route.request()
      if (!request.isNavigationRequest() || request.url().split('#')[0] !== url.split('#')[0])
        return route.abort()
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<title>COSE paste fixture</title>' + html,
      })
    })
    await draft.goto(url)
    await draft.evaluate(observePaste, uid)
    await page.bringToFront()
    const result = await syncPost(page, uid, post)
    if (uid === 'weibo') {
      assert.equal(await draft.evaluate(() => window.saveClicks), 0, 'Cannot save a missing editor')
      assert.equal(result.status, 'failed', 'Weibo must reject a missing editor')
      assert.ok(result.error)
      return
    }
    assert.equal(result.status, 'done', uid + ' ' + result.error)
    await draft.waitForFunction(() => window.receivedPaste, undefined, { timeout: 5000 })
    assert.equal(await draft.evaluate(() => window.receivedTitle), post.title, uid)
    assert.equal(
      await draft.locator('#title').evaluate(el => el.value ?? el.textContent),
      post.title,
      uid
    )
    const pasted = await draft.evaluate(() => window.receivedPaste)
    const body = draft.locator('#body')
    if (['elecfans', 'infoq'].includes(uid)) {
      assert.equal(pasted, post.markdown)
      assert.equal(await body.textContent(), post.markdown)
      return
    }
    assert.doesNotMatch(pasted, /onclick/, uid)
    assert.equal(await body.locator('strong').textContent(), '开头', uid)
    assert.equal(await body.locator('a').getAttribute('href'), 'https://example.test/', uid)
    assert.equal(await body.locator('code').textContent(), '<code>测试</code>', uid)
    assert.match(await body.textContent(), /开头.*链接.*结尾$/s, uid)
    if (uid === 'douyin' || uid === 'xiaohongshu')
      assert.match(await draft.evaluate(() => window.receivedInput), /结尾$/)
  } finally {
    await draft.close()
  }
}

export async function checkPasteEditors(context, page, syncPost) {
  const worker = context.serviceWorkers()[0]
  await worker.evaluate(() => {
    globalThis.createPasteTab = chrome.tabs.create
    globalThis.originalFetch = globalThis.fetch
    globalThis.fetch = async url => {
      if (url !== 'https://xie.infoq.cn/api/v1/draft/create')
        throw new Error('Unexpected worker request')
      return Response.json({ code: 0, data: { id: 'fixture' } })
    }
    chrome.tabs.create = async ({ url }) => {
      const tab = (await chrome.tabs.query({})).find(
        t => t.url === url && t.title === 'COSE paste fixture'
      )
      if (!tab) throw new Error('Missing paste fixture for ' + url)
      return tab
    }
  })
  try {
    // Run independent editor waits concurrently, but keep the tab guard until all settle.
    const results = await Promise.allSettled(
      fixtures.map(f => checkPaste(context, page, syncPost, f))
    )
    for (const result of results) if (result.status === 'rejected') throw result.reason
    console.log(
      'Xiaohongshu, InfoQ, Sohu, Douyin, Alipay, Elecfans and Medium received posts. Missing Weibo editor rejected.'
    )
  } finally {
    await worker.evaluate(() => {
      chrome.tabs.create = globalThis.createPasteTab
      delete globalThis.createPasteTab
      globalThis.fetch = globalThis.originalFetch
      delete globalThis.originalFetch
    })
  }
}
