// Where an in-app notification should take the user when clicked.
// Returns an in-app path, or null when the notification has nothing to open (welcome, safety tips).
//   workspace: 'brand' | 'creator' — the user's current workspace (localStorage brandiór_workspace)
//
// Order: an explicit metadata.url (only for Brandior's own domains) → the notification type →
// the older metadata.screen hint written by db-hooks / the mobile app.
export function notificationLink(n, workspace) {
  const m = n?.metadata && typeof n.metadata === 'object' ? n.metadata : {}
  const brand = workspace === 'brand'

  if (typeof m.url === 'string' && m.url) {
    try {
      const u = new URL(m.url, window.location.origin)
      if (u.origin === window.location.origin || /(^|\.)brandior\.africa$/.test(u.hostname)) return u.pathname + u.search
    } catch { /* fall through */ }
  }

  const conv = m.conversationId || m.conversation_id
  const messages = brand
    ? `/brand-dashboard?tab=messages${conv ? `&conv=${encodeURIComponent(conv)}` : ''}`
    : `/creator/messages${conv ? `?conv=${encodeURIComponent(conv)}` : ''}`

  switch (n?.type) {
    case 'new_proposal':
    case 'pitch':
      return m.job_id ? `/brand/my-campaigns/${encodeURIComponent(m.job_id)}/pitches` : '/brand/my-campaigns'
    case 'newMessage':
    case 'new_message':
      return messages
    case 'new_offer':
    case 'offer_declined':
      return messages
    case 'application_accepted':
    case 'application_rejected':
      return '/creator/pitches'
    case 'collab_hired':
    case 'task_request':
    case 'task_approved':
    case 'task_declined':
      return brand ? '/brand-dashboard?tab=collabs' : '/creator/collabs'
    case 'payout':
    case 'payment_released':
    case 'escrow_release':
    case 'escrow_refund':
    case 'credit':
      return brand ? '/brand-dashboard?tab=payments' : '/creator/transactions'
    case 'profile_reminder':
      return '/creator/settings'
    case 'brand_first_campaign':
      return '/brand/post-campaign'
    default:
      break
  }

  switch (String(m.screen || '').toLowerCase()) {
    case 'applications': return m.job_id ? `/brand/my-campaigns/${encodeURIComponent(m.job_id)}/pitches` : '/brand/my-campaigns'
    case 'chat':
    case 'messages':
    case 'offers':       return messages
    case 'profile':      return '/creator/settings'
    case 'collabs':      return brand ? '/brand-dashboard?tab=collabs' : '/creator/collabs'
    case 'wallet':
    case 'transactions': return brand ? '/brand-dashboard?tab=payments' : '/creator/transactions'
    case 'post-campaign': return '/brand/post-campaign'
    default:             return null
  }
}
