import { runDocumentTask } from './document-tasks.js'

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || sender.tab || !message.type?.startsWith('OFFSCREEN_')) {
    return false
  }
  runDocumentTask(message).then(sendResponse, () => sendResponse(null))
  return true
})
