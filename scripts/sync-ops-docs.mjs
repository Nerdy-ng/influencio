#!/usr/bin/env node
// Builds api/_lib/opsDocs.generated.js: the Operations & Recovery documentation shown to super admins in the admin
// panel (src/components/admin/OperationsDocsPanel.jsx, served only by api/admin-ops-docs.js after a server-side role
// check). The SOURCE OF TRUTH stays in the backend repository (Nerdy-ng/brandior-mobile): this script copies named
// sections of its Markdown files at an exact git commit, records that commit and the file's last-change date, and
// refuses to write anything that looks like a credential. It never edits the source, and nothing here is executable.
//
// Usage:
//   node scripts/sync-ops-docs.mjs --source <path to a brandior-mobile checkout> --ref <branch, tag or commit>
// Example (runbook from PR #8 while it is open; re-run from main once merged):
//   node scripts/sync-ops-docs.mjs --source ../brandior-mobile --ref origin/fix/phase-a-rollback-hardening
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = join(HERE, '..', 'api', '_lib', 'opsDocs.generated.js')
const SOURCE_REPO = 'Nerdy-ng/brandior-mobile'
const RUNBOOK = 'docs/production-deployment-runbook.md'
const ROLLBACK_TESTS = 'supabase/tests/rollback/README.md'

export const CATEGORIES = [
  { id: 'backup-recovery', title: 'Backup & Recovery',
    summary: 'Function backups, integrity verification, restore prerequisites and procedures, and recovery by state.' },
  { id: 'database-rollback', title: 'Database Rollback',
    summary: 'Rollback rules, target project and cluster identity verification, TLS and CA certificate requirements, operator confirmation, and the changed-identity procedure.' },
  { id: 'staging-testing', title: 'Staging & Testing',
    summary: 'The staging restore check, restore-plan validation, test evidence and the local rollback test suites.' },
  { id: 'production-runbook', title: 'Production Runbook',
    summary: 'Production facts, window preconditions (including P11, P12 and P14), the window itself, related operations and the external prerequisites tracker.' },
]

// Each document is an exact slice of a source file: from the line that starts with `start` (included) up to the first
// later line that starts with `end` (excluded; end of file when null). Both must match exactly once, or the sync stops.
export const MANIFEST = [
  { id: 'function-backups', category: 'backup-recovery', title: 'Durable function backups, integrity and restore',
    file: RUNBOOK, start: '## 13. Rollback artefacts', end: '**Staging restore check (P12' },
  { id: 'recovery-by-state', category: 'backup-recovery', title: 'Recovery by state (state table)',
    file: RUNBOOK, start: '### 5.2 State table', end: '### 5.2a ' },
  { id: 'recovery-special-cases', category: 'backup-recovery', title: 'Refusals, migration history and special recovery cases',
    file: RUNBOOK, start: '### 5.3 ', end: '## 6. ' },
  { id: 'rollback-rules', category: 'database-rollback', title: 'Rollback rules, target verification, TLS and changed cluster identity',
    file: RUNBOOK, start: '### 5.1 Rules', end: '### 5.2 State table' },
  { id: 'phase-b-only-rollback', category: 'database-rollback', title: 'Phase B-only rollback',
    file: RUNBOOK, start: '### 5.2a ', end: '### 5.3 ' },
  { id: 'rollback-supported-states', category: 'database-rollback', title: 'Rollback scripts: supported states',
    file: RUNBOOK, start: '## 7. ', end: '## 8. ' },
  { id: 'staging-restore-check', category: 'staging-testing', title: 'Staging restore check (P12)',
    file: RUNBOOK, start: '**Staging restore check (P12', end: '## 14. ' },
  { id: 'test-evidence', category: 'staging-testing', title: 'Test evidence and limits',
    file: RUNBOOK, start: '## 14. ', end: null },
  { id: 'rollback-test-suites', category: 'staging-testing', title: 'Rollback test suites (local only)',
    file: ROLLBACK_TESTS, start: '# Rollback tests', end: null },
  { id: 'runbook-overview', category: 'production-runbook', title: 'Runbook status, production facts and scope',
    file: RUNBOOK, start: '# Brandior payment architecture', end: '## 3. ' },
  { id: 'window-preconditions', category: 'production-runbook', title: 'Conditions before opening the window (P1–P14)',
    file: RUNBOOK, start: '## 3. ', end: '## 4. ' },
  { id: 'the-window', category: 'production-runbook', title: 'The window: pre-checks, deployment steps and smoke tests',
    file: RUNBOOK, start: '## 4. ', end: '## 5. ' },
  { id: 'rubies-validation', category: 'production-runbook', title: 'Rubies webhook and payout validation (first real events)',
    file: RUNBOOK, start: '## 6. ', end: '## 7. ' },
  { id: 'related-operations', category: 'production-runbook', title: 'Related operations: ₦50,000 cleanup, IdentifyOrg sandbox, website PR #11, mobile 1.1.0',
    file: RUNBOOK, start: '## 8. ', end: '## 12. ' },
  { id: 'external-prerequisites', category: 'production-runbook', title: 'External prerequisites tracker',
    file: RUNBOOK, start: '## 12. ', end: '## 13. ' },
]

// Anything that looks like a credential stops the sync (nothing is written).
export const SECRET_PATTERNS = [
  [/eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, 'JSON Web Token'],
  [/\bsb_(secret|publishable)_[A-Za-z0-9_-]{10,}/, 'Supabase API key'],
  [/\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{10,}/, 'payment provider key'],
  [/\bre_[A-Za-z0-9]{20,}/, 'Resend API key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/postgres(?:ql)?:\/\/[^\s:@/<>]+:(?!<)[^\s@<>]{4,}@/, 'database URL with a password'],
  [/\b(io_live|io_test)_[A-Za-z0-9]{8,}/, 'IdentifyOrg key'],
]

export function findSecrets(text) {
  return SECRET_PATTERNS.filter(([re]) => re.test(text)).map(([, name]) => name)
}

export function extract(lines, start, end) {
  const starts = lines.map((l, i) => (l.startsWith(start) ? i : -1)).filter(i => i >= 0)
  if (starts.length !== 1) throw new Error(`start ${JSON.stringify(start)} matched ${starts.length} lines (need exactly 1)`)
  const s = starts[0]
  let e = lines.length
  if (end !== null) {
    const ends = lines.map((l, i) => (i > s && l.startsWith(end) ? i : -1)).filter(i => i >= 0)
    if (ends.length < 1) throw new Error(`end ${JSON.stringify(end)} not found after ${JSON.stringify(start)}`)
    e = ends[0]
  }
  return { text: lines.slice(s, e).join('\n').trim() + '\n', from: s + 1, to: e }
}

// The whole "Status:" paragraph of a source file (it can span several lines), without Markdown emphasis.
export function statusParagraph(text) {
  const lines = text.split('\n')
  const i = lines.findIndex(l => l.startsWith('Status:'))
  if (i < 0) return ''
  const para = []
  for (let j = i; j < lines.length && lines[j].trim(); j++) para.push(lines[j].trim())
  return para.join(' ').replace(/\*\*/g, '').trim()
}

function git(src, ...args) {
  return execFileSync('git', ['-C', src, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

function main(argv) {
  const opt = {}
  for (let i = 0; i < argv.length; i += 2) opt[argv[i].replace(/^--/, '')] = argv[i + 1]
  if (!opt.source || !opt.ref) {
    console.error('usage: node scripts/sync-ops-docs.mjs --source <brandior-mobile checkout> --ref <git ref>')
    process.exit(1)
  }
  const commit = git(opt.source, 'rev-parse', '--verify', `${opt.ref}^{commit}`).trim()
  const files = {}
  for (const f of new Set(MANIFEST.map(d => d.file))) {
    const text = git(opt.source, 'show', `${commit}:${f}`)
    const [sha, date] = git(opt.source, 'log', '-1', '--format=%H %cI', commit, '--', f).trim().split(' ')
    const status = statusParagraph(text)
    files[f] = { lines: text.split('\n'), lastCommit: sha, lastChanged: date, status }
  }
  const problems = []
  const docs = MANIFEST.map(d => {
    const src = files[d.file]
    const { text, from, to } = extract(src.lines, d.start, d.end)
    const secrets = findSecrets(text)
    if (secrets.length) problems.push(`${d.id}: looks like it contains ${secrets.join(', ')}`)
    const headings = text.split('\n').filter(l => /^#{1,4} /.test(l)).map(l => l.replace(/^#+ /, '').replace(/\*\*/g, ''))
    return {
      id: d.id, category: d.category, title: d.title,
      source: { repo: SOURCE_REPO, path: d.file, lines: `${from}-${to}`, commit, ref: opt.ref,
                lastChangedCommit: src.lastCommit, lastChanged: src.lastChanged, status: src.status },
      headings, markdown: text,
    }
  })
  if (problems.length) {
    console.error('refusing to write: possible secrets found\n  ' + problems.join('\n  '))
    process.exit(2)
  }
  const body = {
    generatedFrom: { repo: SOURCE_REPO, ref: opt.ref, commit },
    categories: CATEGORIES,
    docs,
  }
  const out = '// GENERATED by scripts/sync-ops-docs.mjs. Do not edit by hand: change the source documentation in\n' +
    `// ${SOURCE_REPO} and re-run the script. Server-only: imported by api/admin-ops-docs.js, never by src/.\n` +
    `export const OPS_DOCS = ${JSON.stringify(body, null, 1)}\n`
  writeFileSync(OUT, out)
  console.log(`wrote ${docs.length} documents from ${SOURCE_REPO}@${commit.slice(0, 7)} (${opt.ref}) to api/_lib/opsDocs.generated.js`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2))
