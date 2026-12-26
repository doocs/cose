# COSE 开发者指南

第一次参与 COSE，建议先在本地跑通一篇测试文章，再根据要修改的环节查代码。只想安装扩展请看 [README](README.md#使用方法)。

## 快速开始

在仓库根目录使用 Node.js 22（与发布环境对齐可用 22.23.5）和 [package.json](package.json) 指定的 pnpm。普通开发不需要商店凭证。

```bash
pnpm install --frozen-lockfile
pnpm build
```

1. 在测试浏览器的扩展管理页打开开发者模式，加载已解压的 `apps/extension/dist`。
2. 打开或刷新 [MD 官方编辑器](https://md.doocs.org)，点击「发布」。看到平台列表后，检查一个已登录的测试账号。
3. 用短文验证填充或草稿保存。不要发布测试文章。修改扩展后需重新构建、重新加载扩展并刷新 MD。

使用本地 MD、切换浏览器构建目标或调试后台时，参阅[本地开发与联调](docs/development.md)。

## 从哪里开始改

| 想做的事                             | 先看这里                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 新增一个平台，让它出现在 MD 发布面板 | [新平台接入指南](docs/adding-a-platform.md)，对照 COSE 和 MD 两个仓库                                               |
| 修复登录检测、退出或文章同步         | [架构与数据流](docs/architecture.md)，定位扩展后台、检测器和同步处理器                                              |
| 调试本地配对或 AI 同步               | [MCP 使用说明](apps/mcp-server/README.md) 和 [MCP 服务](apps/mcp-server/)                                           |
| 验证修改是否生效                     | [测试与验收](docs/testing.md)，包含草稿复核和 PR 记录示例                                                           |
| 提交代码或文档                       | [贡献指南](CONTRIBUTING.md)，包含分支、提交及关联 PR 规则                                                           |
| 复现审核构建或维护发布               | [发布指南](docs/release.md) · [Firefox build instructions](docs/release.md#firefox-release-build-mozilla-reviewers) |

发现可能泄露账号、凭证或文章内容的问题时，请先阅读[安全报告流程](SECURITY.md)。
