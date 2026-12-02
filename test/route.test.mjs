import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decodePathParam, MAX_BYTES, ROUTE } from '../lib/index.js'

/** The encoder the client half implements (base64url over UTF-8 bytes). */
function encodePath(path) {
  return Buffer.from(path, 'utf8').toString('base64url')
}

test('route path stays below the authenticated /api channel', () => {
  assert.match(ROUTE, /^\/api\//)
})

test('round-trips plain, spaced and non-ASCII absolute paths', () => {
  for (const path of ['/tmp/a.html', '/data/dev/报告 一.html', '/tmp/emoji-🎉.htm']) {
    assert.equal(decodePathParam(encodePath(path)), path)
  }
})

test('rejects missing, empty and non-base64url values', () => {
  for (const value of [null, '', 'a b', 'not+url', '../etc/passwd', 'a/b']) {
    assert.equal(decodePathParam(value), undefined)
  }
})

test('cap is a positive byte count', () => {
  assert.ok(Number.isSafeInteger(MAX_BYTES) && MAX_BYTES > 0)
})
