// Raising a dispute from Messages — the same server path the app uses:
//   collab-dispute { collab_id, reason }  →  { ok, dispute_id }
//   submit-dispute-statement { dispute_id, statement }  (optional, the "Tell us more" text)
// The server decides; these helpers only choose which collab the button is about and word the replies.

// Collab statuses the server accepts a new dispute from (raise_dispute).
export const DISPUTABLE_STATUSES = ['in_progress', 'revision_requested', 'delivered']

export const DISPUTE_TEXT_MAX = 2000

export function canRaiseDispute(status) {
  return DISPUTABLE_STATUSES.includes(status)
}

// A conversation is one per brand/creator pair; conversations.collab_id points at one collab (when set).
// Returns the collabs the dispute button can be about, the linked one first.
//   collabs: rows { id, status, created_at, ... } between this brand and creator
//   linkedId: conversations.collab_id (may be null)
export function disputeOptions(collabs, linkedId) {
  const list = (Array.isArray(collabs) ? collabs : []).filter(c => c && canRaiseDispute(c.status))
  const sorted = [...list].sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
  const i = linkedId ? sorted.findIndex(c => c.id === linkedId) : -1
  if (i > 0) sorted.unshift(sorted.splice(i, 1)[0])
  return sorted
}

// True when one of the pair's collabs already has a dispute open (shown as a note instead of the button).
export function hasOpenDispute(collabs) {
  return (Array.isArray(collabs) ? collabs : []).some(c => c?.status === 'disputed')
}

// Short label for a collab in the picker.
export function collabLabel(c) {
  if (!c) return ''
  const brief = c.brief && typeof c.brief === 'object' ? c.brief : {}
  const name = String(brief.productName || brief.title || c.content_type || 'Collab').trim() || 'Collab'
  const status = { in_progress: 'In progress', revision_requested: 'Revision requested', delivered: 'Delivered' }[c.status] || c.status || ''
  const d = c.created_at ? new Date(c.created_at) : null
  const date = d && !isNaN(d) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
  return [name, status, date].filter(Boolean).join(' · ')
}

// Plain-English message for a refusal from collab-dispute (body.error is the server code).
export function disputeErrorMessage(body, httpStatus) {
  const code = String(body?.error ?? '')
  switch (code) {
    case 'already_disputed':
      return 'This collaboration already has an open dispute. Our team is looking into it.'
    case 'invalid_status':
      return 'A dispute can only be raised while the collaboration is in progress, delivered or waiting on a revision.'
    case 'not_a_party':
      return 'Only the brand or the creator on this collaboration can raise a dispute.'
    case 'collab_not_found':
      return "We couldn't find this collaboration. Refresh the page and try again."
    case 'unauthenticated':
    case 'Unauthorized':
      return 'Your session has ended. Please sign in again and retry.'
    case 'reason_required':
    case 'reason required':
      return 'Please describe the issue.'
    case 'reason_too_long':
      return `Please keep the issue to ${DISPUTE_TEXT_MAX.toLocaleString('en-GB')} characters or fewer.`
    case 'collab_id_required':
    case 'collab_id required':
      return 'Choose the collaboration this dispute is about.'
    default:
      if (code.startsWith('reason must be')) return `Please keep the issue to ${DISPUTE_TEXT_MAX.toLocaleString('en-GB')} characters or fewer.`
      if (httpStatus === 401) return 'Your session has ended. Please sign in again and retry.'
      return "We couldn't raise the dispute just now. Please try again, or contact support@brandior.africa."
  }
}

// Plain-English message for a refusal from submit-dispute-statement.
export function statementErrorMessage(body) {
  const code = String(body?.error ?? '')
  if (code === 'dispute_already_resolved') return 'This dispute is already resolved, so the statement was not added.'
  if (code.startsWith('statement must be')) return `Your statement is longer than ${DISPUTE_TEXT_MAX.toLocaleString('en-GB')} characters, so it was not added.`
  return "Your statement couldn't be saved. Please send it to support@brandior.africa so our team has it."
}
