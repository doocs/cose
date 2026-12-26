import assert from 'node:assert/strict'
import test from 'node:test'

import { editorMessages } from '../apps/extension/src/editor-access.js'
import { mcpPopupMessages } from '../apps/extension/src/mcp-popup-messages.js'
import { normalizeLocale, popupLocale } from '../apps/extension/src/popup-locale.js'

const locales = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'es-ES', 'fr-FR', 'de-DE', 'ru-RU', 'pt-BR']

function popup() {
  const tab = { id: 13, url: 'http://localhost:5173/md/', title: '微信 Markdown 编辑器' }
  const requests = []
  const api = {
    tabs: {
      query: async () => [tab],
      sendMessage: async () => {
        throw new Error('No receiver')
      },
    },
    scripting: {
      executeScript: async args => {
        requests.push(args.target)
        return [{ result: 'zh-CN' }]
      },
    },
    i18n: { getUILanguage: () => 'de' },
  }
  return { api, requests, tab }
}

test('the current MD tab wins over the browser language and stale popup hints', async () => {
  const { api, requests } = popup()
  for (const locale of locales) {
    api.tabs.sendMessage = async (id, message, target) => {
      assert.equal(id, 13)
      assert.deepEqual(message, { type: 'GET_EDITOR_LOCALE' })
      assert.deepEqual(target, { frameId: 0 })
      return locale
    }
    assert.equal(await popupLocale(api, 'en-US'), locale)
  }
  assert.deepEqual(requests, [])
})

test('before a first grant the toolbar can read the top MD language without installing a bridge', async () => {
  const { api, requests } = popup()
  assert.equal(await popupLocale(api), 'zh-CN')
  assert.deepEqual(requests, [{ tabId: 13, frameIds: [0] }])
})

test('other tabs and pages that disallow scripting fall back without reading their DOM', async () => {
  const { api, requests, tab } = popup()
  tab.url = 'chrome://extensions/'
  assert.equal(await popupLocale(api), 'de-DE')
  tab.url = 'https://example.org/'
  tab.title = 'Unrelated Markdown page'
  assert.equal(await popupLocale(api, 'pt-PT'), 'pt-BR')
  assert.deepEqual(requests, [])
  tab.url = 'https://md.doocs.org/'
  api.scripting.executeScript = async () => {
    throw new Error('Restricted')
  }
  assert.equal(await popupLocale(api), 'de-DE')
})

test('regional tags normalize to MD locales and unknown data cannot select arbitrary keys', () => {
  for (const [tag, expected] of [
    ['zh-Hant-HK', 'zh-TW'],
    ['zh_MO', 'zh-TW'],
    ['zh-Hans', 'zh-CN'],
    ['ja', 'ja-JP'],
    ['pt-PT', 'pt-BR'],
    ['es-MX', 'es-ES'],
    ['fr-CA', 'fr-FR'],
    ['__proto__', 'en-US'],
    ['constructor', 'en-US'],
    [null, 'en-US'],
  ])
    assert.equal(normalizeLocale(tag), expected)
})

test('all editor translations keep the help link and permission labels', () => {
  for (const locale of locales) {
    const copy = editorMessages[locale]
    assert.deepEqual(Object.keys(copy).sort(), Object.keys(editorMessages['en-US']).sort())
    assert.equal(copy.intro.split('{editor}').length, 2)
    for (const value of Object.values(copy)) assert.ok(value.trim())
  }
})

test('MCP labels, setup instructions and status messages are complete in every language', () => {
  const expected = Object.keys(mcpPopupMessages['en-US']).sort()
  for (const locale of locales) {
    const copy = mcpPopupMessages[locale]
    assert.ok(copy, locale)
    assert.deepEqual(Object.keys(copy).sort(), expected)
    for (const value of Object.values(copy)) assert.ok(value.trim())
    assert.match(copy.connected, /\{name\}/)
    assert.match(copy.connectedOther, /\{name\}/)
  }
})
