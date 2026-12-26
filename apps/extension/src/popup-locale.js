import { officialEditor, supportedEditorOrigin } from './editor-trust.js'

const languages = {
  en: 'en-US',
  ja: 'ja-JP',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  ru: 'ru-RU',
  pt: 'pt-BR',
}

function supportedLocale(locale) {
  if (typeof locale !== 'string') return
  const [language, ...subtags] = locale.trim().replaceAll('_', '-').toLowerCase().split('-')
  if (language === 'zh') {
    return subtags.some(part => ['hant', 'tw', 'hk', 'mo'].includes(part)) ? 'zh-TW' : 'zh-CN'
  }
  if (Object.hasOwn(languages, language)) return languages[language]
}

export function normalizeLocale(locale) {
  return supportedLocale(locale) || 'en-US'
}

async function currentEditorLocale(api) {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true })
  if (!Number.isInteger(tab?.id)) return
  try {
    const lang = await api.tabs.sendMessage(tab.id, { type: 'GET_EDITOR_LOCALE' }, { frameId: 0 })
    const selected = supportedLocale(lang)
    if (selected) return selected
  } catch {
    // There is no content script before the first grant or just after an extension update.
  }

  // A toolbar click grants temporary activeTab access. Read only the top-level
  // language on an MD tab. This hint must never authorize the editor bridge.
  const origin = supportedEditorOrigin(tab.url)
  const looksLikeMD = /markdown/i.test(tab.title) && /wechat|微信|doocs/i.test(tab.title)
  if (!origin || (origin !== officialEditor && !looksLikeMD)) return
  const [frame] = await api.scripting.executeScript({
    target: { tabId: tab.id, frameIds: [0] },
    func: () => document.documentElement.lang,
  })
  return supportedLocale(frame?.result)
}

export async function popupLocale(api, requested) {
  const active = await currentEditorLocale(api).catch(() => undefined)
  return active || supportedLocale(requested) || normalizeLocale(api.i18n.getUILanguage())
}
