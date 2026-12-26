<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/headerDark.svg" />
    <img src="assets/headerLight.svg" alt="COSE" />
  </picture>

_**C**reate **O**nce **S**ync **E**verywhere_

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Chrome Web Store](https://img.shields.io/badge/Install-Chrome%20Web%20Store-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/ilhikcdphhpjofhlnbojifbihhfmmhfk)
[![YouTube](https://img.shields.io/badge/Video-YouTube-FF0000?logo=youtube&logoColor=white)](https://www.youtube.com/watch?v=KTskiA8Xaj4)
[![Bilibili](https://img.shields.io/badge/Video-Bilibili-00A1D6?logo=bilibili&logoColor=white)](https://www.bilibili.com/video/BV1ZxqnB1E2C/)

</div>

配合 [doocs/md](https://github.com/doocs/md) Markdown 编辑器使用的浏览器扩展，支持一键将文章同步到多个内容平台。

> 本插件在浏览器中运行，不向 COSE 服务发送用户信息。**如需添加更多平台或改善同步准确度，欢迎提 [Issue](https://github.com/doocs/cose/issues) 或 [PR](https://github.com/doocs/cose/pulls)**。

[开发指南](DEVELOPER.md) · [接入新平台](docs/adding-a-platform.md) · [参与贡献](CONTRIBUTING.md) · [安全反馈](SECURITY.md) · [更新日志](https://github.com/doocs/cose/releases)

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
  to display publishing accounts. See [PRIVACY.md](PRIVACY.md) and the
  Firefox manifest's `data_collection_permissions` declaration.

## 三端构建校验

CI 从同一份源码生成 Chromium、Firefox 和 Safari Web Extension，检查版本号、界面文件、内容脚本和站点权限。Chromium 使用 Service Worker 和离屏文档，Firefox 和 Safari 使用后台页面。CI 产物 `cose-extensions` 中的 `cose-<版本>-safari-web.zip` 供 Xcode 转换使用，安装到 Safari 仍需构建并签名原生应用。生成的 Xcode 工程会保留 Safari 专用资源，后续构建其他浏览器不会覆盖它们。

Safari 不声明标签分组和剪贴板读取权限。浏览器不支持分组时，同步页面在普通标签页打开。无法读取剪贴板格式时，扩展使用编辑器提供的文章 HTML。

## 发布与 Firefox 签名

[GitHub Releases](https://github.com/doocs/cose/releases) 中每个版本共用一个发布页。Chrome 和 Edge 共用 Chromium ZIP。Safari Web ZIP 供开发者使用。Firefox 只提供 Mozilla 签名的 XPI。

发版时，CI 会在安装说明的 HTML 注释中记录发布提交和已测 Firefox 包的文件摘要。请保留这段注释。这样即使 Actions 的临时产物过期，仍能逐个版本核对签名包内容。校验会忽略 ZIP 时间、排列顺序和 Mozilla 添加的 `META-INF/` 签名文件。

CI 每 6 小时检查一次等待签名的正式版本。也可以在 **Actions → CI → Run workflow** 选择 `main`，仅填写 `firefox_check_tag`（例如 `v1.3.20`）。检查模式会跳过构建和所有商店提交。签名通过校验后，CI 将 XPI 追加到原发布页并更新下载说明。在非主分支手动检查时，验证通过的 XPI 只保存在本次 Actions 产物中。

## 使用方法

> 点击观看视频：[![Bilibili](https://img.shields.io/badge/Video-Bilibili-00A1D6?logo=bilibili&logoColor=white)](https://www.bilibili.com/video/BV1ZxqnB1E2C/) [![YouTube](https://img.shields.io/badge/Video-YouTube-FF0000?logo=youtube&logoColor=white)](https://www.youtube.com/watch?v=KTskiA8Xaj4)

1. 先点击安装扩展 [![Chrome Web Store](https://img.shields.io/badge/Install-Chrome%20Web%20Store-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/ilhikcdphhpjofhlnbojifbihhfmmhfk) 然后打开 [md.doocs.org](https://md.doocs.org) 或已授权的自托管编辑器
2. 编辑 Markdown 内容
3. 点击顶部的 **发布** 按钮
4. 在弹出的对话框中选择要同步的平台
5. 点击 **确定** 开始同步

### 授权自托管编辑器

COSE 默认允许官方编辑器 `https://md.doocs.org` 连接。使用自托管编辑器时，在编辑器标签页点击 COSE 图标，展开「授权自托管编辑器」，核对网址后点击「授权此站点」。支持 HTTPS 站点和本机的 `http://localhost`、`http://127.0.0.1`。

授权适用于协议、主机和端口相同的所有页面及同源内嵌编辑器。嵌入链中含有跨域页面时，编辑器将无法连接。这些页面可以查询各平台的登录状态、昵称和头像，并请求同步文章。请只授权你信任的站点。要停止访问，在同一面板中点击该网址旁的「撤销」。撤销授权会停止后续访问，已登录的平台会保留登录状态。

使用 DEV.to 时，每个编辑器需单独连接账号。更换密钥或断开连接只影响当前编辑器。升级前保存的密钥仍归原先绑定的自托管编辑器使用，未绑定的密钥归官方编辑器。使用 Substack 时，请为当前编辑器单独选择并连接出版物。

## 特性

- 编辑一次，同步到多个平台
- 自动检测各平台登录状态
- 同步的标签页自动归入分组，便于管理
- 微信公众号同步时完整保留渲染样式并自动保存为草稿

## MCP 同步

> 用 AI 把文章同步到已登录的平台。[详细安装与使用说明](apps/mcp-server/README.md)

点击 COSE 图标 → 展开「AI 同步（MCP）」→ 复制配置指令 → 粘贴给支持 MCP 的 AI，让它帮你安装和配对。

告诉 AI「用 COSE，把这篇文章同步到xxx等平台」。

## 已支持的平台

> 更多想要添加的平台欢迎提 [Issue](https://github.com/doocs/cose/issues) ！
>
> <details>
> <summary>已支持平台速查表(点击展开)</summary>
>
> | 字母 | 平台                                                               |
> | :--: | :----------------------------------------------------------------- |
> |  A   | 阿里云社区                                                         |
> |  B   | B站专栏、百度云千帆、百家号、博客园                                |
> |  C   | CSDN                                                               |
> |  D   | DEV.to、豆瓣、电子发烧友、抖音文章                                 |
> |  H   | 华为开发者文章、华为云博客、火山引擎社区                           |
> |  I   | InfoQ                                                              |
> |  J   | 简书、掘金、今日头条                                               |
> |  K   | 开源中国                                                           |
> |  M   | Medium、ModelScope 魔搭社区                                        |
> |  S   | 少数派、搜狐号、思否                                               |
> |  T   | 腾讯云                                                             |
> |  W   | WordPress、网易号、微博文章、微信公众号                            |
> |  X   | 小红书（国内）、小红书（海外）、雪球、X(Formerly Twitter) Articles |
> |  Z   | 支付宝开放平台、知乎                                               |
> |  5   | 51CTO                                                              |
>
> </details>

### 媒体平台

<p align="center">
<img src="https://cdn.simpleicons.org/wechat" alt="微信公众号" width="60" />
<img src="https://api.iconify.design/icon-park-solid/jinritoutiao.svg?color=%23ED1C24" alt="今日头条" width="60" />
<img src="https://cdn.simpleicons.org/zhihu" alt="知乎" width="60" />
<img src="https://cdn.simpleicons.org/tiktok" alt="抖音文章" width="60"/>
<img src="https://cdn.simpleicons.org/xiaohongshu" alt="小红书（国内）" title="小红书（国内）" width="60" />
<img src="https://www.rednote.com/favicon.ico" alt="小红书（海外）" title="小红书（海外）" width="60" />
<img src="https://cdn.simpleicons.org/baidu" alt="百家号" width="60" />
<img src="https://cdn.simpleicons.org/neteasecloudmusic" alt="网易号" width="60" />
<img src="https://favicon.im/sohu.com?larger=true" alt="搜狐号" width="60" />
<img src="https://cdn.simpleicons.org/sinaweibo" alt="微博文章" width="60" />
<img src="https://cdn.simpleicons.org/bilibili" alt="B站专栏" width="60" />
<img src="https://cdn.simpleicons.org/douban" alt="豆瓣" width="55" />
<img src="https://favicon.im/sspai.com?larger=true" alt="少数派" width="60" />
<img src="https://cdn.simpleicons.org/x" alt="X(Formerly Twitter) Articles" width="50" />
<img src="https://favicon.im/xueqiu.com?larger=true" alt="雪球" width="60" />
</p>

### 博客平台

<p align="center">
<img src="https://cdn.simpleicons.org/csdn/FC5531" alt="CSDN" width="80" />
<img src="https://favicon.im/cnblogs.com?larger=true" alt="博客园" width="60" />
<img src="https://cdn.simpleicons.org/juejin/1E80FF" alt="掘金" width="60" />
<img src="https://favicon.im/medium.com?larger=true" alt="Medium" width="60" />
<img src="https://favicon.im/segmentfault.com?larger=true" alt="思否" width="60" />
<img src="https://www.google.com/s2/favicons?domain=infoq.cn&sz=128" alt="InfoQ" width="60" />
<img src="https://favicon.im/jianshu.com?larger=true" alt="简书" width="60" />
<img src="https://cdn.simpleicons.org/devdotto" alt="DEV.to" width="60" />
<img src="https://cdn.simpleicons.org/wordpress" alt="WordPress" width="60" />
<img src="https://wsrv.nl/?url=static.oschina.net/new-osc/img/favicon.ico" alt="开源中国" width="60" />
<img src="https://favicon.im/blog.51cto.com?larger=true" alt="51CTO" width="60" />
</p>

### 云平台及其开发者社区

<br/>

<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/dark/tencentcloud-color.png" alt="腾讯云" width="30" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/light/tencentcloud-text.png" alt="腾讯云" width="70" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/dark/alibabacloud-color.png" alt="阿里云社区" width="30" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/light/alibabacloud-text.png" alt="阿里云社区" width="140" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/dark/huaweicloud-color.png" alt="华为云博客" width="30" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/light/huaweicloud-text-cn.png" alt="华为云博客" width="70" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/dark/huawei-color.png" alt="华为开发者文章" width="30" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/light/huawei-text.png" alt="华为开发者文章" width="100" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/dark/baiducloud-color.png" alt="百度云千帆" width="30" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/light/baiducloud-text.png" alt="百度云千帆" width="110" />
  <br/>
  <img src="https://cdn.simpleicons.org/alipay/1677FF" alt="支付宝开放平台" width="30" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/dark/modelscope-color.png" alt="魔搭社区" width="36" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/light/modelscope-text.png" alt="魔搭社区" width="160" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/dark/volcengine-color.png" alt="火山引擎" width="36" />
  <img src="https://cdn.jsdelivr.net/npm/@lobehub/icons-static-png/light/volcengine-text.png" alt="火山引擎" width="90" />
  <img src="https://www.elecfans.com/static/main/img/elecfans-logo.jpg" alt="电子发烧友" width="35" />
</p>
