// node --test src/lib/legalContent.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cmsRowsToMarkdown, inlineParts, loadCmsLegal, loadSignupNotice } from './legalContent.js'

test('CMS rows become headed sections in the given order', () => {
  const rows = [
    { title: 'ABOUT THESE TERMS', body: 'First paragraph.\r\n\r\nSecond paragraph.' },
    { title: ' 1. DEFINITIONS ', body: '  "Brand" means a brand.  ' },
  ]
  assert.equal(
    cmsRowsToMarkdown(rows),
    '## ABOUT THESE TERMS\n\nFirst paragraph.\n\nSecond paragraph.\n\n## 1. DEFINITIONS\n\n"Brand" means a brand.',
  )
})

test('rows without a title are skipped and an empty body keeps just the heading', () => {
  assert.equal(cmsRowsToMarkdown([{ title: '', body: 'x' }, { title: 'CONTACT', body: null }, null]), '## CONTACT')
})

test('nothing usable gives an empty string, so the page uses its built-in copy', () => {
  for (const rows of [null, undefined, [], [{ title: '  ' }], 'x']) assert.equal(cmsRowsToMarkdown(rows), '')
})

function fakeClient(result, seen) {
  const q = {
    from(t) { seen.push(['from', t]); return q },
    select(c) { seen.push(['select', c]); return q },
    eq(k, v) { seen.push(['eq', k, v]); return q },
    order(k, o) { seen.push(['order', k, o.ascending]); return Promise.resolve(result) },
  }
  return q
}

test('loads active terms entries by sort order', async () => {
  const seen = []
  const text = await loadCmsLegal(fakeClient({ data: [{ title: 'A', body: 'b' }], error: null }, seen), 'terms')
  assert.equal(text, '## A\n\nb')
  assert.deepEqual(seen, [
    ['from', 'cms_content'], ['select', 'title, body'], ['eq', 'type', 'terms'], ['eq', 'active', true], ['order', 'sort_order', true],
  ])
})

test('errors, failures and other document types give an empty string', async () => {
  assert.equal(await loadCmsLegal(fakeClient({ data: null, error: { message: 'x' } }, []), 'terms'), '')
  const throwing = { from() { throw new Error('offline') } }
  assert.equal(await loadCmsLegal(throwing, 'terms'), '')
  const seen = []
  assert.equal(await loadCmsLegal(fakeClient({ data: [{ title: 'A' }] }, seen), 'privacy'), '')
  assert.equal(seen.length, 0)
})

test('upcoming Terms load from their own CMS type', async () => {
  const seen = []
  assert.equal(await loadCmsLegal(fakeClient({ data: [{ title: 'N', body: 'x' }], error: null }, seen), 'terms_next'), '## N\n\nx')
  assert.deepEqual(seen[2], ['eq', 'type', 'terms_next'])
})

test('bold parts are split out; unmatched markers stay as text', () => {
  assert.deepEqual(inlineParts('**1.1 Who we are.** Brandior is a marketplace.'), [
    { text: '1.1 Who we are.', bold: true }, { text: ' Brandior is a marketplace.', bold: false },
  ])
  assert.deepEqual(inlineParts('a **b** c **d**'), [
    { text: 'a ', bold: false }, { text: 'b', bold: true }, { text: ' c ', bold: false }, { text: 'd', bold: true },
  ])
  assert.deepEqual(inlineParts('no ** close'), [{ text: 'no ** close', bold: false }])
  assert.deepEqual(inlineParts(''), [])
})

test('sign-up notice is the first active entry, or empty', async () => {
  const seen = []
  assert.equal(await loadSignupNotice(fakeClient({ data: [{ title: 'n', body: ' **Read** this. ' }], error: null }, seen)), '**Read** this.')
  assert.deepEqual(seen[2], ['eq', 'type', 'signup_notice'])
  assert.equal(await loadSignupNotice(fakeClient({ data: [], error: null }, [])), '')
  assert.equal(await loadSignupNotice(fakeClient({ data: null, error: { message: 'x' } }, [])), '')
  assert.equal(await loadSignupNotice({ from() { throw new Error('offline') } }), '')
})
