// Passed to scripting.executeScript in the main world. Keep all helpers local.
export async function fillArticleEditor(platform, title, html, markdown) {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
  const find = selector => document.querySelector(selector)
  const normalize = text => (text || '').replace(/[\s\u200b\ufeff]+/g, '')
  const failure = error => ({ success: false, error })
  async function waitFor(read, timeout = 10000) {
    const start = Date.now()
    do {
      const value = read()
      if (value) return value
      await sleep(150)
    } while (Date.now() - start < timeout)
  }

  function input(el, value) {
    el.focus()
    const proto =
      el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
    el.dispatchEvent(
      new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' })
    )
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }

  const baidu = platform === 'baijiahao'
  const blog = platform === 'cnblogs' || platform === 'cto51'
  const titleSelector = {
    baijiahao: '[class*="titleInput"] [contenteditable="true"]',
    cto51: 'input#title, textarea#title, input[name="title"]',
    cnblogs: 'input#post-title, input#title',
    medium: 'h3.graf--title',
  }[platform]
  const getTitle = () =>
    (titleSelector && find(titleSelector)) ||
    find('textarea[placeholder*="标题"], input[placeholder*="标题"]')
  const getBody = () => {
    if (blog) {
      const cm = find('.CodeMirror')?.CodeMirror
      if (cm?.setValue && cm.getValue) return cm
      const tiny = window.tinymce?.activeEditor
      if (tiny?.setContent && tiny.getBody?.()) return tiny
      const el = find(
        'textarea#md-editor, textarea#post-body, textarea.not-resizable, textarea.editormd-markdown-textarea, textarea#my-editormd-markdown-doc, textarea[name="content"]'
      )
      return (
        el ||
        find('.ProseMirror, .ql-editor, [contenteditable="true"]') ||
        find('textarea[placeholder*="正文"], textarea[placeholder*="内容"]')
      )
    }
    if (baidu) return window.UE_V2?.instants?.ueditorInstant0
    if (platform === 'medium') return find('p.graf--p')
    if (platform === 'sohu') return find('.ql-editor')
    return find('.ProseMirror') || (platform === 'sspai' && find('[contenteditable="true"]'))
  }

  try {
    const ready = await waitFor(() => {
      const heading = getTitle()
      const editor = getBody()
      if (editor && (!title || heading) && editor !== heading) return { heading, editor }
    })
    if (!ready) return failure('未找到标题或正文编辑器，请检查登录状态和编辑页面')
    const { heading, editor } = ready
    if (title) {
      if (heading.matches('input,textarea')) input(heading, title)
      else {
        heading.focus()
        if (baidu) {
          heading.replaceChildren()
          document.execCommand('insertText', false, title)
        }
        if (!baidu || !heading.textContent) heading.textContent = title
        heading.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }

    // Parse without starting a second download for each image.
    const fragment = html.replace(/<(?=\/template[\s/>])/gi, '&lt;')
    const doc = new DOMParser().parseFromString(
      '<template>' + fragment + '</template>',
      'text/html'
    )
    const source = doc.querySelector('template').content
    const markdownText = markdown || html
    const plain = blog && (editor.tagName === 'TEXTAREA' || editor.setValue)
    const expected = normalize(plain ? markdownText : source.textContent)
    const hasMedia = source.querySelector('img,svg,video')
    if (!expected && !hasMedia) return failure('文章内容为空')

    let readBody = () => editor
    if (plain) {
      if (editor.setValue) editor.setValue(markdownText)
      else input(editor, markdownText)
    } else if (baidu) {
      editor.setContent(html)
      readBody = () =>
        editor.body ||
        editor.document?.body ||
        (editor.iframe || find('iframe[id^="ueditor_"]') || find('iframe'))?.contentDocument?.body
      const formulas = source.querySelectorAll('.katex-inline, .katex-block')
      if (formulas.length) {
        await sleep(300)
        readBody()
          ?.querySelectorAll('.katex-inline, .katex-block')
          .forEach((el, i) => {
            if (formulas[i]?.querySelector('svg'))
              el.replaceWith(el.ownerDocument.importNode(formulas[i], true))
          })
      }
      editor.fireEvent('contentChange')
      editor.fireEvent('selectionchange')
    } else if (blog && editor.setContent) {
      editor.setContent(html)
      readBody = () => editor.getBody()
    } else if (platform === 'weibo') {
      editor.replaceChildren(...source.childNodes)
      editor.dispatchEvent(new Event('input', { bubbles: true }))
    } else {
      editor.focus()
      const data = new DataTransfer()
      data.setData('text/html', html)
      data.setData('text/plain', source.textContent)
      editor.dispatchEvent(
        new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data })
      )
      if (platform === 'medium')
        readBody = () => {
          const first = find('p.graf--p')
          return first?.closest('[contenteditable=true]') || first?.parentElement
        }
    }

    // A successful script injection or a dispatched paste event proves no write.
    await sleep(250)
    const received = await waitFor(() => {
      const current = getTitle()
      if (title && (current?.value ?? current?.textContent)?.trim() !== title.trim()) return false
      if (plain) {
        const value = editor.getValue ? editor.getValue() : editor.value
        return (
          (editor.getValue || editor.isConnected) &&
          value.replace(/\r\n?/g, '\n') === markdownText.replace(/\r\n?/g, '\n')
        )
      }
      const body = readBody()
      if (!body?.isConnected) return false
      if (!expected) return body.querySelector('img,svg,video')
      const actual = normalize(body.textContent)
      return actual.includes(expected)
    }, 3000)
    if (!received) return failure('未确认标题或正文写入，请检查目标编辑器')
    return { success: true }
  } catch (error) {
    return failure(error.message)
  }
}
