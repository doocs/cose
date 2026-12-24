import DOMPurify from 'dompurify'

// Keep inline typography and MathJax references, but never let an article load
// external SVG definitions, install stylesheets or embed active documents.
if (DOMPurify.isSupported) {
  DOMPurify.addHook('uponSanitizeAttribute', (node, attr) => {
    const name = attr.attrName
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

function clean(html) {
  if (!html) return ''
  if (typeof html !== 'string' || !DOMPurify.isSupported)
    throw new Error('HTML sanitizer unavailable')
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ['mjx-container', 'use'],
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

export function sanitizeArticleHtml({ body, wechatHtml }) {
  return { body: clean(body), wechatHtml: clean(wechatHtml) }
}
