// The Terms of Service have one editable copy: the active "terms" entries in Admin → Content → CMS
// (table cms_content). The app's Terms screen reads the same entries, in the same order. Each entry is one
// section: its title becomes a heading and its body the section text (paragraphs separated by blank lines).
// Visitors can read active entries only (cms_public_read policy); only admins can change them.

export const CMS_LEGAL_TYPES = ['terms']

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

// Loads one legal document from the CMS. Resolves to '' on any error or when no active entries exist.
export async function loadCmsLegal(client, type) {
  if (!CMS_LEGAL_TYPES.includes(type)) return ''
  try {
    const { data, error } = await client
      .from('cms_content')
      .select('title, body')
      .eq('type', type)
      .eq('active', true)
      .order('sort_order', { ascending: true })
    if (error) return ''
    return cmsRowsToMarkdown(data)
  } catch {
    return ''
  }
}
