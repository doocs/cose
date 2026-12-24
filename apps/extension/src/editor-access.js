import { editorAccessPrefix, officialEditor, supportedEditorOrigin } from './editor-trust.js'

const messages = {
  en: {
    summary: 'Authorize a self-hosted editor',
    help: 'All pages on this site can see your account names and avatars and sync articles. Only allow editors you trust.',
    open: 'Open a self-hosted editor over HTTPS or on localhost to allow access.',
    allow: 'Allow this site',
    revoke: 'Revoke',
    denied: 'Site access was not granted.',
    failed: 'Could not update access. Reopen COSE and try again.',
    granted: 'Access granted. If COSE is missing, save your draft and reload the editor.',
  },
  zh: {
    summary: '授权自托管编辑器',
    help: '授权后，此站点下的所有页面都能读取各平台的账号昵称和头像，并同步文章。请仅授权你信任的站点。',
    open: '请在 HTTPS 或本机 localhost 的自托管编辑器中打开 COSE 进行授权。',
    allow: '授权此站点',
    revoke: '撤销',
    denied: '未授予站点访问权限。',
    failed: '无法更新授权，请重新打开 COSE 后重试。',
    granted: '已授权。如果编辑器仍未检测到 COSE，请保存草稿后刷新页面。',
  },
  tw: {
    summary: '授權自架編輯器',
    help: '授權後，此網站的所有頁面都能讀取各平台的帳號暱稱和頭像，並同步文章。請僅授權你信任的網站。',
    open: '請在 HTTPS 或本機 localhost 的自架編輯器中開啟 COSE 進行授權。',
    allow: '授權此網站',
    revoke: '撤銷',
    denied: '未授予網站存取權限。',
    failed: '無法更新授權，請重新開啟 COSE 再試一次。',
    granted: '已授權。如果編輯器仍未偵測到 COSE，請儲存草稿後重新整理頁面。',
  },
  ja: {
    summary: 'セルフホスト版エディターの許可',
    help: 'このサイトの全ページで各サービスのアカウント名やアイコンの取得と記事の同期が可能になります。信頼できるサイトだけを許可してください。',
    open: '許可するには HTTPS または localhost のエディターで COSE を開いてください。',
    allow: 'このサイトを許可',
    revoke: '取り消す',
    denied: 'サイトへのアクセスが許可されませんでした。',
    failed: '設定を更新できませんでした。COSE を開き直してお試しください。',
    granted:
      '許可しました。COSE が表示されない場合は、下書きを保存してからエディターを再読み込みしてください。',
  },
}

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab
}

async function grantAccess(tab, origin, pattern) {
  const active = await currentTab()
  if (active?.id !== tab.id || supportedEditorOrigin(active.url) !== origin) {
    throw new Error('The active editor changed')
  }

  const id = editorAccessPrefix + origin
  const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: [id] })
  // Browser host patterns cover every port. Only the stored exact origin authorizes the bridge.
  if (!scripts.length) {
    await chrome.scripting.registerContentScripts([
      { id, matches: [pattern], js: ['bundles/content.js'], persistAcrossSessions: true },
    ])
  }
  await chrome.storage.local.set({ [id]: true })
}

async function revokeAccess(origin) {
  const id = editorAccessPrefix + origin
  // WordPress, Halo or another editor on this host may still need the browser host permission.
  await chrome.storage.local.remove(id)
  const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: [id] })
  if (scripts.length) await chrome.scripting.unregisterContentScripts({ ids: [id] })
}

export async function showEditorAccess(locale) {
  const copy =
    locale === 'zh-TW' || locale === 'zh-HK'
      ? messages.tw
      : messages[locale.split('-')[0]] || messages.en
  const allow = document.getElementById('authorize-editor')
  const list = document.getElementById('trusted-editors')
  const status = document.getElementById('editor-access-status')
  const help = document.getElementById('editor-access-help')
  document.querySelector('#editor-access summary').textContent = copy.summary
  allow.textContent = copy.allow

  async function refresh() {
    const tab = await currentTab()
    const origin = supportedEditorOrigin(tab?.url)
    const keys = chrome.storage.local.getKeys
      ? await chrome.storage.local.getKeys()
      : Object.keys(await chrome.storage.local.get(null))
    const origins = keys
      .filter(key => key.startsWith(editorAccessPrefix))
      .map(key => key.slice(editorAccessPrefix.length))
    const canGrant = origin && origin !== officialEditor && !origins.includes(origin)
    document.getElementById('editor-origin').textContent = canGrant ? origin : ''
    help.textContent = canGrant ? copy.help : origins.length ? '' : copy.open
    allow.hidden = !canGrant
    allow.disabled = false
    allow.onclick = async () => {
      allow.disabled = true
      status.textContent = ''
      try {
        const url = new URL(origin)
        const pattern = `${url.protocol}//${url.hostname}/*`
        if (!(await chrome.permissions.request({ origins: [pattern] }))) {
          status.textContent = copy.denied
          return
        }
        await grantAccess(tab, origin, pattern)
        // Already-open editors may poll for COSE only when mounting. Don't reload unsaved drafts.
        await chrome.scripting
          .executeScript({
            target: { tabId: tab.id },
            files: ['bundles/content.js'],
          })
          .catch(() => {})
        status.textContent = copy.granted
        await refresh()
      } catch {
        status.textContent = copy.failed
      } finally {
        allow.disabled = false
      }
    }
    list.replaceChildren()
    for (const site of origins) {
      const item = document.createElement('li')
      const button = document.createElement('button')
      button.className = 'btn btn-text'
      button.textContent = copy.revoke
      button.dataset.origin = site
      button.onclick = async () => {
        status.textContent = ''
        button.disabled = true
        try {
          await revokeAccess(site)
          await refresh()
        } catch {
          status.textContent = copy.failed
          button.disabled = false
        }
      }
      item.append(site, button)
      list.append(item)
    }
  }

  try {
    await refresh()
  } catch {
    status.textContent = copy.failed
  }
}
