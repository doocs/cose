import { normalizeLocale } from './popup-locale.js'

const messages = {
  'en-US': {
    confirm:
      'Log out of {platform} in this browser? Open tabs for this platform share its login cookies.',
    confirmShared:
      'Log out of {platform} in this browser? This clears {account} login cookies and may also sign you out of other sites or products that use that account.',
  },
  'zh-CN': {
    confirm: '在当前浏览器中退出 {platform}？该平台已打开的标签页共用这份登录 Cookie。',
    confirmShared:
      '在当前浏览器中退出 {platform}？这会清除 {account} 的共享登录 Cookie，使用同一账号的其他网站或产品也可能退出登录。',
  },
  'zh-TW': {
    confirm: '要在目前的瀏覽器中登出 {platform} 嗎？該平台已開啟的分頁共用這份登入 Cookie。',
    confirmShared:
      '要在目前的瀏覽器中登出 {platform} 嗎？這會清除 {account} 的共用登入 Cookie，使用同一帳號的其他網站或產品也可能登出。',
  },
  'ja-JP': {
    confirm:
      'このブラウザーで {platform} からログアウトしますか？このサイトのタブはログイン Cookie を共有します。',
    confirmShared:
      'このブラウザーで {platform} からログアウトしますか？{account} の共有ログイン Cookie が削除され、同じアカウントを使う他のサイトや製品からもログアウトする場合があります。',
  },
  'es-ES': {
    confirm:
      '¿Cerrar sesión en {platform} en este navegador? Las pestañas abiertas de esta plataforma comparten las cookies de inicio de sesión.',
    confirmShared:
      '¿Cerrar sesión en {platform} en este navegador? Se eliminarán las cookies de inicio de sesión de {account}. Es posible que también se cierre tu sesión en otros sitios o productos que usan esa cuenta.',
  },
  'fr-FR': {
    confirm:
      'Te déconnecter de {platform} dans ce navigateur ? Les onglets ouverts pour cette plateforme partagent les mêmes cookies de connexion.',
    confirmShared:
      'Te déconnecter de {platform} dans ce navigateur ? Les cookies de connexion du compte {account} seront supprimés. Tu risques aussi d’être déconnecté des autres sites ou produits qui utilisent ce compte.',
  },
  'de-DE': {
    confirm:
      'In diesem Browser bei {platform} abmelden? Alle offenen Tabs dieser Plattform verwenden dieselben Anmelde-Cookies.',
    confirmShared:
      'In diesem Browser bei {platform} abmelden? Die Anmelde-Cookies für {account} werden gelöscht. Dadurch wirst du möglicherweise auch bei anderen Websites oder Produkten abgemeldet, die dieses Konto verwenden.',
  },
  'ru-RU': {
    confirm:
      'Выйти из {platform} в этом браузере? Все открытые вкладки этой платформы используют одни и те же файлы cookie для входа.',
    confirmShared:
      'Выйти из {platform} в этом браузере? Файлы cookie для входа в аккаунт {account} будут удалены. Сеансы на других сайтах и в продуктах, где вы используете этот аккаунт, тоже могут завершиться.',
  },
  'pt-BR': {
    confirm:
      'Sair de {platform} neste navegador? As abas abertas dessa plataforma compartilham os mesmos cookies de login.',
    confirmShared:
      'Sair de {platform} neste navegador? Os cookies de login da conta {account} serão excluídos. Sua sessão também pode ser encerrada em outros sites ou produtos que usam essa conta.',
  },
}

export function logoutMessages(locale) {
  return messages[normalizeLocale(locale)]
}

// English brand and Traditional Chinese name. Other brands already use the same spelling.
const platformNames = {
  volcengine: ['Volcengine Developer Community', '火山引擎開發者社群'],
  alipayopen: ['Alipay Open Platform', '支付寶開放平台'],
  baijiahao: ['Baijiahao', '百家號'],
  tencentcloud: ['Tencent Cloud Developer Community', '騰訊雲開發者社群'],
  sohu: ['Sohu', '搜狐號'],
  weibo: ['Weibo Articles', '微博頭條'],
  aliyun: ['Alibaba Cloud Developer Community', '阿里雲開發者社群'],
  huaweicloud: ['Huawei Cloud Blog', '華為雲開發者部落格'],
  qianfan: ['Baidu AI Cloud Qianfan', '百度雲千帆'],
  huaweidev: ['Huawei Developers', '華為開發者文章'],
  douban: ['Douban', '豆瓣'],
  segmentfault: ['SegmentFault', '思否'],
  xueqiu: ['Xueqiu', '雪球'],
  cnblogs: ['Cnblogs', '博客園'],
  elecfans: ['Elecfans', '電子發燒友'],
  oschina: ['OSChina', '開源中國'],
  douyin: ['Douyin', '抖音'],
  wechat: ['WeChat Official Accounts', '微信公眾號'],
  juejin: ['Juejin', '掘金'],
  toutiao: ['Toutiao', '今日頭條'],
  jianshu: ['Jianshu', '簡書'],
  xiaohongshu: ['Xiaohongshu (China)', '小紅書（國內）'],
  zhihu: ['Zhihu', '知乎'],
  bilibili: ['Bilibili Articles', 'B站專欄'],
  sspai: ['SSPAI', '少數派'],
}

export function logoutPlatformName(platform, locale) {
  const language = normalizeLocale(locale)
  const names = platformNames[platform.id]
  if (!names || language === 'zh-CN') return platform.name
  return names[language === 'zh-TW' ? 1 : 0]
}

const sharedAccountNames = {
  Toutiao: ['今日头条', '今日頭條'],
  Volcengine: ['火山引擎', '火山引擎'],
  Alipay: ['支付宝', '支付寶'],
  Baidu: ['百度通行证', '百度通行證'],
  'Tencent Cloud': ['腾讯云', '騰訊雲'],
  Sohu: ['搜狐通行证', '搜狐通行證'],
  Weibo: ['微博', '微博'],
  'Alibaba Cloud': ['阿里云', '阿里雲'],
  'Huawei Cloud': ['华为云', '華為雲'],
  'Baidu AI Cloud': ['百度智能云', '百度智能雲'],
}

export function logoutConfirmation(platform, locale) {
  const copy = logoutMessages(locale)
  const names = sharedAccountNames[platform.sharedLogin]
  const account =
    (copy === messages['zh-CN'] && names?.[0]) ||
    (copy === messages['zh-TW'] && names?.[1]) ||
    platform.sharedLogin
  return (account ? copy.confirmShared : copy.confirm)
    .replace('{platform}', logoutPlatformName(platform, locale))
    .replace('{account}', account ?? '')
}
