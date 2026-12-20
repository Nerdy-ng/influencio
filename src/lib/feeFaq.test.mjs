// node --test src/lib/feeFaq.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { feeFaqAnswer, FEE_FAQ_FALLBACK } from './feeFormat.js'

test('creator FAQ shows live percent rates', () => {
  assert.equal(
    feeFaqAnswer({ brand_type: 'percent', brand_value: '5.00', creator_type: 'percent', creator_value: '5.00' }),
    'Yes, creating a profile is completely free. When you complete a paid collab, Brandior keeps 5% of your price as its service fee. Brands pay a separate 5% service fee on top, so it never comes out of your earnings.'
  )
})

test('creator FAQ shows fixed rates in naira', () => {
  const a = feeFaqAnswer({ brand_type: 'fixed', brand_value: 2000, creator_type: 'percent', creator_value: 7.5 })
  assert.match(a, /keeps 7\.5% of your price/)
  assert.match(a, /separate ₦2,000 service fee/)
})

test('creator FAQ falls back with no number when rates are missing or odd', () => {
  assert.equal(feeFaqAnswer(null), FEE_FAQ_FALLBACK)
  assert.equal(feeFaqAnswer({}), FEE_FAQ_FALLBACK)
  assert.equal(feeFaqAnswer({ brand_type: 'percent', brand_value: null, creator_type: 'percent', creator_value: 5 }), FEE_FAQ_FALLBACK)
  assert.equal(feeFaqAnswer({ brand_type: 'other', brand_value: 5, creator_type: 'percent', creator_value: 5 }), FEE_FAQ_FALLBACK)
  assert.doesNotMatch(FEE_FAQ_FALLBACK, /\d/)
})

test('creator FAQ wording has no long dashes', () => {
  for (const s of [FEE_FAQ_FALLBACK, feeFaqAnswer({ brand_type: 'percent', brand_value: 5, creator_type: 'percent', creator_value: 5 })]) {
    assert.doesNotMatch(s, /[—–]/)
  }
})
