import { requestEditorAccess, savedEditors } from './editor-grant.js'
import { editorAccessPrefix, officialEditor, supportedEditorOrigin } from './editor-trust.js'

export const editorMessages = {
  'en-US': {
    title: 'COSE · Multi-platform article sync',
    intro: 'Before using a {editor} for the first time, allow access for this site.',
    editor: 'self-hosted editor',
    noEditor: 'No self-hosted editor?',
    openOfficial: 'Use the official editor',
    allowHost: 'Allow access',
    hostDenied: 'Access not granted',
    hostFailed: 'Could not request access',
    summary: 'Authorize a self-hosted editor',
    help: 'All pages on this site can see your account names and avatars and sync articles. Only allow editors you trust.',
    open: 'Open a self-hosted editor over HTTPS or on localhost to allow access.',
    allow: 'Allow this site',
    revoke: 'Revoke',
    denied: 'Site access was not granted.',
    failed: 'Could not update access. Reopen COSE and try again.',
    granted: 'Access granted. If COSE is missing, save your draft and reload the editor.',
  },
  'zh-CN': {
    title: 'COSE · 多平台文章同步',
    intro: '首次使用{editor}时，请先授权当前站点。',
    editor: '自托管编辑器',
    noEditor: '没有自托管编辑器？',
    openOfficial: '使用官方编辑器',
    allowHost: '允许访问',
    hostDenied: '未授权',
    hostFailed: '授权失败',
    summary: '授权自托管编辑器',
    help: '授权后，此站点下的所有页面都能读取各平台的账号昵称和头像，并同步文章。请仅授权你信任的站点。',
    open: '请在 HTTPS 或本机 localhost 的自托管编辑器中打开 COSE 进行授权。',
    allow: '授权此站点',
    revoke: '撤销',
    denied: '未授予站点访问权限。',
    failed: '无法更新授权，请重新打开 COSE 后重试。',
    granted: '已授权。如果编辑器仍未检测到 COSE，请保存草稿后刷新页面。',
  },
  'zh-TW': {
    title: 'COSE · 多平台文章同步',
    intro: '首次使用{editor}時，請先授權目前的網站。',
    editor: '自架編輯器',
    noEditor: '沒有自架編輯器？',
    openOfficial: '使用官方編輯器',
    allowHost: '允許存取',
    hostDenied: '未授權',
    hostFailed: '授權失敗',
    summary: '授權自架編輯器',
    help: '授權後，此網站的所有頁面都能讀取各平台的帳號暱稱和頭像，並同步文章。請僅授權你信任的網站。',
    open: '請在 HTTPS 或本機 localhost 的自架編輯器中開啟 COSE 進行授權。',
    allow: '授權此網站',
    revoke: '撤銷',
    denied: '未授予網站存取權限。',
    failed: '無法更新授權，請重新開啟 COSE 再試一次。',
    granted: '已授權。如果編輯器仍未偵測到 COSE，請儲存草稿後重新整理頁面。',
  },
  'ja-JP': {
    title: 'COSE · 複数のプラットフォームに記事を同期',
    intro: '{editor}を初めて使うときは、このサイトを許可してください。',
    editor: 'セルフホスト版エディター',
    noEditor: 'セルフホスト版をお持ちでない場合',
    openOfficial: '公式エディターを使う',
    allowHost: 'アクセスを許可',
    hostDenied: 'アクセスが許可されませんでした',
    hostFailed: 'アクセスの許可をリクエストできませんでした',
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
  'es-ES': {
    title: 'COSE · Sincroniza artículos en varias plataformas',
    intro: 'Antes de usar un {editor} por primera vez, permite el acceso a este sitio.',
    editor: 'editor autoalojado',
    noEditor: '¿No tienes un editor autoalojado?',
    openOfficial: 'Usar el editor oficial',
    allowHost: 'Permitir el acceso',
    hostDenied: 'Acceso no concedido',
    hostFailed: 'No se pudo solicitar acceso',
    summary: 'Autorización del editor autoalojado',
    help: 'Todas las páginas de este sitio podrán ver los nombres y avatares de tus cuentas y sincronizar artículos. Autoriza solo sitios de confianza.',
    open: 'Para autorizar el sitio, abre COSE en un editor autoalojado que use HTTPS o localhost.',
    allow: 'Permitir el acceso a este sitio',
    revoke: 'Revocar',
    denied: 'No se ha concedido acceso a este sitio.',
    failed: 'No se pudo actualizar el permiso. Vuelve a abrir COSE e inténtalo de nuevo.',
    granted:
      'Acceso concedido. Si COSE no aparece, guarda el borrador y vuelve a cargar el editor.',
  },
  'fr-FR': {
    title: 'COSE · Synchronisation d’articles sur plusieurs plateformes',
    intro: 'Avant d’utiliser un {editor} pour la première fois, autorise l’accès à ce site.',
    editor: 'éditeur auto-hébergé',
    noEditor: 'Tu n’as pas d’éditeur auto-hébergé ?',
    openOfficial: 'Utiliser l’éditeur officiel',
    allowHost: 'Autoriser l’accès',
    hostDenied: 'Accès non accordé',
    hostFailed: 'Impossible de demander l’accès',
    summary: 'Autorisation de l’éditeur auto-hébergé',
    help: 'Toutes les pages de ce site pourront voir les noms et les avatars de tes comptes et synchroniser des articles. N’autorise que les sites de confiance.',
    open: 'Pour autoriser le site, ouvre COSE dans un éditeur auto-hébergé accessible en HTTPS ou sur localhost.',
    allow: 'Autoriser l’accès à ce site',
    revoke: 'Révoquer',
    denied: 'L’accès à ce site n’a pas été accordé.',
    failed: 'Impossible de modifier l’autorisation. Rouvre COSE et réessaie.',
    granted:
      'Accès accordé. Si COSE n’apparaît pas, enregistre ton brouillon et recharge l’éditeur.',
  },
  'de-DE': {
    title: 'COSE · Artikel auf mehreren Plattformen synchronisieren',
    intro:
      'Wenn du einen {editor} zum ersten Mal nutzt, erlaube zuerst den Zugriff für diese Website.',
    editor: 'selbst gehosteten Editor',
    noEditor: 'Kein selbst gehosteter Editor?',
    openOfficial: 'Offiziellen Editor öffnen',
    allowHost: 'Zugriff erlauben',
    hostDenied: 'Zugriff nicht gewährt',
    hostFailed: 'Zugriff konnte nicht angefordert werden',
    summary: 'Freigabe für selbst gehostete Editoren',
    help: 'Alle Seiten dieser Website können deine Kontonamen und Profilbilder sehen und Artikel synchronisieren. Erteile die Freigabe nur für vertrauenswürdige Websites.',
    open: 'Öffne COSE in einem selbst gehosteten Editor über HTTPS oder localhost, um den Zugriff zu erlauben.',
    allow: 'Zugriff für diese Website erlauben',
    revoke: 'Widerrufen',
    denied: 'Der Zugriff für diese Website wurde nicht gewährt.',
    failed:
      'Die Freigabe konnte nicht aktualisiert werden. Öffne COSE erneut und versuche es noch einmal.',
    granted:
      'Zugriff erlaubt. Wenn COSE nicht erscheint, speichere deinen Entwurf und lade den Editor neu.',
  },
  'ru-RU': {
    title: 'COSE · Синхронизация статей на разных платформах',
    intro: 'Перед первым использованием {editor} разреши доступ этому сайту.',
    editor: 'редактора на своём сервере',
    noEditor: 'Нет редактора на своём сервере?',
    openOfficial: 'Открыть официальный редактор',
    allowHost: 'Разрешить доступ',
    hostDenied: 'Доступ не предоставлен',
    hostFailed: 'Не удалось запросить доступ',
    summary: 'Доступ для редактора на своём сервере',
    help: 'Все страницы этого сайта смогут видеть имена и аватары твоих аккаунтов и синхронизировать статьи. Разрешай доступ только сайтам, которым доверяешь.',
    open: 'Чтобы разрешить доступ, открой COSE в редакторе на своём сервере через HTTPS или на localhost.',
    allow: 'Разрешить доступ этому сайту',
    revoke: 'Отозвать',
    denied: 'Этому сайту не предоставлен доступ.',
    failed: 'Не удалось изменить разрешение. Снова открой COSE и повтори попытку.',
    granted: 'Доступ разрешён. Если COSE не появился, сохрани черновик и перезагрузи редактор.',
  },
  'pt-BR': {
    title: 'COSE · Sincronize artigos em várias plataformas',
    intro: 'Antes de usar um {editor} pela primeira vez, permita o acesso a este site.',
    editor: 'editor auto-hospedado',
    noEditor: 'Não tem um editor auto-hospedado?',
    openOfficial: 'Usar o editor oficial',
    allowHost: 'Permitir acesso',
    hostDenied: 'Acesso não concedido',
    hostFailed: 'Não foi possível solicitar acesso',
    summary: 'Autorização do editor auto-hospedado',
    help: 'Todas as páginas deste site poderão ver os nomes e avatares das suas contas e sincronizar artigos. Autorize apenas sites em que você confia.',
    open: 'Para autorizar o site, abra o COSE em um editor auto-hospedado via HTTPS ou em localhost.',
    allow: 'Permitir acesso a este site',
    revoke: 'Revogar',
    denied: 'O acesso a este site não foi concedido.',
    failed: 'Não foi possível atualizar a permissão. Abra o COSE novamente e tente de novo.',
    granted: 'Acesso concedido. Se o COSE não aparecer, salve o rascunho e recarregue o editor.',
  },
}

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab
}

async function revokeAccess(origin) {
  const id = editorAccessPrefix + origin
  // WordPress, Halo or another editor on this host may still need the browser host permission.
  await chrome.storage.local.remove(id)
  const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: [id] })
  if (scripts.length) await chrome.scripting.unregisterContentScripts({ ids: [id] })
}

export async function showEditorAccess(locale) {
  const copy = editorMessages[locale] ?? editorMessages['en-US']
  const allow = document.getElementById('authorize-editor')
  const list = document.getElementById('trusted-editors')
  const status = document.getElementById('editor-access-status')
  const help = document.getElementById('editor-access-help')
  document.querySelector('#editor-access summary').textContent = copy.summary
  allow.textContent = copy.allow

  async function refresh() {
    const tab = await currentTab()
    const origin = supportedEditorOrigin(tab?.url)
    const origins = await savedEditors()
    const canGrant = origin && origin !== officialEditor && !origins.includes(origin)
    document.getElementById('editor-origin').textContent = canGrant ? origin : ''
    help.textContent = canGrant ? copy.help : origins.length ? '' : copy.open
    allow.hidden = !canGrant
    allow.disabled = false
    allow.onclick = async () => {
      allow.disabled = true
      status.textContent = ''
      try {
        // Chromium closes the popup when it shows the host permission prompt.
        // A worker survives dismissal. Other browsers require the gesture in the popup.
        const result = chrome.runtime.getManifest().background?.service_worker
          ? await chrome.runtime.sendMessage({ type: 'GRANT_EDITOR_ACCESS', tabId: tab.id, origin })
          : await requestEditorAccess(tab.id, origin)
        if (result?.granted !== true) {
          status.textContent = result?.granted === false ? copy.denied : copy.failed
          return
        }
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
