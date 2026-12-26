import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

import { editorAccessPrefix, isTrustedEditor } from '../apps/extension/src/editor-trust.js'

test('only trusted top-level editors and verified same-origin frames can access the bridge', async t => {
  const stored = new Map()
  const previous = globalThis.chrome
  t.after(() => {
    globalThis.chrome = previous
  })
  globalThis.chrome = {
    storage: { local: { get: async key => ({ [key]: stored.get(key) }) } },
  }

  const official = 'https://md.doocs.org'
  const sender = { frameId: 0, url: official + '/editor', tab: { id: 7 } }
  // Firefox may omit sender.origin. Chrome can report an opaque origin for a sandbox.
  assert.equal(await isTrustedEditor(sender), true)
  assert.equal(await isTrustedEditor({ ...sender, origin: 'null' }), false)
  assert.equal(await isTrustedEditor({ ...sender, origin: 'https://other.example' }), false)
  const frame = { ...sender, frameId: 1, tab: { id: 7, url: official + '/host/' } }
  assert.equal(await isTrustedEditor(frame), true)
  assert.equal(await isTrustedEditor({ ...frame, origin: official }), true)
  assert.equal(await isTrustedEditor({ ...frame, origin: 'null' }), false)
  assert.equal(await isTrustedEditor({ ...frame, frameId: -1 }), false)
  assert.equal(await isTrustedEditor({ ...frame, frameId: undefined }), false)
  assert.equal(await isTrustedEditor({ ...frame, tab: { id: 7 } }), false)
  assert.equal(
    await isTrustedEditor({ ...frame, tab: { id: 7, url: 'https://other.example/' } }),
    false
  )
  assert.equal(await isTrustedEditor({ ...sender, tab: { id: 7, url: 'about:blank' } }), false)
  assert.equal(await isTrustedEditor({ ...sender, url: official + '.other.example' }), false)
  assert.equal(await isTrustedEditor({ ...sender, url: 'http://md.doocs.org' }), false)

  const origin = 'https://self-hosted.example:8443'
  const editor = { ...sender, url: origin + '/md/index.html' }
  const embedded = { ...editor, frameId: 2, tab: { id: 7, url: origin + '/workspace' } }
  assert.equal(await isTrustedEditor(editor), false)
  assert.equal(await isTrustedEditor(embedded), false)
  stored.set(editorAccessPrefix + origin, true)
  assert.equal(await isTrustedEditor(editor), true)
  assert.equal(await isTrustedEditor(embedded), true)
  // Two individually trusted editors cannot vouch for each other across origins.
  assert.equal(await isTrustedEditor({ ...embedded, tab: frame.tab }), false)
  assert.equal(await isTrustedEditor({ ...frame, tab: embedded.tab }), false)
  assert.equal(
    await isTrustedEditor({ ...embedded, tab: { id: 7, url: 'https://self-hosted.example/' } }),
    false
  )
  assert.equal(await isTrustedEditor({ ...editor, url: 'https://self-hosted.example' }), false)
  assert.equal(
    await isTrustedEditor({ ...editor, url: 'https://sub.self-hosted.example:8443' }),
    false
  )
  stored.delete(editorAccessPrefix + origin)
  assert.equal(await isTrustedEditor(editor), false)
  assert.equal(await isTrustedEditor(embedded), false)

  for (const local of ['http://localhost:5173', 'http://127.0.0.1:5173']) {
    stored.set(editorAccessPrefix + local, true)
    assert.equal(await isTrustedEditor({ ...sender, url: local }), true)
    assert.equal(
      await isTrustedEditor({
        ...frame,
        url: local + '/md/',
        tab: { id: 7, url: local + '/dsh/' },
      }),
      true
    )
  }
  for (const url of ['http://localhost.example', 'https://*.example', 'https://*']) {
    stored.set(editorAccessPrefix + url, true)
    assert.equal(await isTrustedEditor({ ...sender, url }), false)
  }
})

test('revoking and regranting access drops pending account replies and progress', async () => {
  const script = await readFile(
    new URL('../apps/extension/src/content.js', import.meta.url),
    'utf8'
  )
  const origin = 'https://self-hosted.example:8443'
  const replies = []
  const pending = Promise.withResolvers()
  let onPageMessage, onProgress, onChanged, channel
  const window = {
    location: new URL(origin),
    addEventListener: (_, fn) => (onPageMessage = fn),
    removeEventListener: () => (onPageMessage = null),
    dispatchEvent() {},
    postMessage(message, target) {
      assert.equal(target, origin)
      assert.ok(!('channel' in message))
      replies.push(message)
    },
  }
  window.top = window.parent = window
  const document = { createElement: () => ({}), head: { appendChild() {} } }
  const chrome = {
    storage: { onChanged: { addListener: fn => (onChanged = fn) } },
    runtime: {
      getURL: path => 'chrome-extension://test/' + path,
      onMessage: {
        addListener: fn => (onProgress = fn),
        removeListener: () => (onProgress = null),
      },
      async sendMessage(request) {
        if (request.type === 'CHECK_EDITOR_ACCESS') return { allowed: true }
        if (request.type === 'CHECK_PLATFORM_STATUS') return pending.promise
        if (request.type === 'CHECK_PLATFORM_STATUS_PROGRESSIVE') channel = request.channel
      },
    },
  }
  await runInNewContext(script, { window, document, chrome, crypto, CustomEvent })
  const send = type =>
    onPageMessage({ source: window, origin, data: { source: 'cose-page', type } })
  await send('CHECK_PLATFORM_STATUS_PROGRESSIVE')
  const update = { type: 'PLATFORM_STATUS_UPDATE', editorOrigin: origin, channel }
  assert.ok(channel)
  onProgress({ ...update, editorOrigin: 'https://self-hosted.example' })
  onProgress({ ...update, channel: 'another document' })
  assert.equal(replies.length, 1)
  onProgress(update)
  assert.equal(replies.length, 2)

  const inFlight = send('CHECK_PLATFORM_STATUS')
  const key = editorAccessPrefix + origin
  onChanged({ [key]: { oldValue: true } }, 'local')
  assert.equal(onPageMessage, null)
  assert.equal(onProgress, null)
  onChanged({ [key]: { newValue: true } }, 'local')
  await new Promise(resolve => setImmediate(resolve))
  onProgress(update)
  pending.resolve({ status: { wechat: { username: 'stale' } } })
  await inFlight
  assert.equal(replies.length, 2)
  await send('CHECK_PLATFORM_STATUS_PROGRESSIVE')
  assert.notEqual(channel, update.channel)
  assert.equal(replies.length, 3)
})
