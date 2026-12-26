<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/headerDark.svg" />
    <img src="assets/headerLight.svg" alt="COSE" />
  </picture>

_**C**reate **O**nce **S**ync **E**verywhere_

[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Chrome Web Store](https://img.shields.io/badge/Install-Chrome%20Web%20Store-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/ilhikcdphhpjofhlnbojifbihhfmmhfk)
[![YouTube](https://img.shields.io/badge/Video-YouTube-FF0000?logo=youtube&logoColor=white)](https://www.youtube.com/watch?v=KTskiA8Xaj4)
[![Bilibili](https://img.shields.io/badge/Video-Bilibili-00A1D6?logo=bilibili&logoColor=white)](https://www.bilibili.com/video/BV1ZxqnB1E2C/)

</div>

配合 [doocs/md](https://github.com/doocs/md) Markdown 编辑器使用的浏览器扩展，支持一键将文章同步到多个内容平台。

[安装扩展](#安装扩展) · [快速开始](#快速开始) · [支持的平台](#已支持的平台) · [参与开发](#开发与贡献) · [更新日志](https://github.com/doocs/cose/releases) · [Mozilla reviewers](#firefox-release-build-mozilla-reviewers)

## 核心特性

- 在 MD 里编辑一次文章，选择多个平台同步。
- 在发布面板查看各平台的登录状态，核对将接收草稿的账号。
- 浏览器支持时，将本次同步打开的标签页归入一组。
- 同步到微信公众号时保留渲染样式并自动保存为草稿。

## 安装扩展

| 浏览器                    | 安装方式                                                                                                                                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome                    | [Chrome Web Store](https://chromewebstore.google.com/detail/ilhikcdphhpjofhlnbojifbihhfmmhfk)                                                                                                             |
| Edge                      | [Microsoft Edge 加载项](https://microsoftedge.microsoft.com/addons/detail/lgjcbaepfacbaelnojpbfehnifdhajfh)                                                                                               |
| Firefox 桌面版 140 及以上 | 在 [Releases](https://github.com/doocs/cose/releases) 下载 Mozilla 已签名的 `cose-<版本>-firefox.xpi`。在 `about:addons` 的齿轮菜单中选择「从文件安装附加组件」。若新版仍在审核，可选上一版已签名的 XPI。 |
| Safari（开发者）          | [Releases](https://github.com/doocs/cose/releases) 中的 `cose-<版本>-safari-web.zip` 仅含 Web 扩展资源，需在 macOS 上用 Xcode [构建并签名宿主应用](docs/development.md)。                                 |

Chrome 和 Edge 也可以从 [Releases](https://github.com/doocs/cose/releases) 下载 `cose-<版本>-chromium.zip`。解压后，在扩展管理页开启开发者模式，选择「加载已解压的扩展程序」，选中包含 `manifest.json` 的目录。同一浏览器配置中只启用一份 COSE。

## 快速开始

1. 打开 [MD 官方编辑器](https://md.doocs.org) 或已授权的自托管编辑器，写好文章。
2. 点击顶部的「发布」，在平台列表登录或连接账号。首次登录后回到编辑器，核对账号信息。
3. 勾选目标平台，点击「确定」开始同步。首次使用建议先选一个平台，用测试文章验证。
4. 检查目标平台的标题、正文和图片。部分平台只填充编辑器，需要手动保存草稿。正式发布前请在目标平台核对内容。

[观看 Bilibili 演示](https://www.bilibili.com/video/BV1ZxqnB1E2C/) · [观看 YouTube 演示](https://www.youtube.com/watch?v=KTskiA8Xaj4)

### 授权自托管编辑器

COSE 默认允许官方编辑器 `https://md.doocs.org` 连接。使用自托管编辑器时，在编辑器标签页点击 COSE 图标，展开「授权自托管编辑器」，核对网址后点击「授权此站点」。支持 HTTPS 站点和本机的 `http://localhost`、`http://127.0.0.1`。

授权适用于协议、主机和端口相同的所有页面及同源内嵌编辑器。嵌入链中含有跨域页面时，编辑器将无法连接。这些页面可以查询各平台的登录状态、昵称和头像，并请求同步文章。请只授权你信任的站点。要停止访问，在同一面板中点击该网址旁的「撤销」。撤销授权会停止后续访问，已登录的平台会保留登录状态。

使用 DEV.to 时，每个编辑器需单独连接账号。更换密钥或断开连接只影响当前编辑器。升级前保存的密钥仍归原先绑定的自托管编辑器使用，未绑定的密钥归官方编辑器。使用 Substack 时，请为当前编辑器单独选择并连接出版物。

## MCP 同步

> 用 AI 把文章同步到已登录的平台。[详细安装与使用说明](apps/mcp-server/README.md)

点击 COSE 图标 → 展开「AI 同步（MCP）」→ 复制配置指令 → 粘贴给支持 MCP 的 AI，让它帮你安装和配对。

例如，告诉 AI「用 COSE 把这篇文章同步到知乎，创建草稿后告诉我结果」。

## 已支持的平台

> 没有你使用的平台？[申请支持新平台](https://github.com/doocs/cose/issues/new?template=03-platform-request.yml) 或参考[接入指南](docs/adding-a-platform.md)提交适配。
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
> |  H   | Halo、华为开发者文章、华为云博客、火山引擎社区                     |
> |  I   | InfoQ                                                              |
> |  J   | 简书、掘金、今日头条                                               |
> |  K   | 开源中国                                                           |
> |  M   | Medium、ModelScope 魔搭社区                                        |
> |  S   | Substack、少数派、搜狐号、思否                                     |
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

也支持在发布面板连接自托管的 Halo 站点或选择 Substack 出版物。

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

## 常见问题

**发布面板提示未安装扩展，怎么办？**

确认 COSE 在当前浏览器配置中已启用。安装或更新后刷新编辑器。如果使用自托管地址，请检查[站点授权](#授权自托管编辑器)，包括协议和端口。

**如何切换平台账号？**

支持 `Log out` 的平台可在账号旁点击退出并确认，再登录新账号。共用登录凭证的页面也可能退出。其他平台可在官网切换账号后回到 MD 刷新。密钥连接按相应平台的连接面板操作。

**同步后为什么找不到草稿？**

先检查任务结果和打开的编辑页。只完成填充的平台还需手动保存。支持自动保存的平台请等待图片上传及保存完成，再用同一账号打开草稿箱。

## 开发与贡献

- [开发者指南](DEVELOPER.md) · [项目架构](docs/architecture.md) · [本地开发与 MD 联调](docs/development.md)
- [新增发布平台](docs/adding-a-platform.md) · [测试与验收](docs/testing.md) · [贡献指南](CONTRIBUTING.md)
- [反馈问题](https://github.com/doocs/cose/issues/new/choose) · [发布与 Firefox 签名](docs/release.md) · [更新日志](https://github.com/doocs/cose/releases)

### Firefox release build (Mozilla reviewers)

From the root of the extracted source archive on Ubuntu Linux, use Node.js 22.23.5 and pnpm 10.34.10.

```sh
pnpm install --frozen-lockfile
pnpm run build:firefox:release
```

The unpacked extension is in `apps/extension/dist/`. See [build details and security checks](docs/release.md#firefox-release-build-mozilla-reviewers).

## 隐私与安全

COSE 在浏览器中与目标平台通信。已授权的编辑器可以读取登录状态、账号昵称、头像和可用的个人主页链接。详见[隐私政策](PRIVACY.md)。涉及安全漏洞时请按[安全报告流程](SECURITY.md)联系维护者，避免公开账号凭证或未发布的文章。

## 许可证

[Apache License 2.0](LICENSE)
