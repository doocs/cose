import {
  isTrustedEditorOrigin,
  supportedEditorOrigin,
} from '../../../packages/core/src/editor-origin.js'

export {
  editorAccessPrefix,
  officialEditor,
  isTrustedEditorOrigin,
  supportedEditorOrigin,
} from '../../../packages/core/src/editor-origin.js'

export async function isTrustedEditor(sender) {
  if (!Number.isInteger(sender.tab?.id) || !Number.isInteger(sender.frameId) || sender.frameId < 0)
    return false
  // A child frame needs affirmative evidence of the top-level editor origin.
  if (sender.frameId > 0 && !sender.tab.url) return false
  const origin = supportedEditorOrigin(sender.url)
  if (!origin || (sender.origin !== undefined && sender.origin !== origin)) return false
  if (sender.tab.url && supportedEditorOrigin(sender.tab.url) !== origin) return false
  return isTrustedEditorOrigin(origin)
}
