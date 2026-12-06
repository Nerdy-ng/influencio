// node --test src/lib/rubiesCheckout.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHECKOUT_SCRIPTS, checkoutScriptFor, checkoutParams, checkoutOutcome, openRubiesCheckout } from './rubiesCheckout.js'

// inline block as documented for POST /{stage}/baas-card-payment/initiate
const INLINE = {
  merchant_code: 'MX12345', pay_item_id: 'Default_Payable_MX12345', pay_item_name: 'Brandior', txn_ref: 'ISW-TXN-1',
  amount: '3500000', currency: '566', mode: 'LIVE', cust_email: 'brand@example.com', cust_name: 'Brand', cust_id: 'b1',
  site_redirect_url: 'https://app.brandior.africa/collab/review',
}

test('script chosen by inline.mode: LIVE → newwebpay inline-checkout.js, TEST → sandbox', () => {
  assert.equal(checkoutScriptFor('LIVE'), 'https://newwebpay.interswitchng.com/inline-checkout.js')
  assert.equal(checkoutScriptFor('live'), CHECKOUT_SCRIPTS.LIVE)
  assert.equal(checkoutScriptFor('TEST'), 'https://newwebpay-sandbox.interswitchng.com/inline-checkout.js')
  assert.equal(checkoutScriptFor(undefined), CHECKOUT_SCRIPTS.LIVE)
  assert.ok(!Object.values(CHECKOUT_SCRIPTS).some(u => u.includes('collections/javascript/plugin.js')))
})

test('inline block passed unchanged (documented snake_case fields, amount in kobo)', () => {
  const p = checkoutParams(INLINE, 'https://fallback.example')
  assert.deepEqual(p, INLINE)
  assert.notEqual(p, INLINE)   // a copy, Rubies' object is not mutated
})

test('site_redirect_url filled only when Rubies leaves it out (Interswitch requires it)', () => {
  const { site_redirect_url, ...noRedirect } = INLINE
  assert.equal(checkoutParams(noRedirect, 'https://app.brandior.africa/x').site_redirect_url, 'https://app.brandior.africa/x')
  assert.equal(checkoutParams({ ...INLINE, site_redirect_url: '' }, 'https://f').site_redirect_url, 'https://f')
  assert.equal(checkoutParams(INLINE, 'https://f').site_redirect_url, site_redirect_url)
})

test('missing inline block is a setup error', () => {
  assert.throws(() => checkoutParams(undefined, 'x'))
  assert.throws(() => checkoutParams(null, 'x'))
})

test('checkout outcome from onComplete', () => {
  assert.equal(checkoutOutcome({ resp: '00', desc: 'Approved' }), 'approved')
  assert.equal(checkoutOutcome({ resp: 'Z6', desc: 'Customer cancelled' }), 'not_completed')
  assert.equal(checkoutOutcome({}), 'unknown')
  assert.equal(checkoutOutcome(undefined), 'unknown')
})

test('openRubiesCheckout loads inline-checkout.js and calls webpayCheckout with the inline block + onComplete', async () => {
  const appended = []
  globalThis.window = { location: { href: 'https://app.brandior.africa/collab/review' } }
  globalThis.document = {
    getElementById: () => null,
    createElement: () => ({ set src(v) { this._src = v }, get src() { return this._src } }),
    head: { appendChild: (s) => { appended.push(s.src); window.webpayCheckout = (params) => { window.lastParams = params }; s.onload() } },
  }
  let completed = null
  await openRubiesCheckout(INLINE, (r) => { completed = r })
  assert.deepEqual(appended, ['https://newwebpay.interswitchng.com/inline-checkout.js'])
  const { onComplete, ...sent } = window.lastParams
  assert.deepEqual(sent, INLINE)
  onComplete({ resp: '00' })
  assert.deepEqual(completed, { resp: '00' })
  delete globalThis.window; delete globalThis.document
})
