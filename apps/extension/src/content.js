function isTopLevelOrSameOriginFrame() {
  if (window.top === window) return true
  try {
    return window.top.location.origin === window.location.origin
  } catch {
    return false
  }
}

async function isDoocsEditor() {
  if (window.location.origin === 'https://md.doocs.org') return true

  const app = document.getElementById('app')
  if (!app) return false

  const hasEditorLayout = () =>
    app.querySelector('#editor') !== null && app.querySelector('#preview #output') !== null
  if (hasEditorLayout()) return true

  // A self-hosted build may still be mounting when the content script runs.
  return new Promise(resolve => {
    const observer = new MutationObserver(() => {
      if (!hasEditorLayout()) return
      clearTimeout(timeout)
      observer.disconnect()
      resolve(true)
    })
    const timeout = setTimeout(() => {
      observer.disconnect()
      resolve(false)
    }, 10000)
    observer.observe(app, { childList: true, subtree: true })
  })
}

;(async function () {
  'use strict'

  // DSH Web 等场景会把编辑器放在同源 iframe 里；跨域 iframe 不注入发布桥。
  if (!isTopLevelOrSameOriginFrame()) return

  const isTopFrame = window.top === window

  // 华为云开发者博客页面：自动获取并缓存用户信息
  if (isTopFrame && window.location.hostname.includes('huaweicloud.com')) {
    console.log('[COSE] 检测到华为云页面')

    setTimeout(async () => {
      try {
        const response = await fetch(
          'https://devdata.huaweicloud.com/rest/developer/fwdu/rest/developer/user/hdcommunityservice/v1/member/get-personal-info',
          {
            method: 'GET',
            credentials: 'include',
            headers: { Accept: 'application/json' },
          }
        )
        if (!response.ok) return

        const data = await response.json()
        if (data && data.memName) {
          const userInfo = {
            loggedIn: true,
            username: data.memAlias || data.memName || '',
            avatar: data.memPhoto || '',
            cachedAt: Date.now(),
          }

          if (typeof chrome !== 'undefined' && chrome.runtime) {
            chrome.runtime
              .sendMessage({
                type: 'CACHE_USER_INFO',
                platform: 'huaweicloud',
                userInfo,
              })
              .then(() => {
                console.log('[COSE] 华为云用户信息已缓存:', userInfo.username)
              })
              .catch(e => {
                console.log('[COSE] 缓存失败:', e.message)
              })
          }
        }
      } catch (e) {
        console.log('[COSE] 华为云用户信息缓存失败:', e.message)
      }
    }, 3000) // 华为云 SSO 登录需要几秒延迟
  }

  // 华为开发者页面：自动获取并缓存用户信息
  if (isTopFrame && window.location.hostname.includes('developer.huawei.com')) {
    console.log('[COSE] 检测到华为开发者页面')

    setTimeout(async () => {
      try {
        // 1. 从 DOM 获取社区用户名（真实昵称，非脱敏手机号）
        const userNameEl = document.querySelector('.user_name')
        const domUsername = userNameEl ? userNameEl.textContent.trim() : ''

        // 2. 从 API 获取头像
        const cookies = document.cookie.split(';').map(c => c.trim())
        const udCookie = cookies.find(c => c.startsWith('developer_userdata='))
        if (!udCookie && !domUsername) return

        let avatar = ''
        if (udCookie) {
          const udValue = decodeURIComponent(udCookie.split('=').slice(1).join('='))
          let csrfToken = ''
          try {
            const udJson = JSON.parse(udValue)
            csrfToken = udJson.csrf || udJson.csrftoken || ''
          } catch (e) {
            /* ignore */
          }

          if (csrfToken) {
            const now = new Date()
            const hdDate = now
              .toISOString()
              .replace(/[-:]/g, '')
              .replace(/\.\d{3}/, '')

            try {
              const response = await fetch(
                'https://svc-drcn.developer.huawei.com/codeserver/Common/v1/delegate',
                {
                  method: 'POST',
                  credentials: 'include',
                  headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'x-hd-csrf': csrfToken,
                    'x-hd-date': hdDate,
                  },
                  body: JSON.stringify({
                    svc: 'GOpen.User.getInfo',
                    reqType: 0,
                    reqJson: JSON.stringify({ queryRangeFlag: '00000000000001' }),
                  }),
                }
              )
              if (response.ok) {
                const data = await response.json()
                if (data && data.returnCode === '0' && data.resJson) {
                  const userRes = JSON.parse(data.resJson)
                  avatar = userRes.headPictureURL || ''
                }
              }
            } catch (e) {
              /* avatar fetch failed, continue */
            }
          }
        }

        if (domUsername || avatar) {
          const userInfo = {
            loggedIn: true,
            username: domUsername,
            avatar,
            cachedAt: Date.now(),
          }

          if (typeof chrome !== 'undefined' && chrome.runtime) {
            chrome.runtime
              .sendMessage({
                type: 'CACHE_USER_INFO',
                platform: 'huaweidev',
                userInfo,
              })
              .then(() => {
                console.log('[COSE] 华为开发者用户信息已缓存:', userInfo.username)
              })
              .catch(e => {
                console.log('[COSE] 缓存失败:', e.message)
              })
          }
        }
      } catch (e) {
        console.log('[COSE] 华为开发者用户信息缓存失败:', e.message)
      }
    }, 3000)
  }

  // 小红书页面：自动获取并缓存用户信息
  if (isTopFrame && window.location.hostname.includes('xiaohongshu.com')) {
    console.log('[COSE] 检测到小红书页面')

    // 通过 background script 处理缓存
    setTimeout(async () => {
      try {
        console.log('[COSE] 开始获取小红书用户信息')
        const response = await fetch('https://creator.xiaohongshu.com/api/galaxy/user/info', {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: 'application/json' },
        })
        console.log('[COSE] API 响应:', response.status)
        if (!response.ok) return

        const data = await response.json()
        console.log('[COSE] API 数据:', data?.success, data?.code)
        if (data?.success === true && data?.code === 0 && data?.data?.userId) {
          const userInfo = {
            loggedIn: true,
            username: data.data.userName || data.data.redId || '',
            avatar: data.data.userAvatar || '',
            userId: data.data.userId,
            cachedAt: Date.now(),
          }

          // 发送给 background script 保存
          if (typeof chrome !== 'undefined' && chrome.runtime) {
            chrome.runtime
              .sendMessage({
                type: 'CACHE_USER_INFO',
                platform: 'xiaohongshu',
                userInfo,
              })
              .then(() => {
                console.log('[COSE] 小红书用户信息已缓存:', userInfo.username)
              })
              .catch(e => {
                console.log('[COSE] 缓存失败:', e.message)
              })
          } else {
            console.log('[COSE] Chrome runtime 不可用')
          }
        }
      } catch (e) {
        console.log('[COSE] 缓存失败:', e.message)
      }
    }, 2000)
  }

  // 支付宝开放平台页面：自动获取并缓存用户信息
  if (isTopFrame && window.location.hostname.includes('alipay.com')) {
    const cacheAlipayUserInfo = async () => {
      try {
        const response = await fetch('https://developerportal.alipay.com/octopus/service.do', {
          method: 'POST',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
          },
          body: 'data=%5B%7B%7D%5D&serviceName=alipay.open.developerops.forum.user.query',
        })
        if (!response.ok) return

        const data = await response.json()
        if (data?.stat === 'ok' && data?.data?.isLoginUser === 1) {
          const userInfo = {
            loggedIn: true,
            username: data.data.nickname || '',
            avatar: data.data.avatar || '',
            cachedAt: Date.now(),
          }
          // 通过 background script 保存
          if (typeof chrome !== 'undefined' && chrome.runtime) {
            chrome.runtime.sendMessage({
              type: 'CACHE_USER_INFO',
              platform: 'alipayopen',
              userInfo,
            })
          }
          console.log('[COSE] 支付宝用户信息已缓存:', userInfo.username)
        }
      } catch (e) {
        console.log('[COSE] 支付宝用户信息缓存失败:', e.message)
      }
    }

    // 页面加载完成后获取用户信息
    if (document.readyState === 'complete') {
      cacheAlipayUserInfo()
    } else {
      window.addEventListener('load', cacheAlipayUserInfo)
    }
  }

  // Keep platform login detection above independent of the editor bridge.
  if (!(await isDoocsEditor())) return

  // 注入脚本到页面主世界
  const script = document.createElement('script')
  script.src = chrome.runtime.getURL('bundles/inject.js')
  script.onload = function () {
    this.remove()
  }
  ;(document.head || document.documentElement).appendChild(script)

  // 监听来自页面的消息
  window.addEventListener('message', async event => {
    if (event.source !== window) return
    if (!event.data || event.data.source !== 'cose-page') return

    const { type, requestId, payload } = event.data

    try {
      let result
      switch (type) {
        case 'GET_PLATFORMS':
          result = await chrome.runtime.sendMessage({ type: 'GET_PLATFORMS' })
          break
        case 'CHECK_PLATFORM_STATUS':
          result = await chrome.runtime.sendMessage({
            type: 'CHECK_PLATFORM_STATUS',
            platforms: payload?.platforms,
          })
          break
        case 'CHECK_PLATFORM_STATUS_PROGRESSIVE':
          result = await chrome.runtime.sendMessage({
            type: 'CHECK_PLATFORM_STATUS_PROGRESSIVE',
            platforms: payload?.platforms,
          })
          break
        case 'START_SYNC_BATCH':
          result = await chrome.runtime.sendMessage({ type: 'START_SYNC_BATCH' })
          break
        case 'GET_DEBUG_LOGS':
          result = await chrome.runtime.sendMessage({ type: 'GET_DEBUG_LOGS' })
          break
        case 'GET_LOGOUT_PLATFORMS':
          result = await chrome.runtime.sendMessage({ type: 'GET_LOGOUT_PLATFORMS' })
          break
        case 'CLEAR_PLATFORM_SESSION': {
          const platform = await chrome.runtime.sendMessage({
            type: 'GET_PLATFORM_LOGOUT_CONFIRM',
            platformId: payload?.platformId,
            locale: payload?.locale,
          })
          if (typeof platform?.message !== 'string') {
            result = { status: 'failed' }
            break
          }
          if (!window.confirm(platform.message)) {
            result = { status: 'cancelled' }
            break
          }
          result = await chrome.runtime.sendMessage({
            type: 'CLEAR_PLATFORM_SESSION',
            platformId: payload.platformId,
          })
          break
        }
        case 'SYNC_TO_PLATFORM':
          result = await chrome.runtime.sendMessage({
            type: 'SYNC_TO_PLATFORM',
            platformId: payload?.platformId,
            content: payload?.content,
          })
          break
        default:
          result = { error: 'Unknown type' }
      }

      // 发送响应回页面
      window.postMessage(
        {
          source: 'cose-extension',
          requestId,
          result,
        },
        '*'
      )
    } catch (error) {
      window.postMessage(
        {
          source: 'cose-extension',
          requestId,
          error: error.message,
        },
        '*'
      )
    }
  })

  // 监听来自 background 的消息并转发到页面（用于渐进式状态更新）
  chrome.runtime.onMessage.addListener(message => {
    if (message.type === 'PLATFORM_STATUS_UPDATE' || message.type === 'PLATFORM_STATUS_COMPLETE') {
      window.postMessage(
        {
          source: 'cose-extension',
          type: message.type,
          ...message,
        },
        '*'
      )
    }
  })
})()
