import { editorAccessPrefix, officialEditor, supportedEditorOrigin } from './editor-trust.js'

export async function requestEditorAccess(tabId, origin) {
  if (
    !Number.isInteger(tabId) ||
    !origin ||
    supportedEditorOrigin(origin) !== origin ||
    origin === officialEditor
  )
    throw new Error('Invalid editor request')
  const pattern = editorPattern(origin)
  // Request synchronously while the toolbar click still carries user activation.
  if (!(await chrome.permissions.request({ origins: [pattern] }))) return { granted: false }
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (active?.id !== tabId || supportedEditorOrigin(active.url) !== origin) {
    throw new Error('The active editor changed')
  }

  await registerEditor(origin)
  await chrome.storage.local.set({ [editorAccessPrefix + origin]: true })
  // Make the bridge available without reloading unsaved drafts.
  await chrome.scripting
    .executeScript({ target: { tabId, allFrames: true }, files: ['bundles/content.js'] })
    .catch(() => {})
  return { granted: true }
}

function editorPattern(origin) {
  const url = new URL(origin)
  return `${url.protocol}//${url.hostname}/*`
}

async function registerEditor(origin) {
  const id = editorAccessPrefix + origin
  const [script] = await chrome.scripting.getRegisteredContentScripts({ ids: [id] })
  if (script) {
    // 1.3.19 registered only the top frame.
    if (!script.allFrames && chrome.scripting.updateContentScripts)
      await chrome.scripting.updateContentScripts([{ id, allFrames: true }])
    return
  }
  await chrome.scripting.registerContentScripts([
    {
      id,
      matches: [editorPattern(origin)],
      js: ['bundles/content.js'],
      allFrames: true,
      persistAcrossSessions: true,
    },
  ])
}

export async function savedEditors() {
  const local = chrome.storage.local
  const keys = local.getKeys ? await local.getKeys() : Object.keys(await local.get(null))
  const ids = keys.filter(key => key.startsWith(editorAccessPrefix))
  if (!ids.length) return []
  const values = await local.get(ids)
  return ids
    .filter(id => values[id] === true)
    .map(id => id.slice(editorAccessPrefix.length))
    .filter(
      origin => origin && origin !== officialEditor && supportedEditorOrigin(origin) === origin
    )
}

// Chromium can drop dynamic registrations on extension reload. A browser host
// permission alone must never grant access to another editor on the same host.
export async function restoreEditorScripts() {
  const origins = await savedEditors()
  await Promise.all(
    origins.map(async origin => {
      if (await chrome.permissions.contains({ origins: [editorPattern(origin)] }))
        await registerEditor(origin)
    })
  )
}
