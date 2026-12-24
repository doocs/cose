import { devtoPermission, getDevtoUsername } from '@cose/core/src/platforms/devto.js'
import { connectionFrame } from './connection-frame.js'
import { officialEditor } from './editor-trust.js'

const form = document.getElementById('devtoForm')
const key = document.getElementById('devtoKey')
const status = document.getElementById('devtoStatus')
const connect = document.getElementById('devtoConnect')
const disconnect = document.getElementById('devtoDisconnect')
const locale = new URLSearchParams(location.search).get('lang')
const chinese = locale?.startsWith('zh')
const japanese = locale === 'ja-JP'
const text = (en, zh, ja) => (chinese ? zh : japanese ? ja : en)
document.documentElement.lang = locale || 'en'
connect.textContent = text('Connect', '连接', '接続')
disconnect.textContent = text('Disconnect', '断开连接', '接続を解除')
document.getElementById('devtoHelp').textContent = text(
  'COSE saves the key in this browser. Enter a new key here to replace it.',
  '密钥保存在此浏览器的 COSE 扩展中。需要更换时，直接输入新密钥。',
  'キーはこのブラウザーの COSE に保存されます。更新するには新しいキーを入力してください。'
)

const frame = connectionFrame(form, 'devto')
let connection

function showConnection() {
  const connected = connection?.editorOrigin === frame.origin || frame.origin === officialEditor
  disconnect.hidden = !(connected && connection?.apiKey)
  status.textContent = disconnect.hidden
    ? ''
    : text('Connected as', '已连接', '接続済み') + ' @' + connection.username
}

async function initialize() {
  const source = await chrome.runtime.sendMessage({ type: 'GET_DEVTO_EDITOR' })
  if (!(await frame.authorize(source))) return
  ;({ devtoConnection: connection } = await chrome.storage.local.get('devtoConnection'))
  if (!frame.origin) return
  showConnection()
  connect.disabled = false
}

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (!frame.origin || connect.disabled || !key.value.trim()) return
  const apiKey = key.value.trim()
  connect.disabled = true
  disconnect.disabled = true
  status.textContent = text(
    'Checking your DEV.to key…',
    '正在验证 DEV.to 密钥…',
    'DEV.to のキーを確認しています…'
  )
  try {
    if (!chrome.permissions) {
      const result = await chrome.runtime.sendMessage({
        type: 'CHECK_DEVTO_HOST',
        editorOrigin: frame.origin,
      })
      if (!result?.granted) {
        status.textContent = text(
          'Open COSE in the Firefox toolbar, allow dev.to, then click Connect again.',
          '请在 Firefox 工具栏打开 COSE，授权 dev.to 后再次点击「连接」。',
          'Firefox のツールバーで COSE を開き、dev.to を許可してから再度「接続」を押してください。'
        )
        return
      }
    } else if (!(await chrome.permissions.request(devtoPermission))) {
      status.textContent = text(
        'Allow access to dev.to to connect.',
        '请允许 COSE 访问 dev.to。',
        '接続するには dev.to へのアクセスを許可してください。'
      )
      return
    }
    if (!(await frame.checkAccess())) return
    key.value = ''
    const username = await getDevtoUsername(apiKey)
    if (!(await frame.checkAccess())) return
    const editor =
      frame.origin === officialEditor ? (connection?.editorOrigin ?? null) : frame.origin
    const saved = { apiKey, username, editorOrigin: editor }
    await chrome.storage.local.set({ devtoConnection: saved })
    if (!frame.origin) return
    connection = saved
    showConnection()
    frame.notifyParent()
  } catch {
    status.textContent = text(
      'Could not connect. Check the API key and try again.',
      '连接失败，请检查 API Key 后重试。',
      '接続できませんでした。API キーを確認して再試行してください。'
    )
  } finally {
    connect.disabled = !frame.origin
    disconnect.disabled = !frame.origin
  }
})

disconnect.addEventListener('click', async () => {
  if (!frame.origin || disconnect.hidden || disconnect.disabled) return
  connect.disabled = true
  disconnect.disabled = true
  try {
    if (!(await frame.checkAccess())) return
    await chrome.storage.local.remove('devtoConnection')
    if (!frame.origin) return
    connection = null
    key.value = ''
    showConnection()
    frame.notifyParent()
  } catch {
    status.textContent = text(
      'Could not disconnect.',
      '断开连接失败。',
      '接続を解除できませんでした。'
    )
  } finally {
    connect.disabled = !frame.origin
    disconnect.disabled = !frame.origin
  }
})

initialize().catch(() => {
  status.textContent = text(
    'Could not load the DEV.to connection.',
    '无法读取 DEV.to 连接。',
    'DEV.to の接続設定を読み込めませんでした。'
  )
})
