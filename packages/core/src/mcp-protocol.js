export const MCP_BRIDGE_VERSION = 5
export const MCP_BRIDGE_PORT = 17831
export const MCP_DEFAULT_BROWSER_NAME = 'Chrome'
export const MCP_SETUP_TOKEN_KEY = 'coseMcpSetupToken'

// Runtime origins on Firefox and Safari identify the installation, not the store ID.
export function mcpBrowserName(origin) {
  if (typeof origin !== 'string') return null
  if (/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) return MCP_DEFAULT_BROWSER_NAME
  const match =
    /^(moz-extension|safari-web-extension):\/\/([\da-fA-F]{8}(?:-[\da-fA-F]{4}){3}-[\da-fA-F]{12})$/.exec(
      origin
    )
  if (!match) return null
  return match[1] === 'moz-extension' ? 'Firefox' : 'Safari'
}

export function mcpBrowser(api) {
  if (
    !api.runtime.getManifest().permissions.includes('alarms') ||
    !api.alarms?.onAlarm?.addListener ||
    !api.alarms.create ||
    !api.storage?.session?.get ||
    !api.storage.session.set ||
    !api.windows?.onRemoved?.addListener ||
    !api.windows.getCurrent ||
    !globalThis.crypto?.subtle ||
    !globalThis.crypto?.randomUUID ||
    !globalThis.WebSocket
  ) {
    return null
  }
  const origin = api.runtime.getURL('').replace(/\/$/, '')
  const name = mcpBrowserName(origin)
  return name ? { name, origin } : null
}

export function pairingProof(role, origin, clientNonce, serverNonce) {
  return JSON.stringify([MCP_BRIDGE_VERSION, role, origin, clientNonce, serverNonce])
}
