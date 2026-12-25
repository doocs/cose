import assert from 'node:assert/strict'
import test from 'node:test'
import { editorAccessPrefix, officialEditor } from '../packages/core/src/editor-origin.js'
import {
  checkDevtoLogin,
  loadDevtoConnection,
  saveDevtoConnection,
  syncDevtoDraft,
} from '../packages/core/src/platforms/devto.js'

const hosted = 'https://editor.example'
const other = hosted + ':8443'
const account = username => ({ username, apiKey: 'test-' + username })
const sender = origin => ({ url: origin + '/editor', frameId: 0, tab: { id: 1, url: origin } })
const draft = { title: 'Test', markdown: 'Body' }

function mockDevto(t, legacy) {
  const storage = {
    [editorAccessPrefix + hosted]: true,
    [editorAccessPrefix + other]: true,
  }
  if (legacy) storage.devtoConnection = legacy
  const previous = globalThis.chrome
  t.after(() => {
    globalThis.chrome = previous
  })
  globalThis.chrome = {
    storage: {
      local: {
        get: async keys => Object.fromEntries([keys].flat().map(key => [key, storage[key]])),
        set: async values => Object.assign(storage, values),
        remove: async keys => {
          for (const key of [keys].flat()) delete storage[key]
        },
      },
    },
  }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const apiKey = options.headers['api-key']
    calls.push([options.method, apiKey])
    if (url.endsWith('/users/me')) return Response.json({ username: apiKey.slice(5) })
    return Response.json({ id: 1, published: false }, { status: 201 })
  })
  return { calls, storage }
}

test('an unbound DEV.to key belongs only to official MD, including after another editor disconnects', async t => {
  const legacy = account('original')
  mockDevto(t, legacy)
  assert.deepEqual(await loadDevtoConnection(officialEditor), legacy)
  assert.equal(await loadDevtoConnection(hosted), null)
  await saveDevtoConnection(hosted, account('other'))
  await saveDevtoConnection(hosted, null)
  assert.equal(await loadDevtoConnection(hosted), null)
  assert.deepEqual(await loadDevtoConnection(officialEditor), legacy)
  await saveDevtoConnection(officialEditor, null)
  assert.equal(await loadDevtoConnection(officialEditor), null)
})

test('a legacy DEV.to binding stays with its exact origin, even when official MD changes accounts', async t => {
  const legacy = { ...account('original'), editorOrigin: hosted }
  const { storage } = mockDevto(t, legacy)
  assert.equal(await loadDevtoConnection(officialEditor), null)
  assert.equal(await loadDevtoConnection(other), null)
  await saveDevtoConnection(officialEditor, account('official'))
  assert.deepEqual(await loadDevtoConnection(hosted), legacy)
  await saveDevtoConnection(hosted, account('replacement'))
  assert.equal(storage.devtoConnection, undefined)
  assert.deepEqual(await loadDevtoConnection(hosted), account('replacement'))
  await saveDevtoConnection(hosted, null)
  assert.equal(await loadDevtoConnection(hosted), null)
  assert.deepEqual(await loadDevtoConnection(officialEditor), account('official'))
})

test('login and draft requests use the requesting editor key and stop on revoke or disconnect', async t => {
  const { calls, storage } = mockDevto(t, { ...account('official'), editorOrigin: null })
  await saveDevtoConnection(hosted, account('hosted'))
  await saveDevtoConnection(other, account('other'))
  const frame = { ...sender(hosted), frameId: 2 }
  assert.deepEqual(await checkDevtoLogin(frame), { loggedIn: true, username: 'hosted' })
  assert.equal((await syncDevtoDraft(draft, frame)).success, true)
  assert.equal((await syncDevtoDraft(draft, sender(other))).success, true)
  assert.equal((await checkDevtoLogin(sender(officialEditor))).username, 'official')

  const crossOrigin = { ...frame, tab: sender(other).tab }
  assert.equal((await syncDevtoDraft(draft, crossOrigin)).success, false)
  delete storage[editorAccessPrefix + hosted]
  assert.equal((await syncDevtoDraft(draft, frame)).success, false)
  await saveDevtoConnection(other, null)
  assert.deepEqual(await checkDevtoLogin(sender(other)), { loggedIn: false })
  assert.equal((await syncDevtoDraft(draft, sender(other))).success, false)
  assert.deepEqual(calls, [
    ['GET', 'test-hosted'],
    ['POST', 'test-hosted'],
    ['POST', 'test-other'],
    ['GET', 'test-official'],
  ])
})
