// node --test src/lib/jobHire.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hireState, hireNote, customOfferPath, hireErrorMessage } from './jobHire.js'

test('hire state: the pitch price, no price, or below the minimum', () => {
  assert.deepEqual(hireState({ rate: 50000 }, 20000), { kind: 'ok', rate: 50000 })
  assert.deepEqual(hireState({ rate: '50000' }, 20000), { kind: 'ok', rate: 50000 })
  assert.deepEqual(hireState({ rate: 20000 }, 20000), { kind: 'ok', rate: 20000 })
  assert.deepEqual(hireState({ rate: 0 }, 20000), { kind: 'no_price' })
  assert.deepEqual(hireState({ rate: null }, 20000), { kind: 'no_price' })
  assert.deepEqual(hireState({}, 20000), { kind: 'no_price' })
  assert.deepEqual(hireState(null, 20000), { kind: 'no_price' })
  assert.deepEqual(hireState({ rate: 15000 }, 20000), { kind: 'below_minimum', rate: 15000, minimum: 20000 })
  assert.deepEqual(hireState({ rate: 15000 }, undefined), { kind: 'ok', rate: 15000 }, 'no minimum known: the server decides')
})

test('hire note wording', () => {
  assert.match(hireNote({ kind: 'ok', rate: 50000 }, 'Ada'), /^You pay the price Ada applied with, plus the service fee\./)
  assert.match(hireNote({ kind: 'no_price' }, 'Ada'), /custom offer/)
  assert.equal(hireNote({ kind: 'below_minimum', rate: 15000, minimum: 20000 }, 'Ada'),
    "This pitch's price is below the minimum of ₦20,000, so it can't be hired. Ask Ada for a new offer.")
})

test('custom offer link goes to Messages with the creator selected', () => {
  assert.equal(customOfferPath('c-1', 'job-1'), '/brand-dashboard?tab=messages&to=c-1&campaign=job-1')
  assert.equal(customOfferPath('c-1'), '/brand-dashboard?tab=messages&to=c-1')
})

test('refusal message: the server wording, read from the error body when needed', async () => {
  assert.equal(await hireErrorMessage({ ok: false, message: 'A' }, null), 'A')
  const error = { context: { json: async () => ({ ok: false, error: 'below_minimum', message: 'Too low' }) } }
  assert.equal(await hireErrorMessage(null, error), 'Too low')
  const hired = { context: { json: async () => ({ ok: false, error: 'application_already_hired' }) } }
  assert.equal(await hireErrorMessage(null, hired), 'This creator has already been hired for this campaign.')
  const broken = { context: { json: async () => { throw new Error('x') } } }
  assert.equal(await hireErrorMessage(null, broken), 'Could not hire this creator. Please try again.')
})
