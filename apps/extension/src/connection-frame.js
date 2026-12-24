import {
  editorAccessPrefix,
  isTrustedEditorOrigin,
  officialEditor,
  supportedEditorOrigin,
} from './editor-trust.js'

export function connectionFrame(form, platform) {
  document.body.hidden = true
  let origin
  let authorized = false
  const observer = new ResizeObserver(() => {
    if (!authorized) return
    const height = Math.ceil(form.getBoundingClientRect().height)
    window.parent.postMessage({ type: `cose-${platform}-form-height`, height }, origin)
  })

  function revoke() {
    authorized = false
    origin = null
    document.body.hidden = true
    form.inert = true
    form.reset()
    observer.disconnect()
  }

  async function authorize(value) {
    if (window.parent === window || window.parent !== window.top || origin) return false
    origin = supportedEditorOrigin(value)
    if (!origin || (location.ancestorOrigins?.length && location.ancestorOrigins[0] !== origin))
      return false

    if (origin !== officialEditor) {
      const key = editorAccessPrefix + origin
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[key] && changes[key].newValue !== true) revoke()
      })
    }
    if (!(await isTrustedEditorOrigin(origin)) || !origin) return false
    authorized = true
    document.body.hidden = false
    observer.observe(form)
    return true
  }

  return {
    authorize,
    // Keep the permission request in the original user gesture. Check storage again
    // after the prompt and before writing any credentials.
    get origin() {
      return authorized ? origin : null
    },
    async checkAccess() {
      if (authorized && !(await isTrustedEditorOrigin(origin))) revoke()
      return authorized
    },
    notifyParent() {
      if (authorized)
        window.parent.postMessage({ type: `cose-${platform}-connection-changed` }, origin)
    },
  }
}
