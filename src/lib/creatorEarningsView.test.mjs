// Unit tests for the creator earnings view logic. Run: node --test src/lib/creatorEarningsView.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { earningsCards, buildEarningsRows } from './creatorEarningsView.js'

const summary = {
  ok: true, wip: 20000, in_review: 27000, available: 18000, withdrawn: 5000,
  items: [
    { collab_id: 'c-wip', amount: 20000, bucket: 'wip', available_at: null },
    { collab_id: 'c-rev', amount: 27000, bucket: 'in-review', available_at: '2026-12-11T00:00:00Z' },
    { collab_id: 'c-av', amount: 18000, bucket: 'available', available_at: '2026-12-01T00:00:00Z' },
  ],
}
const collabs = [
  { id: 'c-wip', content_type: 'UGC', created_at: '2026-12-03T00:00:00Z', brand: { company_name: 'Acme' } },
  { id: 'c-rev', content_type: 'Reel', created_at: '2026-12-02T00:00:00Z', brand: { full_name: 'Bola' } },
  { id: 'c-av', content_type: null, created_at: '2026-11-20T00:00:00Z', brand: null },
]

test('Transactions page cards come from the server summary (WIP / In Review / Available / Withdrawn)', () => {
  assert.deepEqual(earningsCards(summary).transactionsPage, { wip: 20000, inReview: 27000, available: 18000, withdrawn: 5000 })
})

test('dashboard: Locked Earnings = Work in Progress + In Review', () => {
  assert.deepEqual(earningsCards(summary).dashboard, { locked: 47000, available: 18000, withdrawn: 5000 })
})

test('missing summary → all zero', () => {
  assert.deepEqual(earningsCards(null).transactionsPage, { wip: 0, inReview: 0, available: 0, withdrawn: 0 })
})

test('earning rows keep the server category', () => {
  const rows = buildEarningsRows({ summary, collabs, payouts: [] })
  assert.deepEqual(rows.map(r => [r.desc, r.status, r.amount]).sort(), [
    ['Collab — Brand', 'available', 18000],
    ['Reel — Bola', 'in-review', 27000],
    ['UGC — Acme', 'wip', 20000],
  ].sort())
})

test('only Rubies-confirmed payouts are listed as withdrawn; pending and failed never are', () => {
  const payouts = [
    { id: 'p1', amount: 5000, status: 'completed', destination: 'GTB', created_at: '2026-12-04T00:00:00Z' },
    { id: 'p2', amount: 7000, status: 'pending', destination: 'GTB', created_at: '2026-12-04T00:00:00Z' },
    { id: 'p3', amount: 9000, status: 'failed', destination: 'GTB', created_at: '2026-12-04T00:00:00Z' },
  ]
  const withdrawn = buildEarningsRows({ summary, collabs, payouts }).filter(r => r.status === 'withdrawn')
  assert.equal(withdrawn.length, 1)
  assert.equal(withdrawn[0].amount, 5000)
})
