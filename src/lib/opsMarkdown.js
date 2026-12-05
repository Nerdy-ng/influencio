// Minimal, safe Markdown → data-tree parser for the admin Operations & Recovery documentation.
// It returns plain objects that OperationsDocsPanel renders as React elements: no HTML string is ever produced or
// injected, so nothing in a document can execute. Supported: ATX headings, paragraphs, fenced code, ordered and
// unordered (nested) lists, GitHub-style tables (with \| escapes), block quotes, horizontal rules, inline code,
// **bold**, *italic*, links (only https:, http: and mailto: become links; anything else stays text) and <br>.

const FENCE = /^\s*```(.*)$/
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/
const HR = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/
const LIST = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/
const QUOTE = /^\s*>\s?(.*)$/
const TABLE_SEP = /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{0,}:?\s*\|?\s*$/
const SAFE_LINK = /^(https?:\/\/|mailto:)/i

export function slugify(text) {
  return String(text).toLowerCase().replace(/[`*_~[\]()]/g, '').replace(/[^a-z0-9À-ɏ]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'section'
}

function plainText(inlines) {
  return inlines.map(n => (n.t === 'text' || n.t === 'code' ? n.v : n.c ? plainText(n.c) : '')).join('')
}

export function parseInline(src) {
  const out = []
  let buf = ''
  const flush = () => { if (buf) { out.push({ t: 'text', v: buf }); buf = '' } }
  let i = 0
  while (i < src.length) {
    const rest = src.slice(i)
    if (rest[0] === '`') {
      const end = src.indexOf('`', i + 1)
      if (end > i) { flush(); out.push({ t: 'code', v: src.slice(i + 1, end) }); i = end + 1; continue }
    }
    if (rest.startsWith('**')) {
      const end = src.indexOf('**', i + 2)
      if (end > i + 2) { flush(); out.push({ t: 'strong', c: parseInline(src.slice(i + 2, end)) }); i = end + 2; continue }
    }
    if (rest[0] === '*' && rest[1] && rest[1] !== ' ' && rest[1] !== '*') {
      const end = src.indexOf('*', i + 1)
      if (end > i + 1 && src[end - 1] !== ' ') { flush(); out.push({ t: 'em', c: parseInline(src.slice(i + 1, end)) }); i = end + 1; continue }
    }
    if (rest[0] === '[') {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest)
      if (m) {
        flush()
        const label = parseInline(m[1])
        if (SAFE_LINK.test(m[2])) out.push({ t: 'link', href: m[2], c: label })
        else out.push(...label)                                  // relative/unsafe targets: keep the text only
        i += m[0].length
        continue
      }
    }
    const br = /^<br\s*\/?>/i.exec(rest)
    if (br) { flush(); out.push({ t: 'br' }); i += br[0].length; continue }
    if (rest[0] === '\\' && rest[1] && '\\`*_[]()#+-.!|<>'.includes(rest[1])) { buf += rest[1]; i += 2; continue }
    buf += rest[0]
    i += 1
  }
  flush()
  return out
}

function splitRow(line) {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells = []
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue }
    if (s[i] === '|') {
      // a pipe inside an inline code span does not split the cell
      const ticks = (cur.match(/`/g) || []).length
      if (ticks % 2 === 1) { cur += '|'; continue }
      cells.push(cur.trim()); cur = ''; continue
    }
    cur += s[i]
  }
  cells.push(cur.trim())
  return cells
}

const indentOf = l => l.length - l.trimStart().length

function startsBlock(line, next) {
  return FENCE.test(line) || HEADING.test(line) || HR.test(line) || LIST.test(line) || QUOTE.test(line) ||
    (line.trim().startsWith('|') && next !== undefined && TABLE_SEP.test(next))
}

export function parseBlocks(lines) {
  const blocks = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    let m
    if ((m = FENCE.exec(line))) {
      const body = []
      const lead = indentOf(line)
      i++
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) { body.push(lines[i].slice(Math.min(lead, indentOf(lines[i])))); i++ }
      i++
      blocks.push({ type: 'code', lang: m[1].trim(), text: body.join('\n') })
      continue
    }
    if ((m = HEADING.exec(line))) {
      const inlines = parseInline(m[2])
      blocks.push({ type: 'heading', level: m[1].length, inlines, id: slugify(plainText(inlines)) })
      i++
      continue
    }
    if (HR.test(line)) { blocks.push({ type: 'hr' }); i++; continue }
    if (line.trim().startsWith('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const header = splitRow(line).map(parseInline)
      i += 2
      const rows = []
      while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(splitRow(lines[i]).map(parseInline)); i++ }
      blocks.push({ type: 'table', header, rows })
      continue
    }
    if (QUOTE.test(line)) {
      const inner = []
      while (i < lines.length && QUOTE.test(lines[i])) { inner.push(QUOTE.exec(lines[i])[1]); i++ }
      blocks.push({ type: 'quote', blocks: parseBlocks(inner) })
      continue
    }
    if ((m = LIST.exec(line))) {
      const base = m[1].length
      const ordered = /\d/.test(m[2])
      const items = []
      while (i < lines.length) {
        const lm = LIST.exec(lines[i])
        if (!lm || lm[1].length !== base || /\d/.test(lm[2]) !== ordered) break
        const contentIndent = base + lm[2].length + 1
        const body = [lm[3]]
        let j = i + 1
        while (j < lines.length) {
          const l = lines[j]
          if (!l.trim()) {
            let k = j + 1
            while (k < lines.length && !lines[k].trim()) k++
            if (k < lines.length && indentOf(lines[k]) > base) { body.push(''); j++; continue }
            break
          }
          if (indentOf(l) > base) { body.push(l.slice(Math.min(indentOf(l), contentIndent))); j++; continue }
          break
        }
        items.push({ blocks: parseBlocks(body) })
        i = j
        while (i < lines.length && !lines[i].trim()) {
          let k = i
          while (k < lines.length && !lines[k].trim()) k++
          const nm = k < lines.length ? LIST.exec(lines[k]) : null
          if (nm && nm[1].length === base && /\d/.test(nm[2]) === ordered) i = k
          else break
        }
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }
    const para = [line.trim()]
    i++
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i], lines[i + 1])) { para.push(lines[i].trim()); i++ }
    blocks.push({ type: 'paragraph', inlines: parseInline(para.join(' ')) })
  }
  return blocks
}

export function parseMarkdown(text) {
  return parseBlocks(String(text || '').replace(/\r\n?/g, '\n').split('\n'))
}

export function headingsOf(blocks, maxLevel = 3) {
  return blocks.filter(b => b.type === 'heading' && b.level <= maxLevel)
    .map(b => ({ id: b.id, level: b.level, text: plainText(b.inlines) }))
}
