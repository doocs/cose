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

  // Some browsers omit ancestorOrigins and the referrer. A nested DEV.to
  // form must still verify its immediate parent before exposing the form.
  function confirmParent(expected) {
    return new Promise(resolve => {
      const timer = setTimeout(() => finish(false), 3000)
      function finish(ok) {
        clearTimeout(timer)
        window.removeEventListener('message', onMessage)
        resolve(ok)
      }
      function onMessage(event) {
        if (
          event.source === window.parent &&
          event.origin === expected &&
          event.data?.type === 'cose-editor-parent'
        )
          finish(true)
      }
      window.addEventListener('message', onMessage)
      window.parent.postMessage({ type: 'cose-check-parent' }, expected)
    })
  }

  async function authorize(value) {
    if (window.parent === window || origin) return false
    const active = await chrome.runtime.sendMessage({ type: 'GET_CONNECTION_EDITOR', platform })
    if (!active || (value !== undefined && active !== value)) return false
    // The setup form belongs to the extension. All ancestors must belong to the
    // same authorized editor, including when it is embedded in a workspace.
    const ancestors = Array.from(location.ancestorOrigins || [])
    if (ancestors.some(parent => parent !== active)) return false
    if (!ancestors.length && window.parent !== window.top && !value) {
      if (!(await confirmParent(active))) return false
    }
    origin = supportedEditorOrigin(active)
    if (!origin) return false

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
