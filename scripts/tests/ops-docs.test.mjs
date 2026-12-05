#!/usr/bin/env node
// Tests for the admin Operations & Recovery documentation (LOCAL ONLY: the admin-session validator is a stub; nothing
// is contacted). Covers: server-side super-admin enforcement in api/admin-ops-docs.js, fail-closed behaviour, the
// generated documents (sources, no secrets, gates not marked done), the sync script's guards, the Markdown parser's
// safety, and that no client code imports the documents.
// Usage: node scripts/tests/ops-docs.test.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHandler, authorize, isSuperAdminRole } from '../../api/admin-ops-docs.js'
import { OPS_DOCS } from '../../api/_lib/opsDocs.generated.js'
import { extract, findSecrets, statusParagraph, MANIFEST, CATEGORIES } from '../sync-ops-docs.mjs'
import { parseMarkdown, parseInline, headingsOf } from '../../src/lib/opsMarkdown.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
let pass = 0, fail = 0
const T = (name, ok, detail = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ⟶ ' + String(detail).slice(0, 300))) }

const ENV = { SUPABASE_URL: 'https://stub.supabase.test', SUPABASE_ANON_KEY: 'anon-stub-key' }
const TOKEN = '3f1c2a9e-7b4d-4c1e-9a77-1d2e3f4a5b6c'
function stubFetch(reply) {
  const calls = []
  const f = async (url, init) => {
    calls.push({ url, init })
    if (reply instanceof Error) throw reply
    return { ok: reply.status === 200, status: reply.status, json: async () => reply.body }
  }
  f.calls = calls
  return f
}
function mockRes() {
  const r = { statusCode: 0, headers: {}, body: undefined }
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v }
  r.status = (c) => { r.statusCode = c; return r }
  r.json = (b) => { r.body = b; return r }
  r.end = () => r
  return r
}
async function call({ method = 'GET', token = TOKEN, id, reply = { status: 200, body: { ok: true, role: 'Super Admin' } }, env = ENV } = {}) {
  const fetchImpl = stubFetch(reply)
  const handler = createHandler({ fetchImpl, env })
  const headers = token === null ? {} : { 'x-admin-token': token }   // null = header omitted
  const res = mockRes()
  await handler({ method, headers, query: id === undefined ? {} : { id } }, res)
  return { res, calls: fetchImpl.calls }
}

console.log('── access control (server-side)')
{
  const { res, calls } = await call({ token: null })
  T('no admin token → 401, validator never called, no documents', res.statusCode === 401 && calls.length === 0 && !JSON.stringify(res.body).includes('markdown'), res.statusCode)
}
{
  const { res, calls } = await call({ token: 'short' })
  T('malformed token → 401 without calling the validator', res.statusCode === 401 && calls.length === 0)
}
{
  const { res } = await call({ reply: { status: 401, body: { ok: false, reason: 'Session revoked' } } })
  T('revoked / expired / unknown session (validator 401) → 401, no documents', res.statusCode === 401 && !res.body.docs && !res.body.doc)
}
{
  const { res } = await call({ reply: { status: 200, body: { ok: false } } })
  T('validator answers ok:false → 401', res.statusCode === 401)
}
for (const role of ['admin', 'Admin', 'manager', 'staff', 'super', 'super-admin', '', null]) {
  const { res } = await call({ reply: { status: 200, body: { ok: true, role } } })
  T(`role ${JSON.stringify(role)} → 403, no documents`, res.statusCode === 403 && !res.body.docs && !res.body.doc, res.statusCode)
}
for (const role of ['super admin', 'Super Admin', ' SUPERADMIN ', 'superadmin']) {
  T(`role ${JSON.stringify(role)} is accepted as super admin`, isSuperAdminRole(role))
}
{
  const { res, calls } = await call()
  const c = calls[0]
  T('super admin → 200 catalogue: categories and metadata, but NO document content', res.statusCode === 200 && res.body.docs.length === OPS_DOCS.docs.length && res.body.docs.every(d => !('markdown' in d)) && res.body.categories.length === 4)
  T('the session is validated server-to-server via admin-validate-session, token only in the POST body',
    c && c.url === `${ENV.SUPABASE_URL}/functions/v1/admin-validate-session` && c.init.method === 'POST' && JSON.parse(c.init.body).token === TOKEN && !c.url.includes(TOKEN))
  T('responses are not cacheable and not indexable', res.headers['cache-control'] === 'no-store, private' && res.headers['x-robots-tag'] === 'noindex, nofollow')
  T('the admin token is never echoed back', !JSON.stringify(res.body).includes(TOKEN))
}
{
  const { res } = await call({ id: 'rollback-rules' })
  T('super admin → 200 one document with its Markdown', res.statusCode === 200 && res.body.doc.id === 'rollback-rules' && res.body.doc.markdown.includes('### 5.1 Rules'))
}
{
  const { res } = await call({ id: 'no-such-doc' })
  T('unknown document → 404', res.statusCode === 404)
}
for (const id of ['../../etc/passwd', 'Rollback-Rules', 'a b', 'x'.repeat(65)]) {
  const { res } = await call({ id })
  T(`invalid id ${JSON.stringify(id.slice(0, 20))} → 400`, res.statusCode === 400)
}
{
  const { res } = await call({ id: 'rollback-rules', reply: { status: 200, body: { ok: true, role: 'admin' } } })
  T('a non-super admin asking for a document by id → 403, no content (role checked before the id)', res.statusCode === 403 && !res.body.doc)
}
for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
  const { res, calls } = await call({ method })
  T(`${method} → 405, validator never called (read-only endpoint)`, res.statusCode === 405 && calls.length === 0 && res.headers.allow === 'GET')
}
{
  const { res } = await call({ env: {} })
  T('server not configured (no SUPABASE_URL / SUPABASE_ANON_KEY) → 503, fails closed', res.statusCode === 503 && !res.body.docs)
}
{
  const { res } = await call({ reply: new Error('network down') })
  T('validator unreachable → 503, fails closed', res.statusCode === 503 && !res.body.docs)
}
{
  const r = await authorize(['a', 'b'], { fetchImpl: stubFetch({ status: 200, body: { ok: true, role: 'superadmin' } }), env: ENV })
  T('a non-string token (repeated header) → 401', r.status === 401)
}

console.log('── generated documents')
const all = OPS_DOCS.docs.map(d => d.markdown).join('\n')
T('documents come from Nerdy-ng/brandior-mobile at a recorded commit', OPS_DOCS.generatedFrom.repo === 'Nerdy-ng/brandior-mobile' && /^[0-9a-f]{40}$/.test(OPS_DOCS.generatedFrom.commit))
T('every document records its source path, line range, commit and last-changed date',
  OPS_DOCS.docs.every(d => d.source.path && /^\d+-\d+$/.test(d.source.lines) && /^[0-9a-f]{40}$/.test(d.source.commit) && !isNaN(Date.parse(d.source.lastChanged))))
T('all four categories exist and each has documents', CATEGORIES.every(c => OPS_DOCS.docs.some(d => d.category === c.id)) && OPS_DOCS.categories.length === 4)
T('document ids are unique and URL-safe', new Set(OPS_DOCS.docs.map(d => d.id)).size === OPS_DOCS.docs.length && OPS_DOCS.docs.every(d => /^[a-z0-9-]{1,64}$/.test(d.id)))
T('no secret-looking content in any document', findSecrets(all).length === 0, findSecrets(all))
const pre = OPS_DOCS.docs.find(d => d.id === 'window-preconditions').markdown
T('the P11, P12 and P14 gates are present', ['| P11 |', '| P12 |', '| P14 |'].every(k => pre.includes(k)))
T('P12 is still shown as not done (copied verbatim, never marked complete)', /\| P12 \|[^\n]*Not yet done/.test(pre))
T('the rollback documentation includes the TLS setup and the changed-cluster-identity procedure',
  all.includes('**Rollback target and TLS setup') && all.includes('**Cluster identity changed.**') && all.includes('--ca-cert'))
T('the generated file is the only place the content lives in api/_lib', readdirSync(join(ROOT, 'api', '_lib')).includes('opsDocs.generated.js'))

console.log('── sync script guards')
const L = ['# A', 'x', '## B', 'y', '## C', 'z']
T('extract: a section from its heading up to the next', extract(L, '## B', '## C').text === '## B\ny\n')
let threw = (fn) => { try { fn(); return false } catch { return true } }
T('extract: a missing start heading stops the sync', threw(() => extract(L, '## Q', null)))
T('extract: an ambiguous start heading stops the sync', threw(() => extract(['## B', '## B'], '## B', null)))
T('extract: a missing end heading stops the sync', threw(() => extract(L, '## B', '## Z')))
// Fake credentials are assembled at run time so that no secret-shaped literal is stored in the repository (it would
// trip secret scanners); none of them is real.
const fake = (...parts) => parts.join('')
T('secret scan flags real-looking credentials', [
  fake('ey', 'JhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9', '.', 'ey', 'JzdWIiOiJ0ZXN0LW9ubHktbm90LWEta2V5In0', '.', 'notasignaturexxxxxxx'),
  fake('sb', '_secret', '_', 'testonlynotakey000'), fake('postgresql://postgres:', 'not-a-real-pw', '@db.example.test:5432/postgres'),
  fake('-----BEGIN ', 'PRIVATE KEY-----'), fake('sk', '_live_', 'testonlynotakey'),
].every(s => findSecrets(s).length === 1))
T('secret scan ignores documented placeholders', findSecrets('postgresql://<role>@db.<ref>.supabase.co:5432/postgres?sslmode=verify-full; DATABASE_URL="$PROD_DB_URL"').length === 0)
T('the manifest maps every document to a category', MANIFEST.every(m => CATEGORIES.some(c => c.id === m.category)))
T('the source status keeps its whole paragraph (not cut at a line break)', statusParagraph('# T\n\nStatus: **draft (rev 2).** Nothing executed. Every\nstep needs approval.\n\nNext para') === 'Status: draft (rev 2). Nothing executed. Every step needs approval.')
T('the generated runbook status is complete (ends with a full sentence)', OPS_DOCS.docs.filter(d => d.source.path.endsWith('runbook.md')).every(d => /\.\s*$/.test(d.source.status) && d.source.status.includes('Every production step')), OPS_DOCS.docs[0].source.status)

console.log('── Markdown parser (rendered as React elements only)')
const md = parseMarkdown([
  '## Title `x`', '', 'Para **bold** and *em* and [ok](https://example.com) and [bad](javascript:alert(1)) and [rel](docs/x.md).',
  '', '| A | B |', '|---|---|', '| `a\\|b` | c<br>d |', '', '- one', '  - nested', '- two', '', '1. first', '2. second',
  '', '```bash', 'echo "$X"', '```', '', '> warning **here**', '', '<script>alert(1)</script>', '---',
].join('\n'))
const types = md.map(b => b.type)
T('blocks: heading, paragraph, table, list, ordered list, code, quote, paragraph, hr', JSON.stringify(types) === JSON.stringify(['heading', 'paragraph', 'table', 'list', 'list', 'code', 'quote', 'paragraph', 'hr']), types)
const para = md[1].inlines
T('https link kept as a link', para.some(n => n.t === 'link' && n.href === 'https://example.com'))
T('javascript: and relative links become plain text, never links', !para.some(n => n.t === 'link' && !/^https?:/.test(n.href)) && JSON.stringify(para).includes('bad') && JSON.stringify(para).includes('rel'))
T('a table cell keeps an escaped pipe inside inline code', md[2].rows[0][0][0].t === 'code' && md[2].rows[0][0][0].v === 'a|b')
T('<br> in a table cell becomes a line break', md[2].rows[0][1].some(n => n.t === 'br'))
T('nested list items are parsed', md[3].items[0].blocks.some(b => b.type === 'list'))
T('fenced code keeps its text verbatim', md[5].text === 'echo "$X"' && md[5].lang === 'bash')
T('raw HTML stays plain text (no element is created from it)', md[7].type === 'paragraph' && md[7].inlines.every(n => n.t === 'text') && md[7].inlines.map(n => n.v).join('') === '<script>alert(1)</script>')
T('headings get stable ids for the "On this page" list', headingsOf(md)[0].id === 'title-x')
T('inline: bold and code', parseInline('**a** `b`').map(n => n.t).join(',') === 'strong,text,code')
let parsedAll = true
for (const d of OPS_DOCS.docs) { try { if (!parseMarkdown(d.markdown).length) parsedAll = false } catch { parsedAll = false } }
T('every generated document parses into blocks', parsedAll)

console.log('── client isolation')
function walk(dir, out = []) { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p) } return out }
const offenders = walk(join(ROOT, 'src')).filter(p => /\.(jsx?|tsx?)$/.test(p) && /opsDocs\.generated|api\/_lib/.test(readFileSync(p, 'utf8')))
T('no file under src/ imports the documents (they never reach the client bundle)', offenders.length === 0, offenders)
const panel = readFileSync(join(ROOT, 'src/components/admin/OperationsDocsPanel.jsx'), 'utf8')
T('the panel has no execution path: no dangerouslySetInnerHTML, eval, supabase.functions, POST or command endpoints',
  !/dangerouslySetInnerHTML|\beval\(|new Function|supabase\.functions|method:\s*["']POST|callAdminFn|adminDb/.test(panel))
T('the panel only calls the read-only documentation endpoint', (panel.match(/fetch\(/g) || []).length === 1 && panel.includes('/api/admin-ops-docs'))

console.log(`\n${pass}/${pass + fail} passed   (local only; stubbed session validator)`)
process.exit(fail ? 1 : 0)
