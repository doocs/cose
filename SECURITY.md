# 安全问题报告

如果发现未授权的网站能够读取平台账号、未经确认即可访问文章、扩展凭证泄露，或其他可能影响用户安全的问题，请先私下联系维护者。**不要在公开 Issue、PR、评论或录屏中披露漏洞细节。**

## 如何联系

请发邮件至 [Doocs](https://github.com/doocs) 的公开联系邮箱 [admin@doocs.org](mailto:admin@doocs.org)，注明 `doocs/cose`，简述影响并询问如何私下提交复现材料。首封邮件请勿附上漏洞细节或凭证。

若同时涉及 MD 编辑器，请参阅 [MD 安全说明](https://github.com/doocs/md/blob/main/SECURITY.md)。

## 准备报告

- 受影响的 COSE 版本或提交、浏览器及操作系统版本，使用官方编辑器还是自托管编辑器。
- 问题发生的前提、期望行为和实际影响。使用测试账号和虚构文章描述最小复现步骤。
- 仅附脱敏后的必要片段。移除 Cookie、Authorization 请求头、API Key、配对码、个人信息和私有草稿地址。请勿发送完整网络抓包或浏览器配置文件。

如果凭证已经公开，请尽快在对应服务撤销或更换凭证，并通知维护者。请在公开技术细节前与维护者协调修复和披露时间。

## 其他问题

查看[隐私政策](PRIVACY.md)了解 COSE 如何处理账号和文章数据。普通使用问题可以提交[公开 Issue](https://github.com/doocs/cose/issues/new/choose)，已发布的安全公告见 [GitHub Security](https://github.com/doocs/cose/security/advisories)。
