/* dsh-html-link 0.1.0 — client half: turn `dsh-html:<path>` anchors into real tabs.
 *
 * The official Markdown renderer keeps only absolute http(s) destinations as links:
 * a relative href is dropped and an absolute file path becomes a sidebar preview
 * chip. So a reply cannot address the current origin by itself. This half closes
 * that gap without knowing the origin either: it rewrites the anchor to a
 * same-origin path (`/api/dsh-html-link/open?p=…`), which the browser resolves
 * against whatever entry the page was opened through — loopback, a LAN address or
 * a public tunnel domain — and marks it `target=_blank`.
 */
window.__ModuleLoader__.load({
  id: 'dsh-html-link',
  factory(require) {
    'use strict'

    /** Markdown destination prefix the reply is expected to write. */
    var SCHEME = 'dsh-html:'

    /** Authenticated host route; keep in sync with ROUTE in lib/index.js. */
    var ROUTE = '/api/dsh-html-link/open'

    /** Selector re-applied on every render, including streaming re-renders. */
    var SELECTOR = 'a[href^="dsh-html:"]'

    var title = typeof navigator === 'object' && /^zh/i.test(navigator.language ?? '')
      ? '在新标签页打开'
      : 'Open in a new tab'

    /**
     * Encode one absolute path the way the host route decodes it: base64url over
     * the UTF-8 bytes, so spaces and non-ASCII survive a Markdown destination.
     */
    function encodePath(path) {
      var bytes = new TextEncoder().encode(path)
      var binary = ''
      for (var index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index])
      return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
    }

    /**
     * Parse one `dsh-html:` destination.
     * @returns the absolute path, or undefined when the destination is unusable.
     */
    function decodeDestination(href) {
      var raw = href.slice(SCHEME.length)
      var body = raw.startsWith('//') ? raw.slice(2) : raw
      try {
        body = decodeURIComponent(body)
      } catch {
        return undefined
      }
      return body.startsWith('/') ? body : undefined
    }

    /** Rewrite one anchor in place; idempotent, so re-renders just re-apply it. */
    function decorate(anchor) {
      var href = anchor.getAttribute('href')
      if (href === null || href.startsWith(ROUTE)) return
      var path = decodeDestination(href)
      if (path === undefined) return
      anchor.setAttribute('href', ROUTE + '?p=' + encodePath(path))
      anchor.setAttribute('target', '_blank')
      anchor.setAttribute('rel', 'noopener noreferrer')
      anchor.setAttribute('title', title)
      anchor.setAttribute('data-dsh-html-path', path)
    }

    /** Decorate every matching anchor inside one subtree. */
    function scan(root) {
      if (root.nodeType !== 1) return
      if (root.matches(SELECTOR)) decorate(root)
      var nested = root.querySelectorAll(SELECTOR)
      for (var index = 0; index < nested.length; index += 1) decorate(nested[index])
    }

    function apply(ctx) {
      var observer = new MutationObserver(function (records) {
        for (var index = 0; index < records.length; index += 1) {
          var record = records[index]
          if (record.type === 'attributes') {
            decorate(record.target)
            continue
          }
          for (var child = 0; child < record.addedNodes.length; child += 1) scan(record.addedNodes[child])
        }
      })
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href'],
      })
      scan(document.body)
      ctx.effect(function () {
        return function () {
          observer.disconnect()
        }
      }, 'dsh-html-link: anchor rewrite')
    }

    return { apply: apply }
  },
})
