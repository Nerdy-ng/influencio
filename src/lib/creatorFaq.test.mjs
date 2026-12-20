// node --test src/lib/creatorFaq.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { payoutFaqAnswer, withdrawalMinimumFromRows } from './creatorFaq.js'

const BASE = 'Payment is held securely when a brand books you. Once you deliver and the brand approves your work, your earnings are held for 7 days and then become available to withdraw to your bank account. If the brand doesn\u2019t respond within 3 days of delivery, your work is approved automatically. Your first withdrawal needs a quick identity check'

test('payout FAQ shows the live minimum withdrawal', () => {
  const rows = [
    { kind: 'collab', amount: 20000, since: '2026-12-20' },
    { kind: 'withdrawal', amount: 5000, since: '2026-12-01' },
  ]
  assert.equal(payoutFaqAnswer(rows), `${BASE}, and the minimum withdrawal is ₦5,000.`)
  assert.equal(payoutFaqAnswer([{ kind: 'withdrawal', amount: '12500.00' }]), `${BASE}, and the minimum withdrawal is ₦12,500.`)
})

test('payout FAQ drops the minimum clause when there is no usable withdrawal row', () => {
  for (const rows of [null, undefined, [], [{ kind: 'collab', amount: 20000 }], [{ kind: 'withdrawal', amount: null }], [{ kind: 'withdrawal', amount: 'x' }], [{ kind: 'withdrawal', amount: 0 }]]) {
    assert.equal(payoutFaqAnswer(rows), `${BASE}.`)
  }
  assert.equal(withdrawalMinimumFromRows({ kind: 'withdrawal', amount: 5000 }), null)
})

test('payout FAQ keeps 7 days and 3 days and has no long dashes', () => {
  for (const s of [payoutFaqAnswer([{ kind: 'withdrawal', amount: 5000 }]), payoutFaqAnswer(null)]) {
    assert.match(s, /held for 7 days/)
    assert.match(s, /within 3 days of delivery/)
    assert.doesNotMatch(s, /[—–]/)
  }
})
