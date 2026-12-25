import { wordPressPendingKey, wordPressPermission } from '@cose/core/src/platforms/wordpress.js'

import { showMcpSettings } from './mcp-popup.js'
import { popupLocale } from './popup-locale.js'
import { editorMessages, showEditorAccess } from './editor-access.js'

const locale = await popupLocale(chrome, new URLSearchParams(location.search).get('lang'))
const copy = editorMessages[locale]

document.querySelector('h1').textContent = copy.title
const intro = document.querySelector('.editor-intro')
const link = intro.querySelector('a')
const [before, after] = copy.intro.split('{editor}')
link.textContent = copy.editor
intro.replaceChildren(before, link, after)
document.querySelector('.editor-actions .editor-hint').textContent = copy.noEditor
const openOfficial = document.getElementById('openOfficial')
openOfficial.textContent = copy.openOfficial
openOfficial.addEventListener('click', e => {
  e.preventDefault()
  chrome.tabs.create({ url: 'https://md.doocs.org' })
  window.close()
})

async function showWordPressPermission() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id) return
  const key = wordPressPendingKey(tab.id)
  const { [key]: pending } = await chrome.storage.session.get(key)
  if (!pending) return
  if (pending.expires < Date.now()) {
    await chrome.storage.session.remove(key)
    return
  }
  const permission = wordPressPermission(`https://${pending.host}/`)
  if (await chrome.permissions.contains(permission)) return

  const section = document.getElementById('wordpressPermission')
  const button = document.getElementById('allowWordPress')
  button.textContent = copy.allowHost
  const status = document.getElementById('wordpressPermissionStatus')
  document.getElementById('wordpressHost').textContent =
    `${pending.platform ?? 'WordPress'} · ${pending.host}`
  section.hidden = false
  button.addEventListener('click', async () => {
    button.disabled = true
    try {
      if (await chrome.permissions.request(permission)) {
        await chrome.storage.session.remove(key)
        window.close()
        return
      }
      status.textContent = copy.hostDenied
    } catch {
      status.textContent = copy.hostFailed
    } finally {
      button.disabled = false
    }
  })
}

showWordPressPermission().catch(() => {})
showEditorAccess(locale)
showMcpSettings(locale).catch(console.error)

document.documentElement.lang = locale
