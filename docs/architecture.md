# COSE 架构概览

COSE 有两个同步入口。MD 发布面板通过页面中的 `window.$cose` 调用扩展，MCP 客户端通过本机服务连接已配对的浏览器窗口。两条路径都在扩展后台处理文章，再交给目标平台。

```mermaid
flowchart TD
    MD["MD 发布面板"] --> Inject["inject.js · window.$cose"]
    Inject -->|window.postMessage| Content["content.js · 内容脚本"]
    Content -->|runtime 消息| BG["background.js · 扩展后台"]
    Client["MCP 客户端"] -->|stdio| Server["本机 MCP 服务"]
    Server -->|WebSocket| Bridge["mcp-background.js"]
    Bridge --> BG
    BG -->|查询账号| Detect["登录检测"]
    BG -->|校验文章| Prepare["prepareArticle"]
    Prepare -->|处理后的文章| Sync["平台适配器"]
    Sync --> Editor["填写平台编辑器"]
    Sync --> Draft["调用平台草稿接口"]
```

## 模块与入口

| 模块                                                                                                       | 职责                                                                             |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [doocs/md](https://github.com/doocs/md/tree/main/apps/web/src/components/editor/editor-header)（独立仓库） | `PostInfo.vue` 展示分组、账号及登录操作，`PostTaskDialog.vue` 发起任务并显示进度 |
| [apps/extension](../apps/extension/src/)                                                                   | 扩展弹窗、编辑器授权、页面通信、后台调度、浏览器权限及会话管理                   |
| [packages/core](../packages/core/src/)                                                                     | 平台元数据、同步处理器、草稿接口、MCP 平台名称解析与正文转换                     |
| [packages/detection](../packages/detection/src/)                                                           | 通用的 API 和 Cookie 检测，以及各平台的专用检测器                                |
| [apps/mcp-server](../apps/mcp-server/README.md)                                                            | 对客户端提供 MCP 工具，管理本机浏览器配对连接和请求状态                          |
| [packages/domutils-compat](../packages/domutils-compat/index.js)                                           | 在 `domutils` v4 的导出上补回部分依赖需要的 `isTag`                              |

## 编辑器授权与消息

1. 默认信任 `https://md.doocs.org`。自托管编辑器在扩展弹窗中获得授权后，[editor-grant.js](../apps/extension/src/editor-grant.js) 注册内容脚本，按来源（协议、主机、端口）保存授权。同一来源下的不同路径共享授权。
2. [content.js](../apps/extension/src/content.js) 检查 iframe 的整条父级链是否同源，并向后台确认访问权。通过后，它加载 [inject.js](../apps/extension/src/inject.js)，由后者在页面提供 `window.$cose`。
3. 页面通过 `window.postMessage` 发送请求，内容脚本检查来源和通信通道，再转发给 [background.js](../apps/extension/src/background.js)。后台用 [isTrustedEditor](../apps/extension/src/editor-trust.js) 核对发送者和顶层页面。撤销授权会阻止该编辑器继续查询账号或同步文章，已有平台登录仍保留。

## 发布面板与登录检测

MD 调用 `getPlatforms()` 取得初始列表，按 `PostInfo.vue` 的 `platformCategories` 分组，再用 `getAccountsProgressive()` 逐个更新账号状态。排查缺失的平台时，先对照 MD 分类、`inject.js` 的页面列表和 [core 的平台注册表](../packages/core/src/platforms/index.js) 中的 ID。

后台的 `checkPlatformLogin` 先处理需要单独连接或特殊浏览器环境的平台。其余交给 [detectUser](../packages/detection/src/detect.js)，优先调用专用检测器，再按 [LOGIN_CHECK_CONFIG](../packages/detection/src/configs.js) 查询 Cookie 或账号接口。后台通过 `editorAccount` 筛选登录状态和可展示字段，向请求所在的页面返回昵称、头像、主页等信息。数据范围见 [隐私说明](../PRIVACY.md)。

### 退出与断开连接

MD 通过 `getLogoutPlatforms()` 获取可退出的平台。用户点击 **Log out** 后，内容脚本取得对应语言的确认文案，确认后才发送 `CLEAR_PLATFORM_SESSION`。后台按 [platform-sessions.js](../apps/extension/src/platform-sessions.js) 中指定的域和 Cookie 名称清理凭证，再查一次是否仍有匹配项。少数派还需处理[站点本地存储中的登录字段](../apps/extension/src/sspai-logout-frame.js)。

共享登录凭证可能影响其他标签页或关联产品。清理后还需重新检测登录状态。使用密钥连接的平台（如 DEV.to）通过各自的连接界面断开。

## 文章如何到达目标平台

- **MD** 调用 `addTask`。页面脚本按平台去重，为部分平台尝试读取带样式的剪贴板 HTML，逐个平台发送 `SYNC_TO_PLATFORM`。
- **MCP** 通过 [本机服务](../apps/mcp-server/bridge.mjs) 将 `create_draft` 请求交给 [已配对的扩展](../apps/extension/src/mcp-background.js)。`syncMcpArticle` 检查平台支持的模式，用 [mcpArticleContent](../packages/core/src/mcp.js) 将 Markdown 或纯文本转换成文章。

两个入口都调用 `prepareArticle` 校验字段类型。若有 `body` 或 `wechatHtml`，后台通过 [document-tasks.js](../apps/extension/src/document-tasks.js) 调用 [DOMPurify 过滤逻辑](../apps/extension/src/article-html.js)。过滤失败时终止该次同步。

接下来按平台选择处理路径。例如 MD 的 WordPress 草稿请求直接调用专用接口。进入 `syncToPlatform` 的任务通常会打开站点标签页，调用 `SYNC_HANDLERS` 中的处理器（如知乎），部分平台仍使用后台中的专用分支或通用填充逻辑。

**填写成功和草稿保存成功需要分开验证。** MCP 的 `filled` 和 `review_required` 都需要回到平台检查，`saved` 表示已收到保存确认。验收步骤见[测试指南](./testing.md)。

## 三端运行差异

[构建脚本](../apps/extension/scripts/cli.ts) 按目标生成扩展清单。需要 DOM 的操作复用同一组文档任务。

| 目标                     | 后台入口                                                 | DOM 任务执行位置                               |
| ------------------------ | -------------------------------------------------------- | ---------------------------------------------- |
| Chromium（Chrome、Edge） | Service Worker                                           | [离屏文档](../apps/extension/src/offscreen.js) |
| Firefox                  | `background.scripts`                                     | 后台文档                                       |
| Safari                   | [background.html](../apps/extension/src/background.html) | 后台文档                                       |

Safari 清单还会移除 `tabGroups` 和 `clipboardRead`。平台适配器应允许普通标签页运行，也要能使用编辑器提供的 HTML。

继续阅读 [开发者指南](../DEVELOPER.md) · [本地联调](./development.md) · [新平台接入](./adding-a-platform.md) · [版本发布](./release.md)
