import { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '');
import { Helmet } from 'react-helmet-async'
import { ChevronLeft, ArrowRight, CheckCircle, Clock, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

const darkPurple = '#4c1d95'

function fmt(n) {
  return '₦' + Number(n || 0).toLocaleString('en')
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Edge Function errors arrive as a non-2xx response; the JSON body is on error.context.
async function readFunctionError(error, data) {
  if (data?.error) return data
  try { return (await error?.context?.json?.()) || {} } catch { return {} }
}

const ERRORS = {
  brief_required:                'Tell the creator which product or service this is for.',
  brief_too_long:                'The brief is too long. Please shorten it.',
  hire_request_not_found:        "We couldn't find this booking.",
  hire_request_being_processed:  'This booking is being updated. Please try again in a moment.',
  brief_not_awaited:             'This booking no longer needs a brief.',
  cancel_not_allowed:            'The brief has already been sent, so this booking can no longer be cancelled here.',
  Unauthorized:                  'Your session has expired. Please sign in again.',
}

// Collab → payment → brief. The brand has paid (hire request "awaiting_brief"); the creator sees nothing until
// this brief is sent. Reached from Review & Pay, the dashboard ("Brief needed") or a reminder: /collab/brief?hire=<id>
export default function CollabBriefPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const hireId = params.get('hire') || ''

  const [request, setRequest] = useState(null)        // hire request incl. creator
  const [loading, setLoading] = useState(UUID_RE.test(hireId))
  const [productName, setProductName] = useState('')
  const [goal, setGoal] = useState('')
  const [instructions, setInstructions] = useState('')
  const [deadline, setDeadline] = useState('')
  const [busy, setBusy] = useState('')                 // 'submit' | 'cancel'
  const busyRef = useRef(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)               // { kind: 'sent', expiresAt } | { kind: 'cancelled', amount }
  const [confirmingCancel, setConfirmingCancel] = useState(false)   // show the calm cancel screen (UI only)

  async function load() {
    if (!UUID_RE.test(hireId)) { setLoading(false); return }
    const { data } = await supabase
      .from('hire_requests')
      .select('id, content_type, deliverables, timeline, platform, total_amount, status, payment_status, expires_at, creator:profiles!creator_id(id, full_name, avatar_url)')
      .eq('id', hireId)
      .maybeSingle()
    setRequest(data || null)
    setLoading(false)
  }

  useEffect(() => { load() }, [hireId])   // eslint-disable-line react-hooks/exhaustive-deps

  async function act(action) {
    if (busyRef.current) return
    // Defensive: the picker's min already blocks past dates; stop a bypassed one too.
    if (action === 'submit' && deadline && deadline < new Date().toISOString().slice(0, 10)) {
      setError('The delivery deadline can\'t be in the past. Please choose today or a later date.')
      return
    }
    busyRef.current = true
    setBusy(action)
    setError('')
    try {
      const body = action === 'submit'
        ? { action, hire_request_id: hireId, brief: { productName, goal, instructions, deadline } }
        : { action, hire_request_id: hireId }
      const { data, error: fnError } = await supabase.functions.invoke('hire-brief', { body })
      if (fnError || !data?.ok) {
        const b = await readFunctionError(fnError, data)
        setError(ERRORS[b.error] || (action === 'submit' ? 'The brief could not be sent. Please try again.' : 'The booking could not be cancelled. Please try again.'))
        if (['brief_not_awaited', 'cancel_not_allowed', 'hire_request_not_found'].includes(b.error)) await load()
        return
      }
      setDone(action === 'submit'
        ? { kind: 'sent', expiresAt: data.expires_at }
        : { kind: 'cancelled', amount: data.amount ?? request?.total_amount })
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      busyRef.current = false
      setBusy('')
    }
  }

  const creatorName = request?.creator?.full_name || 'The creator'
  const service = (Array.isArray(request?.deliverables) && request.deliverables[0]) || request?.content_type || ''

  if (loading) {
    return <Shell><p className="text-sm text-gray-400 text-center py-16">Loading…</p></Shell>
  }

  if (done?.kind === 'sent') {
    const expires = done.expiresAt ? new Date(done.expiresAt) : null
    return (
      <Shell title="Brief Sent">
        <div className="rounded-2xl p-6 text-center bg-white" style={{ border: '1px solid #e9d5ff' }}>
          <CheckCircle className="w-12 h-12 mx-auto mb-3 text-green-500" />
          <h1 className="text-xl font-black mb-2" style={{ color: '#0F0020' }}>Brief sent</h1>
          <p className="text-sm leading-relaxed mb-4" style={{ color: 'rgba(15,0,32,0.6)' }}>
            {fmt(request?.total_amount)} is held securely in escrow. {creatorName} has been notified and can accept or decline.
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
          <button onClick={() => navigate('/brand-dashboard?tab=collabs')} className="px-6 py-3 rounded-2xl text-white text-sm font-bold" style={{ backgroundColor: darkPurple }}>
            View in Collabs
          </button>
        </div>
      </Shell>
    )
  }

  if (done?.kind === 'cancelled') {
    return (
      <Shell title="Booking Cancelled">
        <div className="rounded-2xl p-6 text-center bg-white" style={{ border: '1px solid #e9d5ff' }}>
          <CheckCircle className="w-12 h-12 mx-auto mb-3 text-green-500" />
          <h1 className="text-xl font-black mb-2" style={{ color: '#0F0020' }}>Booking cancelled</h1>
          <p className="text-sm leading-relaxed mb-6" style={{ color: 'rgba(15,0,32,0.6)' }}>
            {fmt(done.amount)} has been refunded to your Brandior wallet.
          </p>
          <button onClick={() => navigate('/brand-dashboard?tab=wallet')} className="px-6 py-3 rounded-2xl text-white text-sm font-bold" style={{ backgroundColor: darkPurple }}>
            Go to Wallet
          </button>
        </div>
      </Shell>
    )
  }

  // No paid booking to brief (direct visit, stale link, or already handled).
  if (!request || request.status !== 'awaiting_brief') {
    const msg = !request
      ? "Choose a package from a creator's rate card to start a booking."
      : request.status === 'cancelled'
        ? 'This booking was cancelled and refunded to your wallet.'
        : 'The brief for this booking has already been sent to the creator.'
    return (
      <Shell>
        <div className="text-center py-12">
          <p className="text-gray-500 mb-4">{msg}</p>
          <button onClick={() => navigate(request ? '/brand-dashboard?tab=collabs' : '/brand/find-creators')} className="px-6 py-2.5 rounded-full text-white text-sm font-semibold" style={{ backgroundColor: darkPurple }}>
            {request ? 'View your collabs' : 'Back to Marketplace'}
          </button>
        </div>
      </Shell>
    )
  }

  // Calm cancel confirmation — one screen, neutral wording, equal choices. Pre-brief stage:
  // the creator has not been notified yet, so this is a clean full refund to the Wallet.
  if (confirmingCancel) {
    return (
      <Shell title="Cancel booking" back={() => setConfirmingCancel(false)}>
        <div className="rounded-2xl p-6 bg-white" style={{ border: '1px solid #e5e7eb' }}>
          <h1 className="text-xl font-extrabold text-gray-900 mb-3">Cancel this booking?</h1>
          <p className="text-sm text-gray-600 leading-relaxed mb-2">
            Your payment of <strong>{fmt(request.total_amount)}</strong> is held securely and hasn't been sent to {creatorName} yet.
          </p>
          <p className="text-sm text-gray-600 leading-relaxed mb-6">
            If you cancel now, the full {fmt(request.total_amount)} is refunded to your Brandior Wallet, and {creatorName} won't be notified. You can come back and send the brief any time instead.
          </p>
          {error && (
            <div className="rounded-2xl p-4 mb-5 text-sm" role="alert" style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>
              {error}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => { setError(''); setConfirmingCancel(false) }}
              disabled={!!busy}
              className="flex-1 py-3.5 rounded-2xl text-sm font-bold transition-colors disabled:opacity-40"
              style={{ border: '1.5px solid #d1d5db', color: '#111827', background: '#fff' }}
            >
              Keep booking
            </button>
            <button
              onClick={() => act('cancel')}
              disabled={!!busy}
              className="flex-1 py-3.5 rounded-2xl text-sm font-bold transition-colors disabled:opacity-40"
              style={{ border: '1.5px solid #d1d5db', color: '#111827', background: '#fff' }}
            >
              {busy === 'cancel' ? 'Cancelling…' : 'Cancel & refund to Wallet'}
            </button>
          </div>
        </div>
      </Shell>
    )
  }

  const canSubmit = productName.trim().length > 0 && goal.trim().length > 0 && !busy

  return (
    <Shell title="Project Brief" back={() => navigate('/brand-dashboard?tab=collabs')}>
      <h1 className="text-xl font-extrabold text-gray-900 mb-6">Project Brief</h1>

      {/* Collab summary pill */}
      <div className="flex items-center gap-3 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-4">
        <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
          style={{ backgroundColor: '#7c3aed22', color: '#7c3aed' }}>
          {creatorName[0] || 'C'}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-900 truncate">{creatorName}</p>
          <p className="text-xs text-gray-400 truncate">{service}{request.timeline ? ` · ${request.timeline}` : ''}</p>
        </div>
        <p className="text-base font-extrabold" style={{ color: darkPurple }}>{fmt(request.total_amount)}</p>
      </div>

      <div className="flex items-start gap-3 bg-green-50 border border-green-200 rounded-2xl p-4 mb-6">
        <ShieldCheck className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-green-800">Payment secured</p>
          <p className="text-xs text-green-600 mt-0.5">{creatorName} will see your request only after you send this brief.</p>
        </div>
      </div>

      <p className="text-sm text-gray-500 leading-relaxed mb-6">
        Tell the creator what you need so they can deliver exactly what works for your brand.
      </p>

      <div className="space-y-5">
        <Field label="Product or Service" required>
          <input
            className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-3 text-sm text-gray-900 outline-none focus:border-purple-400"
            placeholder="e.g. Glow Serum by Zuri Skincare"
            maxLength={200}
            value={productName}
            onChange={e => setProductName(stripInjection(e.target.value))}
          />
        </Field>

        <Field label="What's your goal?" required>
          <input
            className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-3 text-sm text-gray-900 outline-none focus:border-purple-400"
            placeholder="e.g. Drive awareness and sales on Instagram"
            maxLength={1000}
            value={goal}
            onChange={e => setGoal(stripInjection(e.target.value))}
          />
        </Field>

        <Field label="Instructions & Key Points">
          <textarea
            className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-3 text-sm text-gray-900 outline-none focus:border-purple-400 h-28 resize-none"
            placeholder="Key messages, dos and don'ts, hashtags, links to include…"
            maxLength={3000}
            value={instructions}
            onChange={e => setInstructions(stripInjection(e.target.value))}
          />
        </Field>

        <Field label="Delivery deadline (optional)">
          <input
            type="date"
            className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-3 text-sm text-gray-900 outline-none focus:border-purple-400"
            min={new Date().toISOString().slice(0, 10)}
            value={deadline}
            onChange={e => setDeadline(e.target.value)}
          />
          <p className="mt-1.5 text-xs" style={{ color: 'rgba(15,0,32,0.45)' }}>
            The date you've agreed the work should be delivered by. You both see it on the collab.
          </p>
        </Field>
      </div>

      {error && (
        <div className="rounded-2xl p-4 mt-6 text-sm" role="alert" style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>
          {error}
        </div>
      )}

      <button
        onClick={() => act('submit')}
        disabled={!canSubmit}
        className="w-full mt-8 flex items-center justify-center gap-2 py-4 rounded-2xl text-white text-sm font-bold transition-opacity disabled:opacity-40"
        style={{ backgroundColor: darkPurple }}
      >
        {busy === 'submit' ? 'Sending…' : 'Send Brief to Creator'}
        {busy !== 'submit' && <ArrowRight className="w-4 h-4" />}
      </button>

      <button
        onClick={() => { setError(''); setConfirmingCancel(true) }}
        disabled={!!busy}
        className="w-full mt-4 py-2 text-sm font-medium underline underline-offset-4 transition-colors disabled:opacity-40 hover:text-gray-700"
        style={{ color: '#6b7280', background: 'none', border: 'none', cursor: 'pointer' }}
      >
        Cancel booking
      </button>
    </Shell>
  )
}

function Shell({ title = 'Project Brief', back, children }) {
  const navigate = useNavigate()
  return (
    <div className="min-h-screen bg-white">
      <Helmet><title>{`${title} | Brandior`}</title></Helmet>
      <Navbar />
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <button
          onClick={back || (() => navigate('/brand-dashboard?tab=collabs'))}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 mb-6 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          Back
        </button>
        {children}
      </div>
    </div>
  )
}

function Field({ label, required, children }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-gray-800 mb-2">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  )
}

function Navbar() {
  return (
    <nav className="sticky top-0 z-50 bg-white border-b border-gray-100 shadow-sm">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <img src="/brandior-logo-dark.png" alt="Brandior" className="h-7 w-auto" />
        </Link>
      </div>
    </nav>
  )
}
