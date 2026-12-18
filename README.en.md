# dsh-html-link

[简体中文](README.md) | English

Clickable HTML links in DeepSeek Harness (DSH) replies: a `dsh-html:` destination opens the file in a real browser tab — no tool call, no hunting for a tool card, and no hard-coded host name.

```markdown
[Open the report](dsh-html:/data/report/index.html)
```

One click, a new tab, outside the DSH UI.

## The problem

DSH's Markdown renderer keeps only **absolute http(s)** destinations:

- A relative destination (`/foo.html`, `./foo.html`) is not a legal target, so it is dropped and rendered as plain text — "just use a relative URL" cannot work.
- An absolute file path becomes a file chip whose click opens the sidebar document preview, still inside DSH.
- Baking in `http://127.0.0.1:3080/...` breaks as soon as the same UI is reached through a LAN address or a public tunnel domain.

This plugin closes that gap. A reply writes `dsh-html:<absolute path>`; the client half rewrites the anchor to a **same-origin relative** `/api/dsh-html-link/open?p=…` and adds `target=_blank`. The browser resolves that relative path against whatever address the page was loaded from, so loopback, LAN IP and public tunnel all work with zero configuration.

## Install

From npm:

```sh
dsh plugin --profile web add dsh-html-link
```

From GitHub:

```sh
dsh plugin --profile web add "dsh-html-link@github:imroc/dsh-html-link"
```

Local development, linked to the checkout:

```sh
git clone https://github.com/imroc/dsh-html-link ~/dev/dsh-html-link
dsh plugin --profile web add "dsh-html-link@link:$HOME/dev/dsh-html-link"
```

The host half (route + prompt section) may apply immediately; the **client half needs one `dsh-web` restart and a browser reload** to enter the boot graph. Every reply can use it afterwards.

## Usage

Nothing to configure: the plugin contributes its own convention through the official `ctx.systemPrompt.section`, so the model knows when and how to write the link.

| Written | Result |
| --- | --- |
| `[Open x](dsh-html:/abs/x.html)` | Opens the HTML in a new tab |
| `[Open x](/abs/x.html)` | Previous behaviour: file chip → sidebar preview |
| `[Open x](./x.html)` | The renderer drops relative destinations; plain text |

## Behaviour and security

- **Authentication is DSH's own**: the route registers on the same `/api` channel as the official `/api/file`, so a request without the browser's session cookie is 401. The plugin never touches authentication.
- **Only `.html` / `.htm` is served**; anything else is 415, so it can never become a general file server.
- **Sandboxed response**: `Content-Security-Policy: sandbox allow-scripts allow-forms` — a report's own scripts run, but the document gets an opaque origin and cannot read DSH state or cookies. Also `nosniff`, `private, no-store` and `referrer-policy: no-referrer`.
- **32 MiB cap**; larger files get 413.
- Paths resolve through `ctx.fs`, so the route obeys the same file-access policy as the read tool.

## Known limits

- The document must be **self-contained**: sibling files referenced relatively (e.g. `figs/a.png`) do not load, because the route addresses a single file. Some CDN assets are blocked by the sandbox as well.
- HTML only; there is no inline conversation preview. Embed images with markdown syntax and use `present` for PDFs, Office documents and other deliverables.
- One page reload is required after installation to pick up the client half.

## Compatibility

Requires DSH `>= 0.2.0`. Public interfaces used: `ctx.connection.fetch.register` (authenticated fetch route), `ctx.fs` (path resolution and reads), `ctx.systemPrompt.section` (prompt section).

## License

MIT
