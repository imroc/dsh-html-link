/**
 * dsh-html-link host half: one authenticated, read-only route that hands one HTML
 * file to the browser so the user can open it in a real tab instead of a card.
 *
 * Route: GET/HEAD /api/dsh-html-link/open?p=<base64url of the absolute path>
 * - Registered through `ctx.connection.fetch`, the same authenticated channel the
 *   official `/api/file` uses: the browser's own cookie admits the request, so this
 *   plugin never touches authentication. An anonymous request gets 401.
 * - Only `.html` / `.htm` is served, so the route cannot become a general file server.
 * - The response is sandboxed (`sandbox allow-scripts allow-forms`): a report's own
 *   scripts run, but the document gets an opaque origin and cannot read DSH state.
 */
import { basename, extname, isAbsolute } from 'node:path'

/** Absolute route below `/api`; the client half builds the same path. */
export const ROUTE = '/api/dsh-html-link/open'

/** Hard cap for one document, so a stray giant file cannot exhaust the host. */
export const MAX_BYTES = 32 * 1024 * 1024

/**
 * Order for the contributed prompt section. External contributions may use any
 * finite order; this one lands after first-party guidance and before the
 * deployment persona suffix (`10200`).
 */
export const PROMPT_SECTION_ORDER = 9000

/** Name of the contributed prompt section. */
export const PROMPT_SECTION_NAME = 'plugin:dsh-html-link'

/**
 * The convention the reply follows. It ships with the plugin so an installation
 * needs no edit to a global AGENTS.md, and it never names a host or a port: the
 * client half resolves the address from the page the user is already on.
 */
export const PROMPT_SECTION_TEXT = `## Showing a local HTML page
When the user should *see* a local HTML file (a report, an infographic, a rendered page), a link in the reply body beats a tool card:

\`[打开 <名称>](dsh-html:/<绝对路径>.html)\`

- The destination uses the \`dsh-html:\` scheme with an **absolute** path ending in \`.html\` or \`.htm\`, and no host, port or domain — the link opens in a new browser tab on whatever address the user reached this UI through.
- The host route that serves it requires the browser's own session cookie; the page runs in a sandboxed origin, so it cannot read DSH state.
- The document should be self-contained (inline CSS/JS, no sibling files). To show the page's appearance in the reply itself, take a screenshot as PNG and embed it with a markdown image.`

const HTML_EXTENSIONS = new Set(['.html', '.htm'])

function response(status, text, headers = {}) {
  return new Response(text, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers },
  })
}

/**
 * Decode the `p` query parameter: base64url over the UTF-8 bytes of an absolute path.
 * @param value - the raw query value, or null when absent.
 * @returns the absolute path, or undefined when the parameter is unusable.
 */
export function decodePathParam(value) {
  if (typeof value !== 'string' || value === '') return undefined
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return undefined
  const normalized = value.replaceAll('-', '+').replaceAll('_', '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const decoded = Buffer.from(padded, 'base64').toString('utf8')
  return decoded === '' ? undefined : decoded
}

/** Map a filesystem error code onto the HTTP status that describes it. */
function statusForFsError(error) {
  switch (error?.code) {
    case 'FS_NOT_FOUND':
      return 404
    case 'FS_NOT_REGULAR_FILE':
    case 'FS_PERMISSION_DENIED':
    case 'FS_SANDBOX_DENIED':
      return 403
    case 'FS_TOO_LARGE':
      return 413
    case 'FS_ABORTED':
      return 499
    default:
      return 500
  }
}

/**
 * Build the Fetch handler. `ctx.fs` keeps path resolution inside the configured
 * execution world, so the route obeys the same file policy as the read tool.
 * @param ctx - the plugin context carrying the filesystem service.
 * @returns one request handler for the route.
 */
export function createHandler(ctx) {
  return async function handle(request) {
    const url = new URL(request.url)
    const path = decodePathParam(url.searchParams.get('p'))
    if (path === undefined) return response(400, 'missing or malformed "p" parameter')
    if (!isAbsolute(path)) return response(400, 'an absolute path is required')
    if (!HTML_EXTENSIONS.has(extname(path).toLowerCase())) return response(415, 'only .html and .htm are served')

    let target
    let info
    try {
      target = await ctx.fs.resolve(path, { signal: request.signal })
      info = await ctx.fs.stat(target, request.signal)
    } catch (error) {
      return response(statusForFsError(error), error?.code ?? 'resolve failed')
    }
    if (info === undefined) return response(404, 'not found')
    if (info.type !== 'file') return response(403, 'not a regular file')
    if (info.size !== undefined && info.size > MAX_BYTES) return response(413, 'file exceeds the byte limit')

    const headers = {
      'content-type': 'text/html; charset=utf-8',
      // Opaque origin: the report may run its own scripts, but it cannot reach DSH.
      'content-security-policy': 'sandbox allow-scripts allow-forms',
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer',
      'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(basename(path))}`,
    }
    if (request.method === 'HEAD') return new Response(null, { headers })

    let bytes
    try {
      bytes = await ctx.fs.readBytes(target, request.signal, MAX_BYTES)
    } catch (error) {
      return response(statusForFsError(error), error?.code ?? 'read failed')
    }
    headers['content-length'] = String(bytes.byteLength)
    return new Response(bytes.slice(), { headers })
  }
}

/** Host plugin entry; the route and the prompt section live as long as the plugin fiber. */
export function apply(ctx) {
  ctx.inject(['connection', 'fs'], (scope) => {
    const handler = createHandler(scope)
    scope.effect(
      () =>
        scope.connection.fetch.register({
          path: ROUTE,
          methods: ['GET', 'HEAD'],
          requestBody: 'buffered',
          fetch: handler,
        }),
      'dsh-html-link: read-only HTML route',
    )
  })
  ctx.inject(['systemPrompt'], (scope) => {
    scope.effect(
      () =>
        scope.systemPrompt.section({
          name: PROMPT_SECTION_NAME,
          order: PROMPT_SECTION_ORDER,
          text: PROMPT_SECTION_TEXT,
        }),
      'dsh-html-link: prompt section',
    )
  })
}

export default apply
