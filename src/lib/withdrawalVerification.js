import { supabase } from './supabase'

// Creator identity verification happens ONLY inside the withdrawal journey (decided 2026-12-11):
// a creator may verify only after they ask to withdraw earnings whose seven-day hold has ended.
// The server decides everything (request_withdrawal / creator_can_start_verification); nothing here can unlock
// a paid check. Neither helper calls a verification provider.

// Called ONLY when the creator presses Withdraw. Records (or reuses) the server-side withdrawal request.
// Resolves to { state: 'verified' | 'verification_required' | 'not_eligible' | 'restricted' | 'error', ... }.
export async function requestWithdrawal() {
  try {
    const { data, error } = await supabase.rpc('request_withdrawal')
    if (error || !data) return { state: 'error' }
    if (data.error === 'not_creator') return { state: 'error' }
    return data
  } catch {
    return { state: 'error' }
  }
}

// Read-only status (never creates a request, never calls a provider). Used inside the withdrawal journey
// to show which step is next and whether an IdentifyOrg check is still pending.
export async function getWithdrawalVerificationStatus() {
  try {
    const { data, error } = await supabase.rpc('my_withdrawal_verification_status')
    if (error || !data?.ok) return null
    return data
  } catch {
    return null
  }
}

export function notEligibleMessage(res) {
  if (res?.reason === 'in_hold') {
    const when = res.next_available_at
      ? new Date(res.next_available_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : null
    return `Your earnings are still in the 7-day security hold${when ? ` until ${when}` : ''}. You can withdraw — and verify your identity — once the hold ends.`
  }
  // reason 'no_earnings': nothing earned and nothing on hold, so the hold rule isn't relevant here.
  return "You don't have any earnings ready to withdraw yet."
}
