# dsh-html-link — 项目约定

DSH 插件：让回复正文里的 `dsh-html:<路径>` 链接在新浏览器标签页打开本地 HTML。仓库公开（MIT），**不写任何机器事实**（本机路径、端口、访问域名、装机 dsh 版本、重启脚本名）。

## 结构

```
lib/index.js   宿主半：鉴权只读路由 + 提示词段（无裸 import，只用 node: 内置）
lib/client.js  客户端半：手写 ModuleLoader closure factory，无构建步骤
test/          node:test 单元测试（纯函数：base64url 编解码、路由常量）
```

## 两侧契约（改动必须同时改）

| 契约 | 宿主 | 客户端 |
| --- | --- | --- |
| 路由 `/api/dsh-html-link/open` | `ROUTE`（lib/index.js） | `ROUTE`（lib/client.js） |
| 查询参数 `p` = 绝对路径的 base64url | `decodePathParam` | `encodePath` |
| 地址方案 `dsh-html:` | 提示词段文案 | `SCHEME` |

## 设计约束

- 路由必须是**鉴权通道**（`ctx.connection.fetch`），不能换成无鉴权的 `webServer`，否则等于开一个任意读文件的洞。
- 只服务 `.html`/`.htm`；扩大类型前先想清楚「通用文件服务器」的风险。
- 响应固定 `sandbox allow-scripts allow-forms`：脚本可跑但不透明来源，绝不改成 `allow-same-origin`。
- 客户端半不能假设 origin：只写同源相对地址，让浏览器解析。
- 提示词段文案不写死任何 host/port/domain，改用「当前访问入口」的表述。

## 验证闭环

```sh
npm run check   # 两个 JS 文件语法
npm test        # 单元测试
```

装机后的端到端自检：`GET /api/dsh-html-link/open?p=<base64url>`，匿名应 401，带窗口 cookie 应 200 且响应头含沙箱 CSP；非 `.html` 应 415。客户端半自检：页面 boot 图里出现 `dsh-html-link/client.js`，且正文里的 `dsh-html:` 锚点渲染后 `href` 已变成 `/api/dsh-html-link/open?p=…` 并带 `target=_blank`。

## 提交

中文 commit message。行为改动同步 README.md（中文，默认）与 README.en.md。
