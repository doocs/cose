# 本地开发与 MD 联调

只改 COSE 时，可以直接用 [MD 官方编辑器](https://md.doocs.org) 验证。改动发布面板、平台分类或登录入口时，再从本地启动 [doocs/md](https://github.com/doocs/md)。

## 1. 构建扩展

准备 Node.js 22（推荐与 Firefox 构建说明一致的 22.23.5）和 [仓库指定的 pnpm](../package.json)。在 COSE 仓库根目录运行以下命令。

```bash
# 如果尚未安装对应的 pnpm
npm install --global pnpm@10.34.10

pnpm install --frozen-lockfile
pnpm build
```

默认生成 Chromium 扩展。确认 `apps/extension/dist/manifest.json` 和 `apps/extension/dist/popup.html` 存在。本地构建无需配置 `.env` 或浏览器商店密钥。需要 API Key 的平台在连接账号时单独配置。

## 2. 加载并验证

1. 使用 Google Chrome for Testing 的测试配置，打开 `chrome://extensions`。同一配置中如果已有商店版或其他副本，先停用，避免两个版本同时响应。
2. 开启「开发者模式」，点击「加载已解压的扩展程序」，选择 **`apps/extension/dist`**。核对扩展卡片上的版本与 [apps/extension/package.json](../apps/extension/package.json) 一致。
3. 打开或刷新 MD 官方编辑器，点击「发布」，确认平台列表可见。未登录的账号也应有登录或连接入口。
4. 改动扩展源码后，重新运行 `pnpm build`，在扩展管理页点击 COSE 卡片上的「重新加载」，再刷新 MD 页面。只刷新编辑器不会重新构建扩展。

> [!TIP]
> `pnpm dev` 和 `pnpm dev:chrome` 在脚本中指定了 macOS 的 Chrome 路径。`pnpm dev:watch` 监听的是构建目录，依赖本机调试端口。手动加载时可直接使用上面的流程。

## 3. 联调本地 MD

在另一个终端进入 **MD 仓库根目录**，按 [MD 贡献指南](https://github.com/doocs/md/blob/main/CONTRIBUTING.md) 准备其所需的 Node.js 和 pnpm 版本。

```bash
pnpm install
pnpm web dev
```

1. 打开终端实际输出的本地地址。COSE 默认信任 `https://md.doocs.org`，自托管编辑器支持 HTTPS 和本机的 `http://localhost`、`http://127.0.0.1`。
2. 在编辑器标签页点击 COSE 图标，展开「授权自托管编辑器」，核对地址，点击「授权此站点」并同意浏览器权限请求。保存当前文稿后刷新页面。
3. 在编辑器页面的开发者工具控制台运行以下命令。它只读取平台标识，不请求账号资料。

   ```js
   window.$cose?.getPlatforms().map(platform => platform.uid)
   ```

   出现平台列表说明页面已加载 COSE。再打开发布面板核对分组和登录状态，验证页面与后台的通信。新平台请对照[接入指南](./adding-a-platform.md)检查两个仓库的注册位置。

授权覆盖同一协议、主机和端口下的所有页面。这些页面可读取账号昵称和头像，并请求同步文章。请仅授权可信站点，联调结束后可在同一弹窗中「撤销」。切换端口或将 `localhost` 换成 `127.0.0.1` 都需要单独授权。嵌入编辑器时，所有父级页面必须与编辑器同源。

## 4. 切换构建目标

| 目标            | 在 COSE 根目录执行                                   | 检查点                                            |
| --------------- | ---------------------------------------------------- | ------------------------------------------------- |
| Chromium        | `pnpm build`                                         | 后台使用 Service Worker，DOM 任务使用离屏文档     |
| Firefox         | `pnpm build:firefox`                                 | 自动执行 `web-ext lint`，使用后台脚本，产物未签名 |
| Safari Web 资源 | `pnpm -C apps/extension run build:safari --web-only` | 后台入口为 `background.html`，无需 Xcode          |
| Safari 宿主工程 | `pnpm build:safari`                                  | 需要 macOS、Xcode 和命令行工具，需另行构建和签名  |

所有目标共用 `apps/extension/dist/`，每次构建都会清空该目录。切回 Chromium 调试前先执行 `pnpm build`，再重新加载扩展。Safari 转换会重建 `apps/extension/safari-extension/` 并复制 Web 资源，重新转换前备份你在 Xcode 工程中的手动修改。正式构建见[发布指南](./release.md)。

## 常见问题

| 现象                                   | 排查方法                                                                                                                          |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 页面中的 `window.$cose` 为 `undefined` | 检查加载的目录、站点授权及嵌入页面的来源。重新加载扩展后刷新编辑器。                                                              |
| 接口返回了平台，发布面板却没有         | 确认浏览器打开的是修改后的 MD 实例，核对 `PostInfo.vue` 的分类列表和平台标识。                                                    |
| 官网已登录，面板仍提示登录             | 确认两者使用同一浏览器配置。在 `chrome://extensions` 点击 COSE 的 Service Worker 链接，检查后台请求的状态码、站点权限与检测逻辑。 |
| 同步完成但草稿内容缺失                 | 在目标平台页面检查编辑器填充和保存结果，再按[测试指南](./testing.md)从草稿箱重新打开。                                            |
