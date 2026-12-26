# 接入新的发布平台

用户在 [MD](https://github.com/doocs/md) 勾选平台，COSE 检测登录状态并把文章同步到目标站。下面以 **B 站专栏** 为例，从注册平台一直走到重新打开草稿。修复已有平台时，只需检查涉及的环节。

> [!IMPORTANT]
> **COSE 提供平台列表，MD 决定哪些平台显示在哪一组。** 新增平台通常需要两个 PR。如果已在 `window.$cose.getPlatforms()` 看到平台，但发布面板没有这一行，先检查 MD 的 `platformCategories`。

## 1. 确定平台标识与能力

先用测试账号在目标站手动走一遍登录、打开编辑器、保存和重新打开草稿的流程。记录登录入口、编辑器地址、可以确认账号的信号，以及能否可靠确认本次保存成功。区分「填充编辑器」「保存草稿」和「正式发布」，COSE 的适配不要点击正式发布。

选一个稳定且唯一的小写标识。以下各处用的都是 `bilibili`，它标识平台，与用户昵称或站内账号 ID 无关。

| 对照项                                    | B 站专栏示例                                      |
| ----------------------------------------- | ------------------------------------------------- |
| COSE 的 `id`、`type` 和注入给 MD 的 `uid` | `bilibili`                                        |
| MD 分类与展示标题                         | `media` 分组，标题来自 COSE 的 `title`（B站专栏） |
| MD 未登录时打开的地址                     | `https://passport.bilibili.com/login`             |
| COSE 的 `publishUrl` 与注入列表中的 `url` | `https://member.bilibili.com/york/read-editor`    |
| 保存依据                                  | 等待本次图片上传和保存完成，排除旧的自动保存提示  |

## 2. 在 COSE 注册平台并完成同步

### 注册与授权

1. 在 [packages/core/src/platforms/](../packages/core/src/platforms) 新建平台模块，参考 [bilibili.js](../packages/core/src/platforms/bilibili.js) 导出元数据和同步函数。区分平台主页 `url` 和编辑器 `publishUrl`。
2. 在 [platforms/index.js](../packages/core/src/platforms/index.js) 导入模块，把平台加入 `PLATFORMS`。有独立编辑器处理函数时，在 `SYNC_HANDLERS` 中用同一 ID 注册。只加域名映射不会注册同步函数。
3. 在 [inject.js](../apps/extension/src/inject.js) 的另一份 `PLATFORMS` 中补齐 `id`、`type`、`name`、`title`、`icon` 及适用的 `url`。`getPlatforms()` 从这里生成 `uid`，`addTask()` 用 `uid` 或 `type` 选择同步目标。后台的 `requestedPlatforms` 按 ID 从 core 取回平台，渐进检测结果中的 `type`、`title` 和 `icon` 来自 core。两边的 `type` 不一致时，MD 可能显示入口却无法匹配检测结果。
4. 在 [manifest.json](../apps/extension/manifest.json) 核对实际访问的编辑器、账号接口和必要的资源域名。优先沿用已有权限，只增加必要的 `host_permissions`。一般的按需填充无需扩大常驻 `content_scripts.matches`，更不要把发布平台加入受信任的 MD 编辑器来源。

### 登录与退出

- **通用检测**。接口可用已有字段映射描述时，在 [configs.js](../packages/detection/src/configs.js) 注册 `LOGIN_CHECK_CONFIG`。参考 `ZhihuLoginConfig`，用 `checkLogin` 判断状态，用 `getUserInfo` 取出 `username`（传给 MD 时映射为 `displayName`）或 `avatar`。不要凭一个访客也会拥有的 Cookie 就判断已登录。
- **专用检测**。需要解析平台特有的登录信号时，参考 [detectBilibiliUser](../packages/detection/src/platforms/bilibili.js)，在 [detect.js](../packages/detection/src/detect.js) 的 `PLATFORM_DETECTORS` 注册。专用检测优先于通用配置。B 站检查账号接口返回的 `isLogin`，已登录时返回 `{ loggedIn: true, username, avatar }`。正常刷新面板时避免为检测另开网页。
- **按需支持 Log out**。先确认登录凭证的作用域、共享账号影响和刷新后的续期行为，再按 [platform-sessions.js](../apps/extension/src/platform-sessions.js) 注册明确的凭证范围，核对 [logout-messages.js](../apps/extension/src/logout-messages.js) 的平台名称和提示。用测试账号验证取消确认不会清理，确认退出后无关数据仍保留。无法确认范围时先不开放该能力。
- **凭证连接**。API Key、站点密码或出版物绑定等流程需要独立设计连接和断开方式。可参考 [DEV.to](../packages/core/src/platforms/devto.js) 与 [后台处理](../apps/extension/src/background.js)。密钥留在扩展内，按编辑器来源隔离，不放进 MD 的账号数据或日志。

### 写入文章并报告结果

[background.js](../apps/extension/src/background.js) 先调用 `prepareArticle`，再由 `syncToPlatform` 分发常规编辑器任务。以 B 站为例，按以下顺序处理。

1. 后台用 `publishUrl` 打开编辑器，调用 `syncBilibiliContent(tab, content, helpers)`。用 `helpers.waitForTab` 等待导航，再检查编辑器是否就绪。传给 `chrome.scripting.executeScript` 的函数应能独立执行，所需数据通过 `args` 传入。
2. 沿用已过滤的正文和目标编辑器支持的输入方式。B 站使用 HTML 粘贴事件。不要直接插入未过滤的 HTML，也不要覆盖编辑器里已有的草稿。
3. 核对正文确实写入、图片上传完成，再保存草稿。失败时返回可解释的失败结果，例如 `{ success: false, message: '编辑器尚未就绪' }`。只能确认填充时，不要宣称已经保存。
4. 检查 [MCP 的平台解析](../packages/core/src/mcp.js)。它从核心平台列表生成，常用别名可按需加入 `aliases`。有 `publishUrl` 时默认是 `editor` 模式，没有该地址且未指定模式时默认为 `requires_editor_connection`，MCP 会拒绝创建草稿。只有能确认草稿时才声明 `confirmed_draft`。

**纯 API 平台**需分别处理两个入口。参考 [Substack](../packages/core/src/platforms/substack.js)，MD 的请求在后台 `SYNC_TO_PLATFORM` 分支中分发。若也要支持 MCP，再核对 `mcpMode` 和 `MCP_DRAFT_HANDLERS`。不要假定 MD 的连接凭证可供 MCP 使用。

## 3. 在 doocs/md 显示平台

在 **[doocs/md](https://github.com/doocs/md)** 仓库中，普通网页登录平台主要改 [`apps/web/src/components/editor/editor-header/PostInfo.vue`](https://github.com/doocs/md/blob/main/apps/web/src/components/editor/editor-header/PostInfo.vue) 的两处。以当前 B 站配置为例，以下是需要成对出现的字段，省略了其他平台。

```ts
const platformCategories = [{ id: 'media', platforms: ['bilibili'] }]

// getPlatformUrl(type)
const urls: Record<string, string> = {
  bilibili: 'https://passport.bilibili.com/login',
}
```

接入时将新平台追加到现有分组和地址表，保留其他平台。

| 场景                 | 改动或核对位置                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 显示平台             | 在 `platformCategories` 的 `media`、`blog` 或 `cloud` 中选择一组，将 ID 加入 `platforms`。`accountsByCategory` 按 `account.type` 匹配，过滤掉扩展没有返回的项。                                                                                                                                                                                                                 |
| 点击 Sign in         | 在 `getPlatformUrl(type)` 的 `urls` 中配置官网登录地址。遗漏时会回退到 `#`。需要自定义连接表单时参考 DEV.to 等分支。                                                                                                                                                                                                                                                            |
| 登录后仍显示 Sign in | 检查 `getInitialPlatforms`、`startLoginDetection` 与 [account-label.ts](https://github.com/doocs/md/blob/main/apps/web/src/lib/post/account-label.ts)。普通平台除 `loggedIn` 外还需有头像或区别于平台标题的账号名。                                                                                                                                                             |
| 显示 Log out         | `loadLogoutPlatforms` 从扩展读取支持列表。普通平台复用 `logoutPlatform` 和确认框，无需在 MD 再维护一份 Cookie 名单。                                                                                                                                                                                                                                                            |
| 新增交互或接口       | 对照 [CoseApi](https://github.com/doocs/md/blob/main/apps/web/src/types/cose.ts)、[PostAccount](https://github.com/doocs/md/blob/main/packages/shared/src/types/common.ts) 和 [PostTaskDialog.vue](https://github.com/doocs/md/blob/main/apps/web/src/components/editor/editor-header/PostTaskDialog.vue)。只有改变数据契约时才需扩展这些定义或任务逻辑，新接口应兼容旧版扩展。 |
| 新增界面文案         | 按照 [MD 贡献指南](https://github.com/doocs/md/blob/main/CONTRIBUTING.md) 同步更新 [i18n/messages](https://github.com/doocs/md/tree/main/apps/web/src/i18n/messages) 各语言的 `dialog.ts` 中的 `postInfo`。单纯显示已有的 `account.title` 无需另建翻译键。                                                                                                                      |

MD 当前维护 `zh-CN`、`zh-TW`、`en-US`、`ja-JP`、`es-ES`、`fr-FR`、`de-DE`、`ru-RU`、`pt-BR`。如果调整 COSE 弹窗或退出提示，也要在扩展侧核对 [语言选择](../apps/extension/src/popup-locale.js) 和各语言的显示结果。

## 4. 联调与提交

按[本地开发指南](development.md)在两个仓库各开一个终端。COSE 执行 `pnpm build`，重新加载扩展。MD 执行 `pnpm web dev`，在实际使用的本地地址授权并刷新。打开编辑器控制台，只检查所需的平台元数据。

```js
window.$cose?.getPlatforms()?.filter(p => p.type === 'bilibili')
```

预期返回一项。若为 `undefined`，先查扩展加载和站点授权。若为空数组，检查 COSE 的注入列表与实际加载的构建目录。若有结果但面板缺项，检查当前打开的 MD 是否包含新分类项。

- [ ] COSE 添加回归测试，参考 [B 站测试](../tests/bilibili.test.mjs) 覆盖入口一致、正文来源、旧草稿保护、保存失败和图片上传。运行 `pnpm test`、`pnpm format:check`，更新 [README 的平台列表](../README.md#已支持的平台)。
- [ ] MD 核对分类、未登录入口、登录后账号和任务结果。若改了账号判断或授权逻辑，补充 [lib/post](https://github.com/doocs/md/tree/main/apps/web/src/lib/post) 中的相应测试。在 MD 根目录运行 `pnpm --filter @md/web test` 和 `pnpm run type-check`。
- [ ] 对照[测试指南](testing.md)用测试文章核对标题、正文、链接与图片。标明仅填充、手动保存或自动保存。支持保存时从官网草稿箱重新打开复核，记录未测项。
- [ ] 两个 PR 相互链接，写明同一个平台 ID、测试的提交及兼容性。确认旧扩展配新 MD 不出现不可用的平台，旧 MD 配新扩展仍可使用已有平台。普通贡献保持扩展版本号不变。
