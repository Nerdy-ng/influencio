import { supabase } from './supabase'
import { buildEarningsRows } from './creatorEarningsView'

// Loads the creator earnings dashboard data. Rules are server-side (creator_earnings_summary); the
// view logic (cards, rows) lives in creatorEarningsView.js so it can be tested.
export async function loadCreatorEarnings(uid) {
  const [{ data: summary, error }, collabsRes, payoutsRes] = await Promise.all([
    supabase.rpc('creator_earnings_summary'),
    supabase.from('collabs')
      .select('id, content_type, created_at, brand:profiles!brand_id(company_name, full_name)')
      .eq('creator_id', uid),
    // Only Rubies-confirmed payouts are ever shown as withdrawn.
    supabase.from('rubies_transactions')
      .select('id, amount, destination, status, created_at')
      .eq('user_id', uid)
      .eq('type', 'payout')
      .eq('status', 'completed')
      .order('created_at', { ascending: false }),
  ])
  if (error || !summary?.ok) {
    return { summary: null, transactions: [] }
  }
  return {
    summary,
    transactions: buildEarningsRows({ summary, collabs: collabsRes.data || [], payouts: payoutsRes.data || [] }),
  }
}
