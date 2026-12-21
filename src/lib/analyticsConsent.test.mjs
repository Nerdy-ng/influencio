// node --test src/lib/analyticsConsent.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CONSENT_KEY, loadAnalytics, readConsent, saveConsent } from './analyticsConsent.js'

function memStorage(init = {}) {
  const m = new Map(Object.entries(init))
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }
}
function fakeWindow() {
  const added = []
  return { added, document: { createElement: () => ({}), head: { appendChild: el => added.push(el) } } }
}

test('no choice yet means null; only accepted/declined are kept', () => {
  assert.equal(readConsent(memStorage()), null)
  assert.equal(readConsent(memStorage({ [CONSENT_KEY]: 'maybe' })), null)
  const s = memStorage()
  saveConsent(s, 'accepted'); assert.equal(readConsent(s), 'accepted')
  saveConsent(s, 'nonsense'); assert.equal(readConsent(s), 'accepted')
  saveConsent(s, 'declined'); assert.equal(readConsent(s), 'declined')
  assert.equal(readConsent({ getItem() { throw new Error('blocked') } }), null)
})

test('analytics never loads without acceptance', () => {
  for (const c of [null, 'declined', undefined, 'yes']) {
    const w = fakeWindow()
    assert.equal(loadAnalytics(w, c), false)
    assert.equal(w.added.length, 0)
    assert.equal(w.gtag, undefined)
  }
})

test('accepted loads the Google tag once', () => {
  const w = fakeWindow()
  assert.equal(loadAnalytics(w, 'accepted'), true)
  assert.equal(loadAnalytics(w, 'accepted'), true)
  assert.equal(w.added.length, 1)
  assert.match(w.added[0].src, /googletagmanager\.com\/gtag\/js\?id=G-/)
  assert.equal(w.dataLayer.length, 2)
})
