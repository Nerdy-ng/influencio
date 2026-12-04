import { useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { ChevronLeft, Zap, ShieldCheck, Lock, ArrowRight, BadgeCheck, CheckCircle, Clock } from 'lucide-react'
import { supabase } from '../lib/supabase'

const darkPurple = '#4c1d95'

function fmt(n) {
  return '₦' + Number(n || 0).toLocaleString('en')
}

// One idempotency key per distinct checkout, kept until the server confirms the hire request.
// A retry after a network failure reuses it, so hire-pay returns the request it already created
// instead of charging the wallet twice. A changed selection or brief is a new checkout (new key).
function idempotencyKeyFor(fingerprint) {
  const storageKey = 'brandior_hire_idem:' + fingerprint
  try {
    const existing = sessionStorage.getItem(storageKey)
    if (existing) return { key: existing, storageKey }
  } catch { /* storage unavailable — fall through to a fresh key */ }
  const key = crypto.randomUUID()
  try { sessionStorage.setItem(storageKey, key) } catch { /* ignore */ }
  return { key, storageKey }
}

// Edge Function errors arrive as a non-2xx response; the JSON body is on error.context.
async function readFunctionError(error, data) {
  if (data?.error) return data
  try { return (await error?.context?.json?.()) || {} } catch { return {} }
}

function hireErrorMessage(body) {
  const code = body?.error || ''
  if (code === 'kyc_required') return { kind: 'kyc', text: 'Verify your identity before booking a creator. It only takes a minute.' }
  if (code === 'Insufficient wallet balance') {
    return { kind: 'funds', text: `Your wallet balance is ${fmt(body.available)}. Add at least ${fmt(body.shortfall)} to book this package (${fmt(body.required)}).` }
  }
  if (code === 'price_mismatch') {
    return { kind: 'price', text: `The creator's prices have changed — this package is now ${fmt(body.expected)}. Go back to their rate card and select it again.` }
  }
  if (['service_not_available', 'content_type_not_offered', 'rate_card_not_found'].includes(code)) {
    return { kind: 'price', text: 'This package is no longer offered by the creator. Go back to their rate card and choose another option.' }
  }
  if (code === 'self_hire_not_allowed') return { text: "You can't book yourself." }
  if (code === 'creator_role_required' || code === 'creator_not_found') return { text: 'This creator account cannot be booked right now.' }
  if (code === 'feature_disabled' || code === 'feature_check_failed') return { text: 'Bookings are temporarily unavailable. Please try again later.' }
  if (code === 'Unauthorized') return { text: 'Your session has expired. Please sign in again.' }
  if (/must be at least|minimum/i.test(code)) return { text: code }   // server states the ₦20,000 new-booking rule
  return { text: 'Payment could not be completed. Nothing was charged unless you see the booking in your Collabs — please try again.' }
}

export default function CollabReviewPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const collab = location.state

  const [agreed, setAgreed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)       // { kind?, text }
  const [hired, setHired] = useState(null)       // hire-pay success payload

  if (!collab || !collab.creatorId || !collab.contentType || !collab.durationLabel || !(Number(collab.total) > 0)) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6 text-center" style={{ backgroundColor: '#f3eeff' }}>
        <div>
          <p className="mb-4" style={{ color: 'rgba(15,0,32,0.5)' }}>No collab in progress.</p>
          <button onClick={() => navigate('/brand/find-creators')} className="px-6 py-2.5 rounded-full text-white text-sm font-semibold" style={{ backgroundColor: darkPurple }}>
            Back to Marketplace
          </button>
        </div>
      </div>
    )
  }

  const { creator, creatorId, contentType, total, typeLabel, durationLabel, platforms = [], addons = [], brief, breakdown } = collab

  // Same server workflow as the mobile app (HirePayScreen): hire-pay validates the selection
  // against the creator's stored rate card, derives the price, debits the brand's wallet into
  // escrow and creates a hire request the creator must accept. The collab itself is created
  // server-side only when the creator accepts; decline or expiry refunds the wallet.
  const deliverables = [
    `${typeLabel || contentType} · ${durationLabel}`,
    ...platforms.map(p => `${p} posting`),
    ...addons.map(a => a.label),
  ]
  const briefText = [
    brief?.productName && `Product: ${brief.productName}`,
    brief?.goal && `Goal: ${brief.goal}`,
    brief?.instructions && `Instructions: ${brief.instructions}`,
    brief?.deadline && `Deadline: ${brief.deadline}`,
  ].filter(Boolean).join('\n')
  const payload = {
    creator_id:   creatorId,
    content_type: contentType,
    timeline:     durationLabel,
    platform:     platforms.length ? platforms.join(', ') : null,
    addons:       addons.map(a => ({ id: a.id, label: a.label })),
    deliverables,
    brief:        briefText || null,
    total_amount: total,   // echoed only — hire-pay rejects it unless it equals the server-derived price
  }

  async function submit() {
    if (!agreed || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { setError({ text: 'Please sign in to book this creator.' }); return }

      const { key, storageKey } = idempotencyKeyFor(JSON.stringify(payload))
      const { data, error: fnError } = await supabase.functions.invoke('hire-pay', {
        body: { ...payload, idempotency_key: key },
      })
      if (fnError || !data?.ok) {
        setError(hireErrorMessage(await readFunctionError(fnError, data)))
        return
      }
      try { sessionStorage.removeItem(storageKey) } catch { /* ignore */ }
      setHired(data)
    } catch {
      setError(hireErrorMessage({}))
    } finally {
      setSubmitting(false)
    }
  }

  if (hired) {
    const expires = hired.expires_at ? new Date(hired.expires_at) : null
    return (
      <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
        <Helmet><title>Hire Request Sent | Brandior</title></Helmet>
        <Navbar />
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
          <div className="rounded-2xl p-6 text-center" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
            <CheckCircle className="w-12 h-12 mx-auto mb-3 text-green-500" />
            <h1 className="text-xl font-black mb-2" style={{ color: '#0F0020' }}>Hire request sent</h1>
            <p className="text-sm leading-relaxed mb-4" style={{ color: 'rgba(15,0,32,0.6)' }}>
              {fmt(total)} is held securely in escrow. {creator?.name || 'The creator'} has been notified and can accept or decline.
            </p>
            {expires && (
              <p className="flex items-center justify-center gap-1.5 text-sm font-semibold mb-4" style={{ color: darkPurple }}>
                <Clock className="w-4 h-4" />
                Awaiting response until {expires.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
            <p className="text-xs mb-6" style={{ color: 'rgba(15,0,32,0.45)' }}>
              If the creator declines or doesn't respond in time, the full amount is refunded to your wallet automatically.
            </p>
            <button onClick={() => navigate('/brand-dashboard?tab=collabs')}
              className="px-6 py-3 rounded-2xl text-white text-sm font-bold" style={{ backgroundColor: darkPurple }}>
              View in Collabs
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
      <Helmet><title>Review Collab | Brandior</title></Helmet>
      <Navbar />

      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm font-semibold mb-6 transition-opacity hover:opacity-70"
          style={{ color: '#7c3aed', background: 'none', border: 'none', cursor: 'pointer' }}
        >
          <ChevronLeft className="w-4 h-4" />
          Back
        </button>

        <h1 className="text-xl font-black mb-6" style={{ color: '#0F0020' }}>Review Collab</h1>

        {/* Creator pill */}
        <div className="flex items-center gap-3 rounded-2xl p-4 mb-4"
          style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.06)' }}>
          <div className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
            style={{ backgroundColor: (creator?.color || '#7c3aed') + '22', color: creator?.color || '#7c3aed' }}>
            {creator?.initials || creator?.name?.[0] || 'C'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold truncate" style={{ color: '#0F0020' }}>{creator?.name}</p>
            <p className="text-xs truncate" style={{ color: 'rgba(76,29,149,0.5)' }}>{creator?.role || ''}</p>
          </div>
          <span className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: 'rgba(124,58,237,0.08)', color: darkPurple }}>
            <BadgeCheck className="w-3.5 h-3.5" /> Verified
          </span>
        </div>

        {/* Collab details */}
        <div className="rounded-2xl p-5 mb-4"
          style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.06)' }}>
          <p className="text-xs font-bold uppercase tracking-wide mb-3" style={{ color: 'rgba(76,29,149,0.5)' }}>Collab Details</p>
          <Row label="Content Type" value={typeLabel || '—'} />
          <Row label="Duration" value={durationLabel || '—'} />
          {platforms.length > 0 && <Row label="Platforms" value={platforms.join(', ')} />}
          {brief?.productName && <Row label="Product" value={brief.productName} />}
          {brief?.goal && <Row label="Goal" value={brief.goal} />}
          {brief?.deadline && <Row label="Deadline" value={brief.deadline} />}
          {brief?.instructions && (
            <div className="pt-3 mt-1" style={{ borderTop: '1px solid rgba(124,58,237,0.06)' }}>
              <p className="text-xs font-semibold mb-1.5" style={{ color: 'rgba(76,29,149,0.6)' }}>Brief instructions</p>
              <p className="text-sm leading-relaxed" style={{ color: '#374151' }}>{brief.instructions}</p>
            </div>
          )}
        </div>

        {/* Price breakdown */}
        <div className="rounded-2xl p-5 mb-4"
          style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.06)' }}>
          <p className="text-xs font-bold uppercase tracking-wide mb-3" style={{ color: 'rgba(76,29,149,0.5)' }}>Price Breakdown</p>
          {breakdown?.length > 0 ? (
            breakdown.map((line, i) => (
              <Row key={i} label={line.label} value={fmt(line.amount)} last={i === breakdown.length - 1} />
            ))
          ) : (
            <Row label={typeLabel || 'Collab'} value={fmt(total)} last />
          )}
          <div className="flex justify-between items-center pt-3 mt-2" style={{ borderTop: '2px solid #e9d5ff' }}>
            <span className="text-sm font-extrabold" style={{ color: '#0F0020' }}>Total</span>
            <span className="text-lg font-extrabold" style={{ color: darkPurple }}>{fmt(total)}</span>
          </div>
        </div>

        {/* Payment protection notice */}
        <div className="flex items-start gap-3 bg-green-50 border border-green-200 rounded-2xl p-4 mb-4">
          <ShieldCheck className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-green-800">Payment Protected</p>
            <p className="text-xs text-green-600 mt-0.5">Your payment is held safely — released only when you approve the content</p>
          </div>
        </div>

        {/* T&C */}
        <label className="flex items-start gap-3 rounded-2xl p-4 cursor-pointer mb-4"
          style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
          <input
            type="checkbox"
            checked={agreed}
            onChange={e => setAgreed(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-purple-700 flex-shrink-0"
          />
          <span className="text-sm leading-relaxed" style={{ color: 'rgba(76,29,149,0.6)' }}>
            I have read and agree to Brandior's{' '}
            <Link to="/terms" className="font-semibold" style={{ color: darkPurple }}>Terms & Conditions</Link>
            {' '}and{' '}
            <Link to="/terms" className="font-semibold" style={{ color: darkPurple }}>Collaboration Policy</Link>
          </span>
        </label>

        {error && (
          <div className="rounded-2xl p-4 mb-4 text-sm" role="alert" style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>
            <p>{error.text}</p>
            {error.kind === 'funds' && (
              <Link to="/brand-dashboard?tab=wallet" className="inline-block mt-2 font-bold underline" style={{ color: darkPurple }}>Fund your wallet →</Link>
            )}
            {error.kind === 'kyc' && (
              <Link to="/brand-dashboard?tab=wallet" className="inline-block mt-2 font-bold underline" style={{ color: darkPurple }}>Verify your identity →</Link>
            )}
            {error.kind === 'price' && (
              <button onClick={() => navigate(-2)} className="inline-block mt-2 font-bold underline" style={{ color: darkPurple, background: 'none', border: 'none', cursor: 'pointer' }}>Back to the rate card →</button>
            )}
          </div>
        )}

        <button
          onClick={submit}
          disabled={!agreed || submitting}
          className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-white text-sm font-bold transition-opacity disabled:opacity-40"
          style={{ backgroundColor: darkPurple, boxShadow: agreed ? '0 4px 20px rgba(76,29,149,0.3)' : 'none' }}
        >
          {!agreed && <Lock className="w-4 h-4 opacity-60" />}
          {submitting ? 'Securing payment…' : agreed ? `Pay & Send Hire Request · ${fmt(total)}` : 'Agree to terms to continue'}
          {agreed && !submitting && <ArrowRight className="w-4 h-4" />}
        </button>
      </div>
    </div>
  )
}

function Row({ label, value, last }) {
  return (
    <div className="flex justify-between items-start gap-3 py-2.5"
      style={!last ? { borderBottom: '1px solid rgba(124,58,237,0.06)' } : {}}>
      <span className="text-sm flex-shrink-0" style={{ color: 'rgba(76,29,149,0.5)' }}>{label}</span>
      <span className="text-sm font-semibold text-right" style={{ color: '#0F0020' }}>{value}</span>
    </div>
  )
}

function Navbar() {
  return (
    <nav className="sticky top-0 z-50" style={{ backgroundColor: '#0d0020', borderBottom: '1px solid rgba(192,132,252,0.15)' }}>
      <div className="max-w-2xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ backgroundColor: '#4c1d95' }}>
            <Zap className="w-3.5 h-3.5 text-orange-400" />
          </div>
          <span className="text-base font-bold tracking-tight text-white">Brandior</span>
        </Link>
      </div>
    </nav>
  )
}
