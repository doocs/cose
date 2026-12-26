export const officialEditor = 'https://md.doocs.org'
export const editorAccessPrefix = 'editor-access:'

export function editorOrigin(value) {
  try {
    const url = new URL(value)
    if (
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    ) {
      return url.origin
    }
  } catch {}
  return null
}

export function supportedEditorOrigin(value) {
  const origin = editorOrigin(value)
  // A grant must map to a single literal host in both browsers' match patterns.
  return origin && !/[:*]/.test(new URL(origin).hostname) ? origin : null
}

export async function isTrustedEditorOrigin(value) {
  const origin = supportedEditorOrigin(value)
  if (!origin) return false
  if (origin === officialEditor) return true
  const key = editorAccessPrefix + origin
  return (await chrome.storage.local.get(key))[key] === true
}
