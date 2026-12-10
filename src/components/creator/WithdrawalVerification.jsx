import { useEffect, useRef, useState } from 'react'
import { ShieldCheck, Loader2, AlertTriangle, CheckCircle, ExternalLink, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { getWithdrawalVerificationStatus } from '../../lib/withdrawalVerification'
import SecretNumberInput from './SecretNumberInput'
import { getMyPrivateProfile } from '../../lib/profile'

const darkPurple = '#4c1d95'

// Identity verification INSIDE the withdrawal journey — the only verification entry point on the web.
// Shown only after request_withdrawal() said 'verification_required' (earnings ready + withdrawal requested).
// Order: Rubies BVN → Rubies NIN (one form, checked one after the other by rubies-kyc) → IdentifyOrg.
// Nothing runs on open/refresh: every paid check starts only from a button press, and the server refuses
// anything outside an open withdrawal request (and repeated taps while a check is running).
export default function WithdrawalVerification({ request, onVerified, onClose }) {
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [dob, setDob] = useState('')
  const [phone, setPhone] = useState('')
  const [bvn, setBvn] = useState('')
  const [nin, setNin] = useState('')
  const [idorgOpened, setIdorgOpened] = useState(false)
  const busyRef = useRef(false)

  async function refresh() {
    const s = await getWithdrawalVerificationStatus()
    setStatus(s)
    setLoading(false)
    if (s?.verified) onVerified?.()
    return s
  }

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const [{ data: legal }, { data: priv }] = await Promise.all([
        // Legal name: only a name the provider already verified for this user. Never the display name.
        supabase.from('identity_verifications').select('verified_first_name, verified_last_name')
          .eq('user_id', user.id).eq('status', 'verified').order('verified_at', { ascending: false }).limit(1).maybeSingle(),
        getMyPrivateProfile(),
      ])
      if (cancelled) return
      if (legal?.verified_first_name) setFirst(legal.verified_first_name)
      if (legal?.verified_last_name) setLast(legal.verified_last_name)
      if (priv?.phone) setPhone(priv.phone)
      await refresh()
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stages = status?.stages || {}
  const needBvn = stages.rubies_bvn !== 'verified'
  const needNin = stages.rubies_nin !== 'verified'
  const idorgStatus = stages.identifyorg
  const step = needBvn || needNin ? 'rubies' : status?.verified ? 'done' : 'identifyorg'

  function formatDob(raw) {
    const d = raw.replace(/\D/g, '').slice(0, 8)
    if (d.length <= 2) return d
    if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
    return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
  }

  async function callFn(name, body) {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) throw new Error('Please sign in again.')
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    })
    const out = await res.json().catch(() => ({}))
    return { ok: res.ok, out }
  }

  async function submitRubies() {
    if (busyRef.current) return
    setError('')
    if (!first.trim() || !last.trim()) { setError('Enter your legal first and last name exactly as on your BVN / NIN.'); return }
    if (dob.length < 10) { setError('Enter your date of birth (DD/MM/YYYY).'); return }   // also needed to open your wallet
    if (!phone.trim()) { setError('Enter your phone number.'); return }
    if (needBvn && bvn.length !== 11) { setError('Enter your 11-digit BVN.'); return }
    if (needNin && nin.length !== 11) { setError('Enter your 11-digit NIN.'); return }
    busyRef.current = true; setBusy(true)
    try {
      const [d, m, y] = dob.split('/')
      const { ok, out } = await callFn('rubies-kyc', {
        firstName: first.trim(), lastName: last.trim(), dob: `${y}-${m}-${d}`,
        phoneNumber: phone.replace(/\D/g, ''), bvn: needBvn ? bvn : undefined, nin: needNin ? nin : undefined,
      })
      if (!ok || !out.ok) setError(out.message || out.error || 'Verification failed. Check your details and try again.')
      setBvn(''); setNin('')
      await refresh()
    } catch (e) {
      setError(e.message || 'Verification failed. Please try again.')
    } finally {
      busyRef.current = false; setBusy(false)
    }
  }

  async function startIdentifyOrg() {
    if (busyRef.current) return
    setError('')
    busyRef.current = true; setBusy(true)
    try {
      const { ok, out } = await callFn('identifyorg-kyc', {})
      if (out.already_verified) { await refresh(); return }
      if (!ok || !out.applicant_url) { setError(out.message || out.error || 'Could not start the ID check. Please try again.'); return }
      window.open(out.applicant_url, '_blank', 'noopener')
      setIdorgOpened(true)
      await refresh()
    } catch (e) {
      setError(e.message || 'Could not start the ID check. Please try again.')
    } finally {
      busyRef.current = false; setBusy(false)
    }
  }

  const expires = request?.expires_at
    ? new Date(request.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : null
  const input = 'w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none'
  const label = 'block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5'

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-black text-lg" style={{ color: '#0F0020' }}>Verify to withdraw</p>
          <p className="text-xs text-brand-dark/50 mt-1 leading-relaxed">
            You have earnings ready to withdraw. Before we pay out for the first time, our licensed payment partner
            must confirm your identity — a one-time check: BVN, then NIN, then a quick ID check.
            {expires ? ` Complete it by ${expires}; after that, just press Withdraw again.` : ''}
          </p>
        </div>
        {onClose && <button onClick={onClose} aria-label="Close" className="p-1 rounded-full hover:bg-gray-100"><X className="w-4 h-4" /></button>}
      </div>

      <ol className="flex gap-2 text-[11px] font-bold">
        {[['BVN', !needBvn], ['NIN', !needNin], ['ID check', idorgStatus === 'verified']].map(([t, done], i) => (
          <li key={t} className="flex-1 rounded-full px-3 py-1.5 text-center"
            style={{ backgroundColor: done ? '#dcfce7' : '#f5f3ff', color: done ? '#166534' : darkPurple }}>
            {done ? '✓ ' : `${i + 1}. `}{t}
          </li>
        ))}
      </ol>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl text-sm bg-red-50 text-red-700">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" /><span>{error}</span>
        </div>
      )}

      {loading && <div className="flex items-center gap-2 text-sm text-brand-dark/40 py-4"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>}

      {!loading && step === 'rubies' && (
        <div className="space-y-4">
          <p className="text-xs text-brand-dark/50">Use your legal name exactly as on your BVN / NIN. It does not change your Brandior profile name. Numbers are sent only to the payment partner and are never stored in full.</p>
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className={label}>Legal first name</label><input value={first} onChange={e => setFirst(e.target.value)} className={input} style={{ borderColor: '#e9d5ff' }} autoComplete="given-name" /></div>
            <div><label className={label}>Legal last name</label><input value={last} onChange={e => setLast(e.target.value)} className={input} style={{ borderColor: '#e9d5ff' }} autoComplete="family-name" /></div>
            <div><label className={label}>Date of birth</label><input value={dob} onChange={e => setDob(formatDob(e.target.value))} placeholder="DD/MM/YYYY" maxLength={10} className={input} style={{ borderColor: '#e9d5ff' }} /></div>
            <div><label className={label}>Phone number</label><input value={phone} onChange={e => setPhone(e.target.value)} type="tel" className={input} style={{ borderColor: '#e9d5ff' }} /></div>
          </div>
          {needBvn && (
            <div>
              <label className={label}>Step 1 · BVN</label>
              <SecretNumberInput value={bvn} onChange={e => setBvn(e.target.value.replace(/\D/g, '').slice(0, 11))} label="BVN" placeholder="11 digits" maxLength={11} className={input} style={{ borderColor: '#e9d5ff' }} />
              <p className="text-xs text-brand-dark/40 mt-1.5">Dial *565*0# on your bank-registered number to get your BVN.</p>
            </div>
          )}
          {needNin && (
            <div>
              <label className={label}>Step 2 · NIN</label>
              <SecretNumberInput value={nin} onChange={e => setNin(e.target.value.replace(/\D/g, '').slice(0, 11))} label="NIN" placeholder="11 digits" maxLength={11} className={input} style={{ borderColor: '#e9d5ff' }} />
              <p className="text-xs text-brand-dark/40 mt-1.5">Dial *346# to retrieve your NIN from NIMC.</p>
            </div>
          )}
          <button onClick={submitRubies} disabled={busy}
            className="flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: darkPurple }}>
            {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Verifying…</> : <><ShieldCheck className="w-4 h-4" /> Verify {needBvn ? 'BVN' : ''}{needBvn && needNin ? ' and ' : ''}{needNin ? 'NIN' : ''}</>}
          </button>
        </div>
      )}

      {!loading && step === 'identifyorg' && (
        <div className="space-y-3">
          <p className="text-sm text-brand-dark/70">Step 3 · A short ID check with IdentifyOrg opens in a new tab.</p>
          {(idorgOpened || ['pending', 'review', 'awaiting_funds'].includes(idorgStatus)) ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 p-3 rounded-xl text-sm" style={{ backgroundColor: '#fffbeb', color: '#92400e' }}>
                <Loader2 className="w-4 h-4 flex-shrink-0 mt-0.5 animate-spin" />
                <span>We're waiting for the result of your ID check. This usually takes a few minutes — you can close this and press Withdraw again later.</span>
              </div>
              <div className="flex gap-2 flex-wrap">
                <button onClick={refresh} disabled={busy} className="px-5 py-2 rounded-full text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: darkPurple }}>I've finished — check again</button>
                <button onClick={startIdentifyOrg} disabled={busy} className="flex items-center gap-1.5 px-5 py-2 rounded-full text-sm font-bold disabled:opacity-50" style={{ border: `1.5px solid ${darkPurple}`, color: darkPurple }}>
                  <ExternalLink className="w-4 h-4" /> Reopen ID check
                </button>
              </div>
            </div>
          ) : (
            <button onClick={startIdentifyOrg} disabled={busy}
              className="flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: darkPurple }}>
              {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Opening…</> : <><ExternalLink className="w-4 h-4" /> Start ID check</>}
            </button>
          )}
        </div>
      )}

      {!loading && step === 'done' && (
        <div className="flex items-center gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
          <CheckCircle className="w-6 h-6 text-emerald-500" />
          <p className="text-sm font-semibold text-emerald-800">You're verified. Continue with your withdrawal.</p>
        </div>
      )}
    </div>
  )
}
