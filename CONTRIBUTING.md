# 参与 COSE

感谢你帮助改进 COSE。本文补充 [Doocs 通用贡献指南](https://github.com/doocs/.github/blob/main/CONTRIBUTING.md)，适用于扩展、MCP、平台适配和文档。

## 选择任务

先搜索[已有 Issue](https://github.com/doocs/cose/issues) 和 [PR](https://github.com/doocs/cose/pulls)，避免重复工作。反馈问题时选择[问题报告、功能建议或平台申请](https://github.com/doocs/cose/issues/new/choose)。涉及凭证、越权或隐私风险时请走[安全报告流程](SECURITY.md)。

新增平台前先看[接入指南](docs/adding-a-platform.md)。适配器在 COSE，发布面板的分类与登录入口在 [doocs/md](https://github.com/doocs/md)。涉及两个仓库时分别提交 PR 并互相链接。

## 开发流程

1. [Fork COSE](https://github.com/doocs/cose/fork)。将下面的 `YOUR_USERNAME` 换成自己的 GitHub 用户名。

   ```bash
   git clone https://github.com/YOUR_USERNAME/cose.git
   cd cose
   git remote add upstream https://github.com/doocs/cose.git
   git fetch upstream main
   git switch -c fix/draft-status upstream/main
   ```

2. 根据任务选择简短的分支名，例如 `feat/new-platform`、`fix/draft-status`、`docs/local-setup`。按[开发者指南](DEVELOPER.md)安装依赖、构建和调试。每个 PR 聚焦一个问题。
3. 为行为变化补充回归测试，更新相关文档。提交前在仓库根目录检查以下结果。

   ```bash
   pnpm format:check
   pnpm test
   git diff --check
   ```

   仓库用 Prettier 格式化，提交钩子会处理暂存文件。扩展的 lint、三端构建和实际平台验证见[测试指南](docs/testing.md)。

4. 只暂存与本次修改相关的文件，检查差异后提交。以下示例只提交 B 站适配器及测试。

   ```bash
   git add packages/core/src/platforms/bilibili.js tests/bilibili.test.mjs
   git diff --cached
   git commit -m "fix(bilibili): verify the current draft save result"
   git push -u origin HEAD
   ```

## 提交与 Pull Request

提交信息和 PR 标题采用英文 [Conventional Commits](https://www.conventionalcommits.org/) 格式。例如 `feat(extension): support a new publishing platform`、`fix(detection): handle expired sessions` 或 `docs: explain local setup`。

- 以 `doocs/cose` 的 `main` 为目标，按 [PR 模板](.github/PULL_REQUEST_TEMPLATE.md)说明动机、改动、验证步骤、已知限制和未测项。
- 关联已有问题用 `Refs #123`。合并即完整解决时用 `Closes #123`。没有关联问题时删除占位符。
- 平台适配请记录浏览器、MD 和扩展版本，说明仅填充、手动保存或自动保存，以及是否从草稿箱重新打开核对。截图和日志请脱敏。
- 普通 PR 保持 [扩展版本号](apps/extension/package.json) 不变，无需打版本标签或手动触发发布。版本升级由维护者按[发布指南](docs/release.md)单独处理。
- 查看 CI 结果并跟进审阅意见。不要提交构建产物、本地配置、Cookie、密钥或真实用户数据。
