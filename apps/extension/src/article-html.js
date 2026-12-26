import DOMPurify from 'dompurify'

// Keep inline typography and MathJax references, but never let an article load
// external SVG definitions, install stylesheets or embed active documents.
if (DOMPurify.isSupported) {
  DOMPurify.addHook('uponSanitizeAttribute', (node, attr) => {
    const name = attr.attrName
    // MD's WeChat account card is data-only. Do not pass through arbitrary
    // attributes, markup in data fields or non-HTTPS avatar URLs.
    if (node.localName === 'mp-common-profile') {
      attr.keepAttr =
        /^(class|data-(pluginname|id|nickname|headimg|signature|service_type|verify_status))$/.test(
          name
        ) &&
        !/[<>"'`]/.test(attr.attrValue) &&
        (name !== 'data-headimg' || /^https:\/\//i.test(attr.attrValue))
      return
    }
    if (name === 'xlink:href' || (name === 'href' && node.localName === 'use')) {
      attr.keepAttr = /^#[\w:.-]+$/.test(attr.attrValue)
    }
    if (
      name === 'style' &&
      /\\|\/\*|@|(?:url|expression|image-set)\s*\(|-moz-binding|behavior\s*:/i.test(attr.attrValue)
    ) {
      attr.keepAttr = false
    }
  })
}

function clean(html, wechat) {
  if (!html) return ''
  if (typeof html !== 'string' || !DOMPurify.isSupported)
    throw new Error('HTML sanitizer unavailable')
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ['mjx-container', 'use', ...(wechat ? ['mp-common-profile'] : [])],
    ADD_ATTR: ['jax', 'display'],
    FORBID_TAGS: [
      'style',
      'form',
      'input',
      'button',
      'textarea',
      'select',
      'option',
      'template',
      'iframe',
      'object',
      'embed',
      'foreignObject',
      'animate',
      'animateTransform',
      'set',
    ],
    FORBID_ATTR: ['srcset', 'formaction', 'srcdoc', 'autofocus', 'contenteditable', 'is'],
  })
}

export function sanitizeArticleHtml({ body, wechatHtml, wechat }) {
  return { body: clean(body, wechat), wechatHtml: clean(wechatHtml, wechat) }
}
