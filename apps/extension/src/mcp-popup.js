import { mcpBrowser, MCP_SETUP_TOKEN_KEY } from '@cose/core/src/mcp-protocol.js'
import { logoutPlatformName } from './logout-messages.js'
import { mcpPopupMessages } from './mcp-popup-messages.js'

const setupGuide = 'https://github.com/doocs/cose/blob/main/apps/mcp-server/README.md'

export async function showMcpSettings(locale) {
  const messages = mcpPopupMessages[locale] ?? mcpPopupMessages['en-US']
  const api = globalThis.browser ?? chrome
  const browser = mcpBrowser(api)
  if (!browser) return
  document.getElementById('mcpOrigin').textContent = browser.origin
  const panel = document.getElementById('mcpPanel')
  const window = await api.windows.getCurrent()
  if (!Number.isInteger(window.id) || window.incognito) return
  for (const element of panel.querySelectorAll('[data-mcp]')) {
    element.textContent = messages[element.dataset.mcp]
  }
  const send = message => api.runtime.sendMessage({ ...message, windowId: window.id })
  const form = document.getElementById('pair')
  const connect = document.getElementById('connect')
  const disconnect = document.getElementById('disconnect')
  const retry = document.getElementById('retryMcp')
  const setup = document.getElementById('copyMcpSetup')
  const setupText = document.getElementById('mcpSetupText')
  const toggleSetup = document.getElementById('toggleMcpSetup')
  const setupStatus = document.getElementById('mcpSetupStatus')
  const name = document.getElementById('name')
  const token = document.getElementById('token')
  const copyToken = async value => navigator.clipboard.writeText(value)
  const generate = document.getElementById('generateMcpToken')
  const tokenStatus = document.getElementById('mcpTokenStatus')
  const status = document.getElementById('status')
  const diagnostics = document.getElementById('mcpDiagnostics')
  const details = document.getElementById('mcpDiagnosticText')
  setupText.setAttribute('aria-label', messages.setupLabel)
  setupText.value = [messages.setupPrompt, setupGuide].join('\n')
  showSetupPrompt(false)
  panel.hidden = false
  let initialized = false
  let busy = false
  let actionError

  function formatOutcome(outcome) {
    const results = []
    const errors = []
    if (Array.isArray(outcome)) {
      for (const { id, name, status, link, diagnostic } of outcome) {
        const platform = logoutPlatformName({ id, name }, locale)
        results.push(
          [platform, messages[status] ?? messages.not_confirmed, link].filter(Boolean).join(' · ')
        )
        if (diagnostic) errors.push([platform, diagnostic].join(' · '))
      }
    } else if (outcome) {
      results.push(messages[outcome] ?? messages.connectionError)
    }
    const text = errors.join(' ')
    if (details.textContent !== text) {
      diagnostics.open = false
      details.textContent = text
    }
    diagnostics.hidden = !text
    return results.join(' ')
  }

  async function refresh() {
    if (busy) return
    const state = await send({ type: 'MCP_PAIR_STATUS' })
    if (busy) return
    if (!state || state.error) {
      diagnostics.hidden = true
      status.textContent = messages[state?.error] ?? messages.readError
      status.hidden = false
      return
    }
    if (!initialized) {
      name.value = state.name ?? browser.name
      initialized = true
      connect.disabled = false
      const stored = await api.storage.session.get(MCP_SETUP_TOKEN_KEY)
      if (!token.value && stored[MCP_SETUP_TOKEN_KEY]) {
        token.value = stored[MCP_SETUP_TOKEN_KEY]
        tokenStatus.textContent = messages.tokenStaged
      }
    }
    token.required = !state.enabled
    token.placeholder = state.enabled ? messages.reuseToken : ''
    connect.textContent = state.enabled ? messages.save : messages.enable
    disconnect.hidden = !state.enabled
    retry.hidden = !state.enabled || state.connected || !state.isTargetWindow
    const connectionStatus = state.connected
      ? (state.isTargetWindow ? messages.connected : messages.connectedOther).replace(
          '{name}',
          () => state.name
        )
      : !state.enabled
        ? ''
        : !state.isTargetWindow
          ? messages.chooseWindow
          : state.connecting
            ? messages.connecting
            : messages.waiting
    const nextStatus =
      actionError ||
      [connectionStatus, state.running ? messages.running : '', formatOutcome(state.outcome)]
        .filter(Boolean)
        .join(' ')
    if (status.textContent !== nextStatus) status.textContent = nextStatus
    status.hidden = !nextStatus
  }

  async function update(request) {
    if (busy) return
    busy = true
    actionError = undefined
    connect.disabled = true
    disconnect.disabled = true
    generate.disabled = true
    retry.disabled = true
    let error
    try {
      const result = await send(request)
      if (!result?.ok) error = messages[result?.error] ?? messages.actionError
    } catch {
      error = messages.actionError
    } finally {
      busy = false
      connect.disabled = false
      disconnect.disabled = false
      generate.disabled = false
      retry.disabled = false
    }
    if (error) {
      actionError = error
      diagnostics.hidden = true
      status.hidden = false
      status.textContent = error
      return false
    }
    await refresh()
    return true
  }

  function showSetupPrompt(visible) {
    setupText.hidden = !visible
    toggleSetup.setAttribute('aria-expanded', String(visible))
    toggleSetup.textContent = visible ? messages.hideSetup : messages.showSetup
  }

  toggleSetup.addEventListener('click', () => showSetupPrompt(setupText.hidden))
  setup.addEventListener('click', async () => {
    setupStatus.hidden = false
    try {
      await navigator.clipboard.writeText(setupText.value.trim())
      setupStatus.textContent = messages.setupCopied
    } catch {
      showSetupPrompt(true)
      setupText.focus()
      setupText.select()
      setupStatus.textContent = messages.setupSelected
    }
  })
  retry.addEventListener('click', () => update({ type: 'MCP_PAIR_RETRY' }))

  token.addEventListener('invalid', () => token.setCustomValidity(messages.invalidPairing))
  token.addEventListener('input', () => token.setCustomValidity(''))
  generate.addEventListener('click', async () => {
    token.setCustomValidity('')
    const pairingToken = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte =>
      byte.toString(16).padStart(2, '0')
    ).join('')
    token.type = 'password'
    token.value = pairingToken
    const [copied, staged] = await Promise.allSettled([
      copyToken(pairingToken),
      api.storage.session.set({ [MCP_SETUP_TOKEN_KEY]: pairingToken }),
    ])
    if (token.value !== pairingToken) return
    if (copied.status === 'fulfilled') {
      tokenStatus.textContent = messages.tokenCopied
    } else {
      token.type = 'text'
      token.focus()
      token.select()
      tokenStatus.textContent = messages.tokenManual
    }
    if (staged.status === 'rejected') tokenStatus.textContent += ' ' + messages.copyBeforeClosing
  })

  form.addEventListener('submit', async event => {
    event.preventDefault()
    const pairingToken = token.value
    const saved = await update({
      type: 'MCP_PAIR_SAVE',
      name: name.value,
      token: pairingToken,
    })
    if (saved && token.value === pairingToken) {
      token.value = ''
      token.type = 'password'
      tokenStatus.textContent = messages.tokenUpdate
    }
  })

  disconnect.addEventListener('click', async () => {
    if (await update({ type: 'MCP_PAIR_DISABLE' })) {
      name.value = browser.name
      token.value = ''
      token.type = 'password'
      tokenStatus.textContent = ''
    }
  })
  const refreshPage = () =>
    refresh().catch(() => {
      status.hidden = false
      diagnostics.hidden = true
      status.textContent = messages.readError
    })
  refreshPage()
  setInterval(refreshPage, 1000)
}
