import { editorOrigin } from '../../../packages/core/src/platforms/devto.js'

export const officialEditor = 'https://md.doocs.org'
export const editorAccessPrefix = 'editor-access:'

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

export async function isTrustedEditor(sender) {
  if (sender.frameId !== 0 || !Number.isInteger(sender.tab?.id)) return false
  const origin = supportedEditorOrigin(sender.url)
  if (!origin || (sender.origin !== undefined && sender.origin !== origin)) return false
  if (sender.tab.url && supportedEditorOrigin(sender.tab.url) !== origin) return false
  return isTrustedEditorOrigin(origin)
}
