import assert from 'node:assert/strict'
import test from 'node:test'
import {
  logoutConfirmation,
  logoutMessages,
  logoutPlatformName,
} from '../apps/extension/src/logout-messages.js'
import { platformSessions } from '../apps/extension/src/platform-sessions.js'

const locales = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'es-ES', 'fr-FR', 'de-DE', 'ru-RU', 'pt-BR']

test('each MD language has its own logout and shared account confirmations', () => {
  const confirmations = new Set()
  const sharedConfirmations = new Set()
  for (const locale of locales) {
    const copy = logoutMessages(locale)
    confirmations.add(copy.confirm)
    sharedConfirmations.add(copy.confirmShared)
    assert.match(copy.confirm, /\{platform\}/)
    assert.match(copy.confirmShared, /\{platform\}/)
    assert.match(copy.confirmShared, /\{account\}/)
  }
  assert.equal(confirmations.size, locales.length)
  assert.equal(sharedConfirmations.size, locales.length)
})

test('each logout confirmation names the platform and warns about the right shared account', () => {
  for (const locale of locales) {
    const copy = logoutMessages(locale)
    for (const platform of platformSessions) {
      const name = logoutPlatformName(platform, locale)
      const message = logoutConfirmation(platform, locale)
      assert.ok(message.includes(name), `${locale} ${platform.id}`)
      assert.doesNotMatch(message, /\{(?:platform|account)\}|undefined/)
      if (!locale.startsWith('zh')) assert.doesNotMatch(name, /\p{Script=Han}/u)
      if (!platform.sharedLogin) {
        assert.equal(message, copy.confirm.replace('{platform}', name))
      } else if (!locale.startsWith('zh')) {
        assert.equal(
          message,
          copy.confirmShared.replace('{platform}', name).replace('{account}', platform.sharedLogin)
        )
      }
    }
  }
})

test('the Baijiahao warning names the shared Baidu account in both Chinese variants', () => {
  const platform = platformSessions.find(item => item.id === 'baijiahao')
  assert.match(logoutConfirmation(platform, 'zh-CN'), /百家号.*百度通行证/)
  assert.match(logoutConfirmation(platform, 'zh-TW'), /百家號.*百度通行證/)
  assert.equal(logoutConfirmation(platform, 'unknown'), logoutConfirmation(platform, 'en-US'))
})
