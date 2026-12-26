# Privacy Policy for COSE - 多平台文章同步

**Last Updated: December 25, 2026**

## Overview

COSE (Create Once, Sync Everywhere) syncs articles from a Markdown editor to the publishing platforms you choose. You can use the official editor or authorize a self-hosted editor.

## Data Collection

COSE runs in your browser and has no COSE-operated collection server, analytics, or tracking. It communicates directly with the publishing platforms to check login status and sync articles.

## Editor access

COSE shares sign-in status, account names, avatars and available profile links with the editor so you can identify the account that will receive each draft. Some platform account details are cached in local extension storage to make login checks faster.

COSE enables this connection by default for `https://md.doocs.org`. You can grant access to a self-hosted editor in the extension popup under **Authorize a self-hosted editor**. Each grant is stored locally and covers pages with the same scheme, host and port, including embedded editors whose ancestors all share that same origin. These pages can request account details and article sync. Select **Revoke** next to the site to stop future access. Revocation disables the editor bridge. It does not erase information the site already received or remove browser host permissions that other features, such as WordPress or Halo, may still use.

When you install COSE, Firefox lists three data categories. Website content includes article text and images. Authentication information includes platform sessions and credentials. Personally identifying information includes account names and avatars.

## Data Usage

- **Article Content**: Your article title, body, and formatting are read from your Markdown editor and transferred directly to the target publishing platforms within your browser.
- **Login Status**: The extension checks platform cookies and may use existing session credentials in requests to the corresponding platform to identify the signed-in account or fill a draft. COSE does not send these credentials to a COSE-operated server.
- **DEV.to Connection**: If you connect DEV.to, COSE stores the API key and account name locally for that editor origin. The key is sent only to DEV.to to verify the account and create drafts. Replacing the key or disconnecting affects only the current editor origin.

## Permissions Explained

| Permission              | Purpose                                                                 |
| ----------------------- | ----------------------------------------------------------------------- |
| `tabGroups`             | Organize sync tabs into groups                                          |
| `activeTab`             | Identify the editor tab when you open the extension popup               |
| `scripting`             | Connect authorized editors and fill article drafts                      |
| `cookies`               | Check platform login status and sign out on request                     |
| `alarms`                | Reconnect the local MCP bridge after pairing                            |
| `offscreen`             | Run HTML sanitization and platform session tasks in a Chromium document |
| `declarativeNetRequest` | Load platform images and handle redirects during draft sync             |
| `clipboardRead`         | Read formatted content (HTML) from the clipboard for syncing            |
| `storage`               | Store editor grants, account details and connection settings            |

## Third-Party Services

COSE interacts with publishing platforms to check login status or when you initiate a sync, including:

- CSDN (csdn.net)
- Juejin (juejin.cn)
- WeChat Official Account (mp.weixin.qq.com)
- And other supported platforms

The publishing platforms handle the data they receive under their own privacy policies.

## Data Security

COSE does not store your articles or credentials on a COSE-operated server.

## Children's Privacy

COSE is not directed at children under 13 years of age, and we do not knowingly collect information from children.

## Changes to This Policy

We may update this Privacy Policy from time to time. Any changes will be posted on this page with an updated revision date.

## Contact

If you have questions about this Privacy Policy, please open an issue at:

https://github.com/doocs/cose/issues

## Open Source

COSE is open source. You can review the complete source code at:

https://github.com/doocs/cose
