// The Terms of Service have one editable copy: the active entries in Admin → Content → CMS (table cms_content).
// The app reads the same entries, in the same order. Each entry is one section: its title becomes a heading and
// its body the section text (paragraphs separated by blank lines; "- " starts a bullet; **text** is bold).
// Visitors can read active entries only (cms_public_read policy); only admins can change them.
//
//   terms          the Terms in force (shown at /terms and in the app)
//   terms_next     announced Terms not yet in force (shown at /terms/upcoming during the notice period)
//   signup_notice  one entry; its body is shown next to the "you agree to our Terms" line at sign-up
//
// On the day new Terms take effect, an admin switches terms_next to terms and activates the signup_notice entry,
// so the website and the app change together.

export const CMS_LEGAL_TYPES = ['terms', 'terms_next']

// Turns CMS rows into the "## Heading" text the legal page renders. Rows without a title are skipped.
// Returns '' when there is nothing usable, so callers fall back to the built-in copy.
export function cmsRowsToMarkdown(rows) {
  if (!Array.isArray(rows)) return ''
  return rows
    .filter(r => r && typeof r.title === 'string' && r.title.trim())
    .map(r => {
      const body = String(r.body ?? '').replace(/\r\n/g, '\n').trim()
      return body ? `## ${r.title.trim()}\n\n${body}` : `## ${r.title.trim()}`
    })
    .join('\n\n')
}

// Splits a line into plain and **bold** parts: [{ text, bold }]. An unmatched ** is kept as plain text.
export function inlineParts(line) {
  const parts = []
  const re = /\*\*(.+?)\*\*/g
  let last = 0
  let m
  const s = String(line ?? '')
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) parts.push({ text: s.slice(last, m.index), bold: false })
    parts.push({ text: m[1], bold: true })
    last = re.lastIndex
  }
  if (last < s.length) parts.push({ text: s.slice(last), bold: false })
  return parts
}

async function activeRows(client, type) {
  const { data, error } = await client
    .from('cms_content')
    .select('title, body')
    .eq('type', type)
    .eq('active', true)
    .order('sort_order', { ascending: true })
  if (error) return null
  return data
}

// Loads one legal document from the CMS. Resolves to '' on any error or when no active entries exist.
export async function loadCmsLegal(client, type) {
  if (!CMS_LEGAL_TYPES.includes(type)) return ''
  try {
    return cmsRowsToMarkdown(await activeRows(client, type))
  } catch {
    return ''
  }
}

// The sign-up notice text, or '' when none is active (or on any error).
export async function loadSignupNotice(client) {
  try {
    const rows = await activeRows(client, 'signup_notice')
    const body = Array.isArray(rows) && rows[0] ? String(rows[0].body ?? '').trim() : ''
    return body
  } catch {
    return ''
  }
}
