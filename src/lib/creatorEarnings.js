import { supabase } from './supabase'

// One source for the creator earnings dashboard (server-side rules in creator_earnings_summary):
//   in-review : brand payment confirmed — through the 7-day hold (counted from the payment) and while
//               any of BVN / NIN / IdentifyOrg verification is incomplete
//   available : hold elapsed AND all three verifications complete (withdrawal still needs a request
//               and admin approval; nothing is transferred automatically)
//   withdrawn : payouts Rubies has confirmed
//   wip       : not used by these rules (0)
export async function loadCreatorEarnings(uid) {
  const [{ data: summary, error }, collabsRes, payoutsRes] = await Promise.all([
    supabase.rpc('creator_earnings_summary'),
    supabase.from('collabs')
      .select('id, content_type, created_at, brand:profiles!brand_id(company_name, full_name)')
      .eq('creator_id', uid),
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
  const collabs = new Map((collabsRes.data || []).map(c => [c.id, c]))
  const fmt = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

  const earningTxs = (summary.items || []).map((it, i) => {
    const c = collabs.get(it.collab_id)
    const brandName = c?.brand?.company_name || c?.brand?.full_name || 'Brand'
    const desc = c?.content_type ? `${c.content_type} — ${brandName}` : `Collab — ${brandName}`
    const short = String(it.collab_id).replace(/-/g, '').slice(-6).toUpperCase()
    return {
      id: `C-${short}-${i}`,
      date: c ? fmt(c.created_at) : '',
      type: 'credit',
      desc,
      amount: Number(it.amount) || 0,
      status: it.bucket,              // 'in-review' | 'available'
      availableAt: it.available_at,   // end of the 7-day hold
    }
  })
  const payoutTxs = (payoutsRes.data || []).map(p => ({
    id: 'payout-' + p.id,
    desc: `Withdrawal to ${p.destination || 'Bank'}`,
    amount: Number(p.amount) || 0,
    date: fmt(p.created_at),
    status: 'withdrawn',
    type: 'debit',
  }))
  const transactions = [...earningTxs, ...payoutTxs].sort((a, b) => new Date(b.date) - new Date(a.date))
  return { summary, transactions }
}
