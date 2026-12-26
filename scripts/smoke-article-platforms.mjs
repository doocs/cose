import assert from 'node:assert/strict'

const title = 'COSE 图文测试 <标题>'
const photo = 'https://media.example.test/picture.png'
const body = `<p><strong onclick="void(0)">开头</strong> <a href="https://example.test/">链接</a></p>
  <img src="${photo}" onerror="void(0)"><p>结尾</p>`
const markdown = `**开头** [链接](https://example.test/)\n\n![图](${photo})\n\n结尾`
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvHcAAAAABJRU5ErkJggg==',
  'base64'
)

// Only the destination's editor and network are simulated. Articles go through MD's
// page API, the packaged extension, the sanitizer and the actual injected scripts.
export async function checkArticlePlatforms(context, page, syncPost) {
  const worker = context.serviceWorkers()[0]
  async function run(uid, url, markup, setup, post, verify) {
    const draft = await context.newPage()
    try {
      await draft.route('**/*', route => {
        const request = route.request()
        if (request.url() === url && request.isNavigationRequest())
          return route.fulfill({ contentType: 'text/html; charset=utf-8', body: markup })
        if (request.resourceType() === 'image' || request.url() === photo)
          return route.fulfill({
            contentType: 'image/png',
            headers: { 'Access-Control-Allow-Origin': '*' },
            body: png,
          })
        return route.abort()
      })
      if (uid === 'zhihu') {
        // Restore only the fields captured by the fixture, never the original post.
        await draft.route('https://zhuanlan.zhihu.com/p/123/edit', route =>
          route.fulfill({
            contentType: 'text/html; charset=utf-8',
            body: `${fields}<script>
              document.querySelector('textarea').value = sessionStorage.title
              document.querySelector('[contenteditable]').textContent = sessionStorage.paste
              document.body.dataset.reopened = 'true'
            </script>`,
          })
        )
      }
      await draft.goto(url)
      await draft.evaluate(setup)
      await page.bringToFront()
      // Redirect tab creation to the pre-routed editor. No real draft may be created.
      await worker.evaluate(async url => {
        const tab = (await chrome.tabs.query({})).find(tab => tab.url === url)
        if (!tab) throw new Error('Missing editor fixture: ' + url)
        globalThis.createTab = chrome.tabs.create
        chrome.tabs.create = async options => {
          if (options.url !== url) throw new Error('Unexpected destination: ' + options.url)
          if (options.active) await chrome.tabs.update(tab.id, { active: true })
          return tab
        }
      }, url)
      let result
      try {
        result = await syncPost(page, uid, { title, content: body, markdown, ...post })
      } finally {
        await worker.evaluate(() => {
          chrome.tabs.create = globalThis.createTab
          delete globalThis.createTab
        })
      }
      assert.equal(result.status, 'done', uid + ': ' + result.error)
      if (uid === 'zhihu') await draft.locator('body[data-reopened]').waitFor()
      assert.equal(await draft.locator('textarea').inputValue(), title)
      const editor = draft.locator('[contenteditable=true]')
      assert.match(await editor.textContent(), /开头[\s\S]*链接[\s\S]*结尾/)
      assert.equal(await editor.locator('[onclick], [onerror]').count(), 0)
      await verify(draft, editor)
      console.log(uid + ' received the article in its offline editor fixture')
    } finally {
      await draft.close()
    }
  }

  const prose = '<div contenteditable="true" class="ProseMirror"></div>'
  const fields = '<textarea placeholder="请输入标题"></textarea>' + prose
  await run(
    'bilibili',
    'https://member.bilibili.com/york/read-editor',
    '<textarea class="title-input__inner"></textarea><div class="editor-container">' +
      prose +
      '</div>' +
      '<div class="extension-suffix"><span class="counter">0</span><span class="save-tip"></span></div>' +
      '<div class="publish-footer"><div class="footer-right"><button>保存为草稿</button></div></div>',
    () => {
      const editor = document.querySelector('[contenteditable]')
      editor.addEventListener('paste', event => {
        editor.innerHTML = event.clipboardData.getData('text/html')
        document.querySelector('.counter').textContent = editor.textContent.length
        const allImages = Array.from(editor.querySelectorAll('img'), () => ({
          attrs: { status: 1 },
        }))
        editor.editor = { storage: { biliImage: { allImages } } }
      })
      document.querySelector('button').onclick = () => {
        document.querySelector('.save-tip').textContent = '保存成功'
      }
    },
    {},
    async (draft, editor) => {
      assert.equal(await editor.locator('img').getAttribute('src'), photo)
      assert.equal(await editor.locator('strong').textContent(), '开头')
      assert.equal(await draft.locator('.save-tip').textContent(), '保存成功')
    }
  )

  await run(
    'xueqiu',
    'https://mp.xueqiu.com/writeV2',
    fields,
    () => {
      const editor = document.querySelector('[contenteditable]')
      editor.addEventListener('paste', event => {
        editor.innerHTML = event.clipboardData.getData('text/html')
        for (const [index, image] of editor.querySelectorAll('img').entries()) {
          image.dataset.original = image.src
          image.src = 'https://xqimg.imedao.com/' + index + '.png'
        }
        document.body.append('已经保存至草稿')
      })
    },
    { content: body + '<table><tr><td>行</td><td>值</td></tr></table>' },
    async (_, editor) => {
      const images = editor.locator('img')
      assert.equal(await images.count(), 2)
      assert.equal(await images.first().getAttribute('data-original'), photo)
      assert.match(await images.last().getAttribute('data-original'), /^data:image\/png;base64,/)
    }
  )

  await run(
    'toutiao',
    'https://mp.toutiao.com/profile_v4/graphic/publish',
    fields,
    () => {
      const editor = document.querySelector('[contenteditable]')
      const sources = []
      editor.pmViewDesc = { node: { descendants: visit => sources.forEach(visit) } }
      editor.addEventListener('paste', event => {
        const file = event.clipboardData.files[0]
        const card = document.createElement('span')
        card.className = 'pgc-image'
        card.dataset.file = file.name
        card.contentEditable = 'false'
        card.textContent = file.name
        getSelection().getRangeAt(0).insertNode(card)
        sources.push({
          type: { name: 'image' },
          attrs: { data: { url: 'https://example.test/' + file.name } },
        })
      })
    },
    {
      content:
        body +
        '<mjx-container jax="SVG" display="true"><svg viewBox="0 0 10 10"><defs><path id="glyph" d="M0 0h5v5H0z"/></defs><use href="#glyph"/></svg></mjx-container>',
    },
    async (_, editor) => {
      const files = await editor
        .locator('.pgc-image')
        .evaluateAll(cards => cards.map(card => card.dataset.file))
      assert.deepEqual(files, ['image-1.png', 'formula-2.png'])
      assert.doesNotMatch(await editor.textContent(), /COSEIMAGE/)
    }
  )

  await run(
    'zhihu',
    'https://zhuanlan.zhihu.com/write',
    fields + '<button hidden>确认并解析</button><button hidden>确认</button>',
    () => {
      const [parse, confirm] = document.querySelectorAll('button')
      const editor = document.querySelector('[contenteditable]')
      editor.addEventListener('paste', event => {
        sessionStorage.paste = event.clipboardData.getData('text/plain')
        parse.hidden = false
      })
      parse.onclick = () => {
        confirm.hidden = false
      }
      confirm.onclick = () => {
        history.replaceState(null, '', '/p/123/edit')
        sessionStorage.title = document.querySelector('textarea').value
        editor.textContent = sessionStorage.paste
        window.fetch = async url => {
          if (url !== '/api/articles/123/draft') throw new Error('Unexpected draft check')
          return Response.json({
            title: sessionStorage.title,
            content: sessionStorage.paste.replace(
              /!\[图\]\([^)]+\)/,
              '<img src="https://pica.zhimg.com/test.png">'
            ),
          })
        }
      }
    },
    {},
    async (_, editor) => assert.equal(await editor.textContent(), markdown)
  )

  await run(
    'twitter',
    'https://x.com/compose/articles/edit/',
    '<button>Create</button><section hidden><textarea placeholder="Add a title"></textarea><div class="public-DraftEditor-content" contenteditable="true"></div></section>',
    () => {
      document.querySelector('button').onclick = () => {
        document.querySelector('section').hidden = false
      }
      document.querySelector('[contenteditable]').addEventListener('paste', event => {
        event.target.innerHTML = event.clipboardData.getData('text/html')
      })
    },
    { markdown: markdown + '\n\n`a < b` $x^2$\n\n<span onclick="void(0)">安全文本</span>' },
    async (_, editor) => {
      assert.equal(await editor.locator('strong').textContent(), '开头')
      assert.equal(await editor.locator('a').getAttribute('href'), 'https://example.test/')
      assert.equal(await editor.locator('code').textContent(), 'a < b')
      assert.equal(await editor.locator('img[alt="图"]').getAttribute('src'), photo)
      assert.match(await editor.locator('img[alt="x^2"]').getAttribute('src'), /x%5E2/)
      assert.match(await editor.textContent(), /安全文本/)
    }
  )
}

// Exercise both the MD copy path and the HTML fallback without reading the system clipboard.
export async function checkWechatArticle(context, page, syncPost) {
  const worker = context.serviceWorkers()[0]
  const homepage = 'https://mp.weixin.qq.com/'
  const draft = await context.newPage()
  const card =
    '<mp-common-profile data-id="demo" data-nickname="Doocs" data-signature="&lt;b&gt;" data-headimg="javascript:void(0)" onclick="void(0)" data-other="no"></mp-common-profile>'
  await draft.route('**/*', route => {
    const url = new URL(route.request().url())
    if (!route.request().isNavigationRequest() || url.origin + '/' !== homepage)
      return route.abort()
    return route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body:
        url.pathname === '/'
          ? '<a href="?token=123">Home</a>'
          : `
        <div class="title-editor__input"><div contenteditable="true" class="ProseMirror"></div></div>
        <input id="title">
        <div id="article" contenteditable="true" class="ProseMirror"></div>
        <button>保存为草稿</button>
        <script>
          const editor = document.querySelector('#article')
          window.__MP_Editor_JSAPI__ = { invoke({apiParam,sucCb}) {
            const parsed = new DOMParser().parseFromString(apiParam.content, 'text/html')
            editor.replaceChildren(...parsed.body.childNodes)
            sucCb()
          }}
          document.querySelector('button').onclick = () => { window.saved = editor.outerHTML }
        </script>`,
    })
  })
  try {
    for (const copy of [false, true]) {
      await draft.goto(homepage)
      await page.bringToFront()
      await worker.evaluate(async url => {
        const tab = (await chrome.tabs.query({})).find(tab => tab.url === url)
        if (!tab) throw new Error('Missing WeChat fixture')
        globalThis.createTab = chrome.tabs.create
        chrome.tabs.create = async options => {
          if (options.url !== url) throw new Error('Unexpected destination')
          return tab
        }
      }, homepage)
      if (copy) {
        await page.evaluate(
          html => {
            const button = document.createElement('button')
            button.className = 'copy-btn'
            document.body.append(button)
            Object.defineProperty(navigator, 'clipboard', {
              configurable: true,
              value: {
                read: async () => [{ types: ['text/html'], getType: async () => new Blob([html]) }],
              },
            })
          },
          '<p style="color: teal">来自复制</p>' + body + card
        )
      }
      try {
        const result = await syncPost(page, 'wechat', {
          title,
          content: '<p>来自正文</p>' + body + card,
          markdown,
        })
        assert.equal(result.status, 'done', result.error)
        assert.equal(await draft.locator('#title').inputValue(), title)
        const saved = await draft.evaluate(() => window.saved)
        assert.match(saved, copy ? /来自复制/ : /来自正文/)
        assert.match(saved, /<strong>开头<\/strong>/)
        assert.match(
          saved,
          /<mp-common-profile data-id="demo" data-nickname="Doocs"><\/mp-common-profile>/
        )
        assert.match(saved, /picture\.png/)
        assert.doesNotMatch(saved, /data-other|onerror|onclick|javascript:|data-signature/)
      } finally {
        await worker.evaluate(() => {
          chrome.tabs.create = globalThis.createTab
          delete globalThis.createTab
        })
        if (copy)
          await page.evaluate(() => {
            document.querySelector('.copy-btn').remove()
            delete navigator.clipboard
          })
      }
    }
    console.log('WeChat received sanitized MD and clipboard articles, including account cards')
  } finally {
    await draft.close()
  }
}
