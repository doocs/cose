import assert from 'node:assert/strict'
import test from 'node:test'

import { requestEditorAccess, restoreEditorScripts } from '../apps/extension/src/editor-grant.js'

const origin = 'http://127.0.0.1:5173'
const id = 'editor-access:' + origin

function setup(t) {
  const previous = globalThis.chrome
  t.after(() => {
    globalThis.chrome = previous
  })
  const calls = []
  const tab = { id: 17, url: origin + '/md/' }
  const prompt = Promise.withResolvers()
  globalThis.chrome = {
    permissions: {
      contains: async () => true,
      request: value => {
        calls.push(value)
        return prompt.promise
      },
    },
    tabs: { query: async () => [tab] },
    scripting: {
      getRegisteredContentScripts: async () => [],
      registerContentScripts: async scripts => {
        calls.push(scripts)
      },
      executeScript: async value => {
        calls.push(value)
      },
    },
    storage: {
      local: {
        getKeys: async () => [id],
        get: async () => ({ [id]: true }),
        set: async value => {
          calls.push(value)
        },
      },
    },
  }
  return { tab, prompt, calls }
}

test('request host access immediately and connect the open editor after the prompt', async t => {
  const { calls, prompt } = setup(t)
  const result = requestEditorAccess(17, origin)
  assert.deepEqual(calls, [{ origins: ['http://127.0.0.1/*'] }])
  prompt.resolve(true)
  assert.deepEqual(await result, { granted: true })
  assert.equal(calls[1][0].id, id)
  assert.equal(calls[1][0].allFrames, true)
  assert.deepEqual(calls[2], { [id]: true })
  assert.deepEqual(calls[3].target, { tabId: 17, allFrames: true })
})

test('denial leaves the bridge unavailable', async t => {
  const { calls, prompt } = setup(t)
  prompt.resolve(false)
  assert.deepEqual(await requestEditorAccess(17, origin), { granted: false })
  assert.equal(calls.length, 1)
})

test('a changed editor or port during consent cannot inherit the grant', async t => {
  const { calls, prompt, tab } = setup(t)
  const result = requestEditorAccess(17, origin)
  tab.url = 'http://127.0.0.1:5174/md/'
  prompt.resolve(true)
  await assert.rejects(result, /active editor changed/)
  assert.equal(calls.length, 1)
})

test('upgrade only adds frame support to existing 1.3.19 editor registrations', async t => {
  const { calls } = setup(t)
  chrome.scripting.getRegisteredContentScripts = async () => [
    { id },
    { id: 'unrelated' },
    { id: 'editor-access:https://example.org', allFrames: true },
  ]
  chrome.scripting.updateContentScripts = async values => calls.push(...values)
  await restoreEditorScripts()
  assert.deepEqual(calls, [{ id, allFrames: true }])
})

test('recreate missing scripts after a reload only for stored editors with host access', async t => {
  const { calls } = setup(t)
  const values = {
    [id]: true,
    'editor-access:https://absent.example': true,
    'editor-access:http://127.0.0.1:5174': false,
    'editor-access:https://other.example/foo': true,
    unrelated: true,
  }
  chrome.storage.local.getKeys = async () => Object.keys(values)
  chrome.storage.local.get = async () => values
  chrome.permissions.contains = async ({ origins }) => origins[0] !== 'https://absent.example/*'
  await restoreEditorScripts()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].length, 1)
  assert.equal(calls[0][0].id, id)
  assert.deepEqual(calls[0][0].matches, ['http://127.0.0.1/*'])
})
