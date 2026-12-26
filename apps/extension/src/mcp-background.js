import {
  MCP_BRIDGE_PORT,
  MCP_BRIDGE_VERSION,
  mcpBrowser,
  MCP_SETUP_TOKEN_KEY,
  pairingProof,
} from '@cose/core/src/mcp-protocol.js'

const settingsKey = 'coseMcpPairing'
const windowKey = 'coseMcpWindow'
const reconnectAlarm = 'coseMcpReconnect'
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
const hexPattern = /^[0-9a-f]{64}$/

// Only the popup uses these keys. Keep the bridge protocol and its diagnostics unchanged.
const closeReasons = new Map([
  ['Pairing required', 'pairingRequired'],
  ['COSE extension and MCP bridge versions are incompatible', 'incompatible'],
  ['Invalid pairing challenge', 'verifyError'],
  ['Invalid pairing proof or browser name', 'invalidPairing'],
  ['Browser identity or name already paired', 'duplicate'],
  ['Invalid handshake', 'verifyError'],
  ['Invalid message', 'invalidMessage'],
  ['Unexpected platform', 'invalidMessage'],
  ['Invalid MCP bridge message', 'invalidMessage'],
])

export function installMcpBridge(syncArticle) {
  const api = globalThis.browser ?? chrome
  const browser = mcpBrowser(api)
  if (!browser) return
  const { origin, name: defaultName } = browser

  const popupUrl = api.runtime.getURL('popup.html')
  let connection
  let connecting
  let batch
  let running = false
  let outcome = ''
  let generation = 0
  let updating = false

  async function settings() {
    return (await api.storage.local.get(settingsKey))[settingsKey]
  }

  async function targetWindow(restoreWindow) {
    const stored = (await api.storage.session.get(windowKey))[windowKey]
    if (stored !== undefined) {
      const window = await api.windows.get(stored).catch(() => null)
      return window?.type === 'normal' && !window.incognito ? window.id : undefined
    }
    if (!restoreWindow) return undefined
    const windows = (await api.windows.getAll({ windowTypes: ['normal'] })).filter(
      w => !w.incognito
    )
    if (windows.length !== 1) return undefined
    await api.storage.session.set({ [windowKey]: windows[0].id })
    return windows[0].id
  }

  function send(socket, message) {
    if (connection?.socket === socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message))
    }
  }

  function disconnect() {
    generation++
    batch = undefined
    const previous = connection
    connection = undefined
    previous?.socket.close()
  }

  async function openConnection(currentGeneration, restoreWindow) {
    const pairing = await settings()
    if (!pairing || currentGeneration !== generation) return
    if (!(await api.alarms.get(reconnectAlarm))) {
      await api.alarms.create(reconnectAlarm, { periodInMinutes: 0.5 })
    }
    const windowId = await targetWindow(restoreWindow)
    if (currentGeneration !== generation || windowId === undefined) return

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(pairing.token),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign', 'verify']
    )
    if (currentGeneration !== generation) return

    const clientNonce = hex(crypto.getRandomValues(new Uint8Array(32)))
    const proof = (role, serverNonce) =>
      new TextEncoder().encode(pairingProof(role, origin, clientNonce, serverNonce))
    const socket = new WebSocket(`ws://127.0.0.1:${MCP_BRIDGE_PORT}/cose`)
    const state = { socket, windowId, authenticated: false }
    connection = state
    let serverVerified = false
    const handshakeTimeout = setTimeout(() => socket.close(), 6000)
    const heartbeat = setInterval(() => {
      if (state.authenticated) send(socket, { type: 'ping' })
    }, 20000)

    socket.addEventListener('open', () => {
      send(socket, { type: 'hello', protocol: MCP_BRIDGE_VERSION, nonce: clientNonce })
    })
    socket.addEventListener('close', event => {
      clearTimeout(handshakeTimeout)
      clearInterval(heartbeat)
      if (connection !== state) return
      connection = undefined
      batch = undefined
      outcome = event.reason ? (closeReasons.get(event.reason) ?? 'connectionError') : ''
    })
    socket.addEventListener('message', async event => {
      if (connection !== state) return
      try {
        const message = JSON.parse(event.data)
        if (!state.authenticated) {
          if (!serverVerified && message.type === 'challenge') {
            const { nonce, proof: signature } = message
            if (
              typeof nonce !== 'string' ||
              !hexPattern.test(nonce) ||
              typeof signature !== 'string' ||
              !hexPattern.test(signature) ||
              !(await crypto.subtle.verify(
                'HMAC',
                key,
                Uint8Array.from(signature.match(/../g), byte => Number.parseInt(byte, 16)),
                proof('server', nonce)
              ))
            ) {
              disconnect()
              outcome = 'verifyError'
              return
            }
            const signatureBytes = await crypto.subtle.sign('HMAC', key, proof('extension', nonce))
            serverVerified = true
            send(socket, {
              type: 'pair',
              browserId: pairing.id,
              name: pairing.name,
              proof: hex(new Uint8Array(signatureBytes)),
            })
          } else if (serverVerified && message.type === 'paired' && message.id === pairing.id) {
            clearTimeout(handshakeTimeout)
            state.authenticated = true
            outcome = ''
          } else {
            socket.close(4008, 'Invalid handshake')
          }
          return
        }

        if (message.type === 'execute' && message.article && !batch && !running) {
          outcome = ''
          batch = { ...message.article, id: message.id, next: 0, outcomes: [] }
        }

        if (!batch || batch.id !== message.id) return
        if (message.type === 'expired') {
          outcome = 'timeout'
          batch = undefined
        } else if (message.type === 'execute' && !running) {
          const article = batch
          const platform = article.platforms[article.next]
          if (!platform || message.platform !== platform.id) {
            socket.close(4008, 'Unexpected platform')
            return
          }
          running = true
          let result
          try {
            const window = await api.windows.get(windowId).catch(() => null)
            if (!window || connection !== state) {
              result = { status: 'not_confirmed', message: '目标窗口已关闭或配对已断开。' }
            } else {
              result = await syncArticle({ ...article, platform }, windowId)
            }
          } catch (error) {
            result = { status: 'not_confirmed', message: error.message || '无法确认同步结果。' }
          } finally {
            running = false
          }
          if (batch === article) {
            article.next++
            const message = typeof result.message === 'string' ? result.message : ''
            article.outcomes.push({
              id: platform.id,
              name: platform.name,
              status: result.status,
              link: result.status === 'saved' ? message.match(/https?:\/\/\S+$/)?.[0] : undefined,
              diagnostic: result.status === 'not_confirmed' ? message : undefined,
            })
            outcome = article.outcomes
            if (article.next === article.platforms.length) batch = undefined
          }
          send(socket, {
            type: 'result',
            id: article.id,
            platform: platform.id,
            status: result.status,
            message: result.message,
          })
        }
      } catch {
        socket.close(4008, 'Invalid MCP bridge message')
      }
    })
  }

  async function connect(restoreWindow = false) {
    if (connection || connecting || running || updating) return
    connecting = openConnection(generation, restoreWindow)
    try {
      await connecting
    } finally {
      connecting = undefined
    }
  }

  const reconnect = () =>
    connect().catch(() => {
      outcome = 'connectionError'
    })
  api.runtime.onStartup?.addListener(reconnect)
  api.runtime.onInstalled?.addListener(reconnect)
  api.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === reconnectAlarm)
      connect(true).catch(() => {
        outcome = 'connectionError'
      })
  })
  api.windows.onRemoved.addListener(windowId => {
    if (connection?.windowId === windowId) disconnect()
  })

  api.runtime.onMessage.addListener((request, sender, respond) => {
    if (
      typeof request?.type !== 'string' ||
      !request.type.startsWith('MCP_PAIR_') ||
      sender.url !== popupUrl ||
      !Number.isInteger(request.windowId) ||
      (sender.tab && sender.tab.windowId !== request.windowId)
    ) {
      return false
    }
    const { windowId } = request
    async function handle() {
      const window = await api.windows.get(windowId).catch(() => null)
      if (window?.type !== 'normal' || window.incognito) return { error: 'normalWindow' }
      const pairing = await settings()
      if (request.type === 'MCP_PAIR_STATUS') {
        return {
          enabled: Boolean(pairing),
          name: pairing?.name,
          connected: Boolean(connection?.authenticated),
          isTargetWindow:
            (connection?.windowId ?? (pairing && (await targetWindow(false)))) === windowId,
          connecting: Boolean(connecting || (connection && !connection.authenticated)),
          outcome,
          running,
        }
      }
      if (request.type === 'MCP_PAIR_SAVE') {
        const requestedName = typeof request.name === 'string' ? request.name.trim() : ''
        const name = requestedName || pairing?.name || defaultName
        const token = request.token || pairing?.token
        if (name.length > 60 || !/^[A-Za-z0-9_-]{32,128}$/.test(token || '')) {
          return { error: 'invalidPairing' }
        }
        if (updating) return { error: 'busy' }
        updating = true
        try {
          disconnect()
          await connecting
          await api.storage.local.set({
            [settingsKey]: {
              id: pairing?.id ?? crypto.randomUUID(),
              name,
              token,
            },
          })
          await api.storage.session.set({ [windowKey]: windowId })
          await api.storage.session.remove(MCP_SETUP_TOKEN_KEY)
          outcome = ''
        } finally {
          updating = false
        }
        await connect()
      } else if (request.type === 'MCP_PAIR_RETRY') {
        if (!pairing || (await targetWindow(false)) !== windowId) {
          return { error: 'saveFirst' }
        }
        outcome = ''
        await connect()
      } else if (request.type === 'MCP_PAIR_DISABLE') {
        if (updating) return { error: 'busy' }
        updating = true
        try {
          disconnect()
          await connecting
          await api.storage.local.remove(settingsKey)
          await api.storage.session.remove([windowKey, MCP_SETUP_TOKEN_KEY])
          await api.alarms.clear(reconnectAlarm)
          outcome = ''
        } finally {
          updating = false
        }
      }
      return { ok: true }
    }
    handle().then(respond, () => respond({ error: 'actionError' }))
    return true
  })
  reconnect()
}
