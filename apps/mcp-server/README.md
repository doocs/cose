# COSE MCP

MCP 是桌面浏览器的可选功能，需要浏览器支持扩展闹钟、会话存储、窗口管理及本机 WebSocket。只有在 COSE 中启用配对后，桌面 MCP 客户端才可以把文章发送到这个浏览器配置文件，使用当前登录的账号填写平台编辑器或保存草稿。

## 让 AI 帮忙配置

在 COSE 弹窗展开「AI 同步（MCP）」，点「复制配置指令」，也可以先点「查看指令」。还可以复制下面这段话给能运行本地命令和配置 MCP 的桌面 AI。普通 COSE 用户可直接使用扩展的同步功能。

> 请按 COSE 官方说明帮我配置可选的 COSE MCP，使用支持 MCP 的 COSE 扩展和同一版本的本地服务。请先检查 Node.js 和已安装的 COSE，优先用用户级 MCP 配置并保留其他设置。如果已有配对，请继续使用同一个本地令牌。首次配对时再生成令牌。需要选浏览器窗口、确认授权或重启客户端时请告诉我。不要在聊天中输出令牌。配置完成后，请用 `list_platforms` 核对目标浏览器和可用平台。使用说明见 https://github.com/doocs/cose/blob/main/apps/mcp-server/README.md

配好后，可以说「用 COSE，把上面这篇文章同步到工作 Chrome 的微信公众号和知乎」。如果有多个浏览器连接，指定配对时填写的名字。

如果文章写在 Doocs MD 官方编辑器或自托管编辑器里，可以直接在编辑器里选平台同步，也可以把标题和 Markdown 交给桌面 AI，由 AI 调用 COSE 同步。

## 本地配置

1. 使用 Node.js 22 或更新版本，在仓库根目录运行 `pnpm install --frozen-lockfile` 和 `pnpm build`。在普通浏览器窗口加载支持 MCP 的 COSE 扩展。如果测试 Chrome 仓库构建，在 `chrome://extensions` 开启开发者模式，再通过「加载已解压的扩展程序」选择 `apps/extension/dist`。
2. 在目标浏览器窗口的 COSE 弹窗依次展开「AI 同步（MCP）」和「手动配对与设置」，点「生成并复制新令牌」。如果 AI 已在本机生成令牌，可直接用那一份。把同一个令牌填入 Codex 的用户级 `~/.codex/config.toml`，保存后启动新的 Codex 会话。

```toml
[mcp_servers.cose]
command = "node"
args = ["/absolute/path/to/cose/apps/mcp-server/index.mjs"]

[mcp_servers.cose.env]
COSE_MCP_TOKEN = "replace_with_your_generated_token"
# For unpacked Chrome, use the ID from chrome://extensions.
# COSE_MCP_EXTENSION_ID = "replace_with_your_unpacked_extension_id"
# For Firefox or Safari, use the full origin shown by this installation instead.
# COSE_MCP_EXTENSION_ORIGIN = "replace_with_your_extension_origin"
```

如果 Codex 找不到 `node`，把 `command` 改为 Node.js 22 可执行文件的绝对路径。服务默认仅接受 Chrome 商店版 COSE 的扩展 ID。测试未打包的 Chromium 扩展时，填写扩展详情页显示的 ID。

Firefox 和 Safari 的安装来源可能因浏览器配置文件而异。若弹窗提供 MCP 入口，复制「手动配对与设置」里的完整扩展来源，填入 `COSE_MCP_EXTENSION_ORIGIN`，例如 `moz-extension://` 或 `safari-web-extension://` 加本机 UUID。保留协议，不带末尾斜杠。不能同时填写 `COSE_MCP_EXTENSION_ID`。服务每次只接受一个指定来源，重新安装后若来源改变，请相应更新配置。浏览器未提供所需接口、未发送匹配来源或禁止本机连接时无法配对。

3. 在目标浏览器窗口点击工具栏的 COSE 图标，依次展开「AI 同步（MCP）」和「手动配对与设置」。默认实例名取自浏览器，连接多个实例时可改成不同的名字。确认令牌与客户端配置相同，再点击「启用并配对」。弹窗生成的令牌会自动填入，重新打开弹窗也可以继续配置。
4. 配对成功后可以关掉弹窗。本机保存配对设置，MCP 服务重启后扩展会自动重连。浏览器重启后，若该配置文件只有一个普通窗口，扩展会在首次重试时恢复连接；若有多个窗口，打开目标窗口里的 COSE 弹窗，点击「保存并使用此窗口」。在同一次浏览器会话里，关闭配对窗口后也需重新选窗口。

弹窗显示「等待桌面 MCP 服务」时，请启动已配置 COSE 的客户端，再等自动重连或点击「立即重连」。

本机端口为 `127.0.0.1:17831`，同一时间运行一个 COSE MCP 进程。要停用功能，在 COSE 弹窗里点「关闭 MCP 并清除配对」。

## 工具及结果

`list_platforms` 返回平台名称、ID 和在线的浏览器实例。`create_draft` 可用 `platforms: ["微信公众号", "知乎"]` 把同一篇文章提交到多个平台，也可用 `platform: "zhihu"` 同步到单个平台。平台支持名称和 ID。传入标题及 `markdown` 或 `text` 其中之一。Markdown 的链接和图片使用 HTTP 或 HTTPS 地址。

请求的初始状态为 `queued`。COSE 收到请求后就在配对窗口依次填写编辑器或保存草稿。某个平台返回失败时会继续尝试后续平台。断线或超时时，本批尚未开始的平台会标记为 `cancelled`。

用原请求 ID 调用 `get_draft_status`。批量请求在 `results` 中返回各平台的状态和说明。B 站、RedNote、雪球和 Substack 收到平台确认后返回 `saved`。其他平台可能返回 `filled` 或 `review_required`。若返回 `not_confirmed`，先检查编辑器或草稿列表，再决定是否重试。重试时只为需要重试的平台创建新请求。请求 ID 的去重在同一个 MCP 进程内有效。WordPress 和 DEV.to 的账号连接依赖 MD 编辑器。

Substack 使用 MD 发布面板中已授权的出版物和配对浏览器的 Substack 登录态。MCP 的 `create_draft` 会创建新草稿，并返回编辑链接。
