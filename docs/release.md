# COSE 发布指南

普通 PR 保持扩展版本号不变。准备发版时，维护者再单独提交版本升级 PR。日常开发请看[开发者指南](../DEVELOPER.md)和[测试指南](testing.md)。

## Firefox release build (Mozilla reviewers)

From the root of the extracted source archive, use [Node.js 22.23.5](https://nodejs.org/en/download)
and the pnpm version pinned in `package.json` (install it with
`npm install --global pnpm@10.34.10`). The release CI runs on Ubuntu Linux.

```sh
pnpm install --frozen-lockfile
pnpm run build:firefox:release
```

The unpacked Firefox submission is in `apps/extension/dist/`. Its manifest declares
`background.scripts` and the Gecko ID `cose@doocs.org`. The default build targets Chromium.

### Security checks for reviewers

- The editor bridge checks the sender, the top-level origin and same-origin ancestors in
  `apps/extension/src/content.js`, `editor-trust.js` and `background.js`. Only
  `https://md.doocs.org` is trusted by default. To test a self-hosted editor,
  open the popup on that site, choose **Authorize a self-hosted editor**, then
  **Allow this site**. **Revoke** also stops access in an already open editor.
- `prepareArticle` checks HTML from the editor, clipboard and MCP before
  dispatch. `apps/extension/src/article-html.js` uses the pinned DOMPurify
  dependency. Its own detached parsing fallback appears in the separate
  `bundles/chunks/dompurify.js` file. Firefox and Safari sanitize in the background
  document and Chromium uses an offscreen document.
- The editor receives login status, account names, avatars and profile links
  to display publishing accounts. See [PRIVACY.md](../PRIVACY.md) and the
  Firefox manifest's `data_collection_permissions` declaration.

## 哪些操作会发版

[CI 工作流](../.github/workflows/ci.yml)读取 [apps/extension/package.json](../apps/extension/package.json) 的 `version`。构建时，该值会写入三端的 `manifest.json`。

| 操作                                | GitHub Release                   | 商店与签名                               |
| ----------------------------------- | -------------------------------- | ---------------------------------------- |
| 向 `main` 提 PR，或合并后版本号不变 | 只保存 7 天的 Actions 测试产物   | 跳过全部提交                             |
| 推送至 `main`，版本号升高           | 构建通过后创建版本标签和 Release | 按配置提交 Chrome、Edge 和 Firefox       |
| 单独推送与扩展版本匹配的 `v*` 标签  | 可触发发布                       | 可触发 Firefox 签名，跳过 Chrome 和 Edge |
| 定时检查或指定 `firefox_check_tag`  | 仅向已有正式版补充签名 XPI       | 只查询 Mozilla，不提交审核               |

手动指定 `release_commit` 也会进入发布流程，详见下方的恢复步骤。普通开发无需手动打标签。

## 发布一个新版本

1. 确认待发布的修改已合入 `main` 并完成[测试](testing.md)。单独修改扩展的 `version`，例如从 `1.3.20` 升至 `1.3.21`。使用三段或四段数字，每段取值 0 至 65535。保持原值只会运行测试。改成更低的版本号或仅追加一个 `.0` 会导致版本检查失败。
2. 合并版本升级 PR，跟踪[合并提交的 CI](https://github.com/doocs/cose/actions/workflows/ci.yml)。`build-and-test` 检查三端共享资源和权限差异，并生成 `cose-extensions` 测试产物。
3. 核对[发布页](https://github.com/doocs/cose/releases)的标签是否指向该提交。检查 `publish-chromium`、两个商店提交任务和 `sign-firefox` 各自的日志。商店提交与发布页更新可以并行完成，CI 成功后仍需核对商店审核结果。

| 目标          | Release 附件                 | 发布方式                                                                                          |
| ------------- | ---------------------------- | ------------------------------------------------------------------------------------------------- |
| Chrome / Edge | `cose-<版本>-chromium.zip`   | 两个商店共用测试过的 ZIP，分别提交审核                                                            |
| Firefox       | `cose-<版本>-firefox.xpi`    | Mozilla Add-ons（AMO）以 `unlisted` 渠道签名，校验后上传。不要公开未签名的 Firefox ZIP 作为安装包 |
| Safari        | `cose-<版本>-safari-web.zip` | 仅含 Web 扩展资源。需在 macOS 上用 Xcode 转换、构建并签名宿主应用。CI 不提交 App Store            |

### 仓库配置

普通 PR 无需发布凭据。维护者在 GitHub Actions 中核对以下配置，勿将密钥写入源码或日志。

- [Chrome Web Store](../scripts/submit-chrome-web-store.mjs) 需要仓库变量 `CWS_PUBLISHER_ID`、`CWS_EXTENSION_ID`、`GCP_WORKLOAD_IDENTITY_PROVIDER` 和 `GCP_SERVICE_ACCOUNT`。任一缺失都会跳过该任务。
- [Edge Add-ons](../scripts/submit-edge-addons.mjs) 需要密钥 `EDGE_API_KEY`，以及密钥或变量 `EDGE_CLIENT_ID`、`EDGE_PRODUCT_ID`。自动发布时全部未配置会跳过上传，配置不全会报错。
- [Firefox 签名](../scripts/download-firefox-xpi.mjs) 使用密钥 `AMO_JWT_ISSUER` 和 `AMO_JWT_SECRET`。

## Firefox 签名与补包

首次提交前，CI 从发布提交导出源码包，在干净目录按上面的英文步骤重新构建并逐文件比较。只有 AMO 查询返回 404 时，`sign-firefox` 才会尝试提交扩展和源码包。审核未完成时，其他浏览器的下载仍可用。

CI 每 6 小时检查一次已上传 Chromium ZIP、缺少 XPI 且记录了 Firefox 摘要的正式版。编辑 Release 时请保留 `cose-downloads` HTML 注释，其中包含发布提交和已测 Firefox 文件的摘要。[校验脚本](../scripts/release-assets.mjs)核对版本、Gecko ID、签名文件及文件内容，忽略 ZIP 顺序、时间戳和 Mozilla 添加的 `META-INF/` 目录。这样 Actions 测试产物过期后仍可核对。

## 恢复时避免重复提交

先核对原运行日志、已有附件和各商店的待审版本。只缺 Firefox 签名包时，**不要重跑整个发布工作流**。在 [Actions → CI → Run workflow](https://github.com/doocs/cose/actions/workflows/ci.yml) 选择 `main`，按目标填写，其余输入保持默认。

| 目标             | 输入                                                                                             | 影响                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 补签名 XPI       | 仅填 `firefox_check_tag`，如 `v1.3.20`                                                           | 优先于其他输入，跳过构建和所有商店提交。审核中或查不到版本时保留原状。若选择非主分支，仅保存验证通过的 Actions 产物 |
| 查询 Chrome 状态 | 仅选 `chrome_store_action=status`                                                                | 会运行构建测试，不向商店上传或送审                                                                                  |
| 恢复中断的发布   | `release_commit` 填原发布提交的完整 40 位 SHA，须在 `main` 历史中                                | 重新构建，可创建标签、发布附件和触发 Firefox 送审。默认不提交 Chrome 或 Edge                                        |
| 补交某个商店     | 同上填写 `release_commit`，另选对应的 `chrome_store_action=submit` 或 `edge_store_action=submit` | 同时执行上述发布恢复流程。仅在确认该商店缺少提交后使用                                                              |

Edge 脚本按已公开版本判断是否跳过，遇到超时请先在 Partner Center 核对待审提交。[附件上传脚本](../scripts/publish-extension-release.sh)会核对标签指向，并对同名附件解压比较。发现提交或文件不一致时应先查明原因，避免移动标签或覆盖已发布的文件。
