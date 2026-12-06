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
