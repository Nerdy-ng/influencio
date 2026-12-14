// node --test src/lib/fees.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatFeeRate } from './feeFormat.js'

test('fee rate labels', () => {
  assert.equal(formatFeeRate({ type: 'percent', value: 10 }), '10%')
  assert.equal(formatFeeRate({ type: 'percent', value: '10.00' }), '10%')
  assert.equal(formatFeeRate({ type: 'percent', value: 7.5 }), '7.5%')
  assert.equal(formatFeeRate({ type: 'fixed', value: 2000 }), '₦2,000')
  assert.equal(formatFeeRate(null), '')
})

import { serviceFeeFor, allInPrice } from './feeFormat.js'
test('service fee display matches the server rounding (round half away from zero)', () => {
  const p10 = { type: 'percent', value: '10.00' }
  assert.equal(serviceFeeFor(35000, p10), 3500)
  assert.equal(allInPrice(35000, p10), 38500)
  assert.equal(serviceFeeFor(20005, p10), 2001)                 // 2000.5 -> 2001
  assert.equal(serviceFeeFor(33333, { type: 'percent', value: 7.5 }), 2500)   // 2499.975 -> 2500
  assert.equal(serviceFeeFor(10, { type: 'percent', value: 0.05 }), 0)
  assert.equal(serviceFeeFor(50000, { type: 'fixed', value: 2000 }), 2000)
  assert.equal(serviceFeeFor(0, p10), 0)
  assert.equal(allInPrice(35000, null), 35000)                   // rate unknown -> creator price
})
