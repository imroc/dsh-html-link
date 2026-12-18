# dsh-html-link

简体中文 | [English](README.en.md)

让 DeepSeek Harness（DSH）**回复正文里的链接**直接在新浏览器标签页打开本地 HTML：写一个 `dsh-html:` 开头的地址即可，不用调工具、不用找工具卡片，也不写死访问域名。

```markdown
[打开这份报告](dsh-html:/data/report/index.html)
```

点一下，就在新标签页里看，脱离 DSH 界面。

## 解决什么问题

DSH 的 Markdown 渲染器只保留**绝对 http(s)** 链接：

- 相对地址（`/foo.html`、`./foo.html`）会被当成非法目标，直接丢成纯文本 —— 所以「用相对地址复用当前访问入口」这条路走不通；
- 绝对文件路径会变成「文件片」，点击打开的是右侧栏文档预览，仍在 DSH 里；
- 写死 `http://127.0.0.1:3080/...` 这种绝对地址，换个入口（局域网 IP、公网域名）就失效。

本插件把这件事补上：正文里写 `dsh-html:<绝对路径>`，客户端半在渲染后把锚点就地改写成**同源相对地址** `/api/dsh-html-link/open?p=…` 并补 `target=_blank`。因为浏览器自己按当前页面地址解析这个相对路径，所以 127、局域网 IP、公网隧道域名都能用，一个地址都不用配。

## 安装

从 npm 安装（推荐）：

```sh
dsh plugin --profile web add dsh-html-link
```

从 GitHub 安装：

```sh
dsh plugin --profile web add "dsh-html-link@github:imroc/dsh-html-link"
```

本地开发用软链：

```sh
git clone https://github.com/imroc/dsh-html-link ~/dev/dsh-html-link
dsh plugin --profile web add "dsh-html-link@link:$HOME/dev/dsh-html-link"
```

宿主侧（路由 + 提示词段）装完可能立即生效；**客户端半需要重启一次 `dsh-web` 并刷新浏览器**才会进 boot 图。之后每次回复都能用。

## 用法

装好即用，不需要改任何全局提示词：插件通过官方 `ctx.systemPrompt.section` 自带一段约定，模型知道该在什么时候、用什么格式写链接。

需要人工确认格式时：

| 要写 | 结果 |
| --- | --- |
| `[打开 x](dsh-html:/abs/x.html)` | 新标签页打开该 HTML |
| `[打开 x](/abs/x.html)` | 老行为：可点文件片 → 右侧栏预览 |
| `[打开 x](./x.html)` | 相对地址会被渲染器丢弃，显示为纯文本 |

## 行为与安全

- **鉴权走 DSH 自己**：路由注册在同一套 `/api` 通道上（和官方 `/api/file` 一样），浏览器 cookie 不通就 401，插件不碰认证。
- **只服务 `.html` / `.htm`**，其他扩展名 415，永远不会变成通用文件服务器。
- **沙箱隔离**：响应头 `Content-Security-Policy: sandbox allow-scripts allow-forms` —— 报告里的脚本能跑，但页面是不透明来源，读不到 DSH 的状态与 cookie；另外带 `nosniff`、`private, no-store`、`referrer-policy: no-referrer`。
- **上限 32 MiB**，超大文件 413。
- 路径经 `ctx.fs` 解析，和读取工具吃同一套文件访问策略。

## 已知限制

- 文档要**自包含**：相对引用的兄弟文件（如 `figs/a.png`）加载不到，因为路由按单文件寻址。外链 CDN 资产同样会被沙箱挡掉一部分场景。
- 只处理 HTML，不提供对话内预览：图片用正文 markdown 图片，PDF/Office/交付物用 `present` 交付卡片。
- 需要一次页面刷新：插件装好后浏览器要重新载入 boot 图。

## 兼容性

需要 DSH `>= 0.2.0`。依赖的公开接口：`ctx.connection.fetch.register`（鉴权 Fetch 路由）、`ctx.fs`（路径解析与读取）、`ctx.systemPrompt.section`（提示词段）。

## License

MIT
