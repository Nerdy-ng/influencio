import { useState, useRef, useEffect } from 'react'
import { CheckCircle, Clock, ChevronRight } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { attachBrandCompanyNames } from '../../lib/brandNames'

const purple     = '#7c3aed'
const darkPurple = '#4c1d95'
const green      = '#22c55e'

// Paid direct-hire requests from a brand's rate-card booking (hire-pay). The brand's money is
// already in escrow; accepting creates the collab (in progress, paid) and declining refunds the
// brand — both through the same server-side RPCs as the mobile app (HireRequestDetailScreen).
// RLS lets a creator read only their own requests; the RPCs re-check ownership, status, payment
// and expiry under a row lock.
const ERRORS = {
  hire_request_expired:         'This request has expired. The brand has been refunded.',
  hire_request_not_pending:     'This request has already been handled.',
  hire_request_not_paid:        'This request is no longer payable.',
  hire_request_being_processed: 'This request is being processed. Please try again in a moment.',
  hire_request_not_found:       'Request not found.',
  forbidden:                    'You can’t respond to this request.',
}

function timeLeft(expiresAt, now) {
  const ms = new Date(expiresAt).getTime() - now
  if (ms <= 0) return null
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`
}

export default function HireRequestsInbox({ onAccepted }) {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(null)
  const [acting, setActing] = useState(null)
  const actingRef = useRef(false)
  const [rowError, setRowError] = useState(null)   // { id, message }
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(() => Date.now())

  async function load() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setLoading(false); return }
    const { data } = await supabase
      .from('hire_requests')
      .select('id, brand_id, content_type, deliverables, timeline, platform, addons, brief, total_amount, creator_payout, status, payment_status, expires_at, created_at, brand:profiles!brand_id(id, full_name, avatar_url)')
      .eq('creator_id', user.id)
      .eq('status', 'pending')
      .eq('payment_status', 'paid')
      .order('expires_at', { ascending: true })
    await attachBrandCompanyNames((data || []).map(r => r.brand))   // brand name (public; lib/brandNames)
    setRequests(data || [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])

  async function respond(req, action) {
    if (actingRef.current) return
    if (action === 'decline' && !window.confirm('Decline this hire request? The brand will be refunded.')) return
    actingRef.current = true
    setActing(req.id)
    setRowError(null)
    setNotice('')
    try {
      const rpc = action === 'accept' ? 'accept_hire_request' : 'decline_hire_request'
      const { data: result, error } = await supabase.rpc(rpc, { p_hire_request_id: req.id })
      if (error || !result?.ok) {
        const code = result?.error || ''
        setRowError({ id: req.id, message: ERRORS[code] || `Could not ${action} this request. Please try again.` })
        // Its real state changed (handled elsewhere / expired): reload so the list matches the database.
        if (['hire_request_not_pending', 'hire_request_expired', 'hire_request_not_paid', 'hire_request_not_found'].includes(code)) await load()
        return
      }
      setRequests(prev => prev.filter(r => r.id !== req.id))
      const brandName = req.brand?.company_name || req.brand?.full_name || 'The brand'
      if (action === 'accept') {
        setNotice(`Accepted — the collab with ${brandName} is now in progress and payment is secured in escrow.`)
        onAccepted?.(result.collab_id)
      } else {
        setNotice(`Declined. ${brandName} has been refunded.`)
      }
    } finally {
      actingRef.current = false
      setActing(null)
    }
  }

  if (loading) return null
  if (requests.length === 0) {
    return notice ? (
      <div className="mb-5 rounded-2xl p-4 text-sm font-semibold flex items-center gap-2" style={{ backgroundColor: '#dcfce7', color: '#166534' }}>
        <CheckCircle className="w-4 h-4 flex-shrink-0" /> {notice}
      </div>
    ) : null
  }

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: green }} />
        <p className="font-black text-brand-dark text-sm">Hire Requests ({requests.length})</p>
        <span className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>Paid · awaiting your response</span>
      </div>
      {notice && (
        <div className="mb-3 rounded-2xl p-4 text-sm font-semibold flex items-center gap-2" style={{ backgroundColor: '#dcfce7', color: '#166534' }}>
          <CheckCircle className="w-4 h-4 flex-shrink-0" /> {notice}
        </div>
      )}
      <div className="space-y-3">
        {requests.map(r => {
          const brandName = r.brand?.company_name || r.brand?.full_name || 'Brand'
          const left = timeLeft(r.expires_at, now)
          const expired = !left
          const isOpen = expanded === r.id
          const isActing = acting === r.id
          const deliverables = Array.isArray(r.deliverables) ? r.deliverables : []
          return (
            <div key={r.id} className="rounded-2xl bg-white overflow-hidden" style={{ border: `1px solid ${green}55` }}>
              <div className="p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-brand-dark text-sm truncate">{deliverables[0] || r.content_type}</p>
                    <p className="text-xs text-brand-dark/40 mt-0.5">From {brandName} · {new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="font-black text-sm" style={{ color: green }}>₦{Number(r.creator_payout).toLocaleString()}</p>
                    <p className="text-[10px]" style={{ color: 'rgba(15,0,32,0.4)' }}>you earn · ₦{Number(r.total_amount).toLocaleString()} total</p>
                  </div>
                </div>
                <p className="text-xs mb-2 flex items-center gap-1" style={{ color: expired ? '#b91c1c' : 'rgba(15,0,32,0.55)' }}>
                  <Clock className="w-3 h-3" /> {expired ? 'Expired — the brand will be refunded' : left}
                </p>
                <button onClick={() => setExpanded(isOpen ? null : r.id)}
                  className="text-xs font-semibold flex items-center gap-1 mb-3" style={{ color: purple }}>
                  {isOpen ? 'Hide details' : 'See brief'}
                  <ChevronRight className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                </button>
                {isOpen && (
                  <div className="mb-3 space-y-2">
                    {r.brief && <p className="text-xs text-brand-dark/70 leading-relaxed whitespace-pre-line">{r.brief}</p>}
                    {deliverables.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {deliverables.map(d => (
                          <span key={d} className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: `${darkPurple}10`, color: darkPurple }}>{d}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {rowError?.id === r.id && <p className="text-xs text-red-500 mb-2" role="alert">{rowError.message}</p>}
                {!expired && (
                  <div className="flex gap-2">
                    <button onClick={() => respond(r, 'accept')} disabled={!!acting}
                      className="flex-1 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60 transition-opacity"
                      style={{ backgroundColor: green }}>
                      {isActing ? '…' : 'Accept & start'}
                    </button>
                    <button onClick={() => respond(r, 'decline')} disabled={!!acting}
                      className="flex-1 py-2 rounded-xl text-xs font-bold text-red-500 disabled:opacity-60 transition-opacity"
                      style={{ border: '1px solid #ef444440', backgroundColor: '#fef2f2' }}>
                      {isActing ? '…' : 'Decline'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
