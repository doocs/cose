import assert from 'node:assert/strict'

const post = {
  title: '编辑器 <b>literal</b> & title',
  markdown: '**第一段**\n\n第二段\n\n`<span>literal</span>`',
  content:
    '<p><strong onclick="void(0)">第一段</strong></p><p>第二段</p>' +
    '<span class="katex-inline"><svg><path d="M0 0L1 1"></path></svg></span>',
}

const fixtures = [
  {
    uid: 'baijiahao',
    url: 'https://baijiahao.baidu.com/builder/rc/edit?type=news',
    html: '<div class="client_components_titleInput"><div id="title" contenteditable="true"></div></div><iframe></iframe>',
  },
  ...['textarea', 'input'].map(tag => ({
    uid: 'sspai',
    url: 'https://sspai.com/write',
    html: `<${tag} id="title" placeholder="标题"></${tag}><div class="ProseMirror" contenteditable="true"></div>`,
  })),
  {
    uid: 'cto51',
    url: 'https://blog.51cto.com/blogger/publish',
    html: '<input id="title"><textarea class="editormd-markdown-textarea"></textarea>',
  },
  {
    uid: 'cto51',
    url: 'https://blog.51cto.com/blogger/publish',
    html: '<textarea id="title" placeholder="请输入标题"></textarea><textarea name="content"></textarea>',
  },
  {
    uid: 'cto51',
    url: 'https://blog.51cto.com/blogger/publish',
    html: '<textarea id="title" placeholder="请输入标题"></textarea>',
    failure: 'missing body editor',
  },
  {
    uid: 'sspai',
    url: 'https://sspai.com/write',
    html: '<textarea id="title" placeholder="标题"></textarea><div class="ProseMirror" contenteditable="true"></div>',
    failure: 'ignored paste',
  },
  {
    uid: 'cnblogs',
    url: 'https://i.cnblogs.com/posts/edit',
    html: '<input id="title" placeholder="标题"><textarea id="md-editor"></textarea>',
  },
]

function observeEditor({ uid, failure }) {
  const title = document.querySelector('#title')
  title.addEventListener('input', () => {
    window.receivedTitle = title.value ?? title.textContent
  })

  if (uid === 'baijiahao') {
    const article = document.querySelector('iframe').contentDocument.body
    const editor = {
      setContent(html) {
        const parsed = new DOMParser().parseFromString(html, 'text/html')
        // UEditor strips the original SVG. The extension should restore it.
        parsed.querySelectorAll('svg').forEach(svg => svg.remove())
        article.replaceChildren(...parsed.body.childNodes)
      },
      fireEvent(name) {
        if (name === 'contentChange') window.receivedBody = article.innerHTML
      },
    }
    window.UE_V2 = { instants: { ueditorInstant0: editor } }
  } else if (uid === 'sspai') {
    document.querySelector('.ProseMirror').addEventListener('paste', event => {
      if (failure) {
        window.ignoredPaste = true
        return
      }
      event.preventDefault()
      window.receivedBody = event.clipboardData.getData('text/html')
      const parsed = new DOMParser().parseFromString(window.receivedBody, 'text/html')
      event.target.replaceChildren(...parsed.body.childNodes)
    })
  } else if (!failure) {
    document.querySelector('textarea:not(#title)').addEventListener('input', event => {
      window.receivedBody = event.target.value
    })
  }
}

async function checkDraft(context, page, syncPost, { uid, url, html, failure }) {
  const draft = await context.newPage()
  try {
    await draft.route('**/*', route =>
      route.request().url() === url
        ? route.fulfill({
            contentType: 'text/html; charset=utf-8',
            body: '<title>COSE fixture</title>' + html,
          })
        : route.abort()
    )
    await draft.goto(url)
    await draft.evaluate(observeEditor, { uid, failure })
    await page.bringToFront()
    const result = await syncPost(page, uid, post)
    if (failure) {
      assert.equal(result.status, 'failed', `${uid} must not report success on ${failure}`)
      assert.ok(result.error, uid)
      if (uid === 'sspai') assert.equal(await draft.evaluate(() => window.ignoredPaste), true)
      assert.notEqual(await draft.locator('#title').inputValue(), post.markdown, uid)
      return
    }
    assert.equal(result.status, 'done', result.error)
    // A completed task must already have delivered both fields to the editor.
    assert.equal(await draft.evaluate(() => window.receivedTitle), post.title, uid)
    assert.equal(
      await draft.locator('#title').evaluate(el => el.value ?? el.textContent),
      post.title,
      uid
    )
    const body = await draft.evaluate(() => window.receivedBody)
    if (uid === 'baijiahao' || uid === 'sspai') {
      assert.match(body, /<p><strong>第一段<\/strong><\/p><p>第二段<\/p>/)
      assert.match(body, /class="katex-inline"><svg[^>]*><path/)
      assert.doesNotMatch(body, /onclick/)
    } else {
      assert.equal(body, post.markdown, uid)
    }
  } finally {
    await draft.close()
  }
}

export async function checkEditorFill(context, page, syncPost) {
  const worker = context.serviceWorkers()[0]
  // Never open live publishers. Reuse a uniquely identified, routed tab per platform.
  await worker.evaluate(() => {
    globalThis.createTab = chrome.tabs.create
    chrome.tabs.create = async ({ url }) => {
      const tab = (await chrome.tabs.query({})).find(
        t => t.url === url && t.title === 'COSE fixture'
      )
      if (!tab) throw new Error(`Missing fixture tab for ${url}`)
      return tab
    }
  })
  try {
    const runs = Object.values(Object.groupBy(fixtures, f => f.uid)).map(async group => {
      for (const fixture of group) await checkDraft(context, page, syncPost, fixture)
      console.log(`${group[0].uid} passed ${group.length} editor fixture(s)`)
    })
    // Keep real tab creation disabled until all in-flight suites finish, even on failure.
    const results = await Promise.allSettled(runs)
    for (const result of results) if (result.status === 'rejected') throw result.reason
  } finally {
    await worker.evaluate(() => {
      chrome.tabs.create = globalThis.createTab
      delete globalThis.createTab
    })
  }
}
