const INJECTION_CHARS = /[<>{}\\`]/g

export function stripInjection(text) {
  return text.replace(INJECTION_CHARS, '')
}

// Returns the URL only when its scheme is http or https.
// Rejects javascript:, data:, vbscript:, protocol-relative //, and anything else.
export function safeUrl(raw) {
  if (!raw) return undefined
  const s = raw.trim()
  return /^https?:\/\//i.test(s) ? s : undefined
}
