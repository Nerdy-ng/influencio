// node --test src/lib/nameMatch.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nameWords, compareNames, latestVerifiedName } from './nameMatch.js'

test('name words: case, spacing, punctuation, accents and titles ignored', () => {
  assert.deepEqual(nameWords('  OKAFOR-Obi,   ada  '), ['okafor', 'obi', 'ada'])
  assert.deepEqual(nameWords('Ọ̀kàfọ̀r Adé'), ['okafor', 'ade'])
  assert.deepEqual(nameWords('Mr. John  Doe'), ['john', 'doe'])
  assert.deepEqual(nameWords(null), [])
})

test('same: case / spacing / order-insensitive', () => {
  assert.equal(compareNames('ADA OKAFOR', 'Ada Okafor'), 'same')
  assert.equal(compareNames('OKAFOR ADA', 'Ada  Okafor'), 'same')
  assert.equal(compareNames('Okafor, Ada', 'ada okafor'), 'same')
})

test('similar: middle name or initials on one side', () => {
  assert.equal(compareNames('OKAFOR ADA CHIOMA', 'Ada Okafor'), 'similar')
  assert.equal(compareNames('Ada Okafor', 'OKAFOR ADA CHIOMA'), 'similar')
  assert.equal(compareNames('OKAFOR A. CHIOMA', 'Ada Chioma Okafor'), 'similar')
  assert.equal(compareNames('OKAFOR ADA C', 'Ada Okafor'), 'similar')
})

test('different: a name on each side has no match', () => {
  assert.equal(compareNames('BELLO MUSA', 'Ada Okafor'), 'different')
  assert.equal(compareNames('OKAFOR NGOZI', 'Ada Okafor'), 'different')       // same surname, other first name
  assert.equal(compareNames('ADA OKAFOR', 'Ada Okoro'), 'different')
  assert.equal(compareNames('SHOPRITE VENTURES LTD', 'Ada Okafor'), 'different')
})

test('unknown when a name is missing', () => {
  assert.equal(compareNames('', 'Ada Okafor'), 'unknown')
  assert.equal(compareNames('ADA OKAFOR', null), 'unknown')
  assert.equal(compareNames('...', 'Ada'), 'unknown')
})

test('latest verified name from identity_verifications rows', () => {
  const rows = [
    { status: 'failed', verified_first_name: null, verified_last_name: null, verified_at: null },
    { status: 'verified', verified_first_name: 'Ada', verified_last_name: 'Okafor', verified_at: '2026-12-01T10:00:00Z' },
    { status: 'verified', verified_first_name: ' Ada ', verified_last_name: 'Okafor-Obi', verified_at: '2026-12-10T10:00:00Z' },
    { status: 'verified', verified_first_name: '', verified_last_name: '', verified_at: '2026-12-20T10:00:00Z' },
  ]
  assert.equal(latestVerifiedName(rows), 'Ada Okafor-Obi')
  assert.equal(latestVerifiedName([{ status: 'failed', verified_first_name: 'X', verified_last_name: 'Y' }]), null)
  assert.equal(latestVerifiedName([]), null)
  assert.equal(latestVerifiedName(undefined), null)
})
