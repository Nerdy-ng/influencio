import { useState, useEffect, useCallback } from 'react'
import { ShieldCheck, Loader2, AlertTriangle, ExternalLink, CheckCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import SecretNumberInput from './SecretNumberInput'
import { getMyPrivateProfile } from '../../lib/profile'

const darkPurple = '#4c1d95'

// Three mandatory verification stages before a creator can withdraw:
//   1. Rubies BVN   2. Rubies NIN   (both submitted to rubies-kyc; a stage already verified is skipped)
//   3. IdentifyOrg  (identifyorg-kyc returns a hosted link; the result arrives by webhook and is
//                    confirmed server-side through IdentifyOrg's status API)
// Status comes from creator_verifications (server-written; the creator can read their own rows).
// Full BVN/NIN numbers are sent only to rubies-kyc and are never stored by the app.
// The shown name fields are the creator's LEGAL name (as on BVN/NIN), never the Brandior display name.
const STAGES = [
  { key: 'rubies_bvn',  label: 'BVN' },
  { key: 'rubies_nin',  label: 'NIN' },
  { key: 'identifyorg', label: 'IdentifyOrg' },
]

const STATUS_STYLE = {
  verified:       { text: 'Verified',          cls: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  pending:        { text: 'Pending',           cls: 'text-amber-600 bg-amber-50 border-amber-200' },
  review:         { text: 'Under Review',      cls: 'text-amber-600 bg-amber-50 border-amber-200' },
  awaiting_funds: { text: 'Under Review',      cls: 'text-amber-600 bg-amber-50 border-amber-200' },
  failed:         { text: 'Not Approved',      cls: 'text-red-600 bg-red-50 border-red-200' },
  expired:        { text: 'Expired',           cls: 'text-red-600 bg-red-50 border-red-200' },
  revoked:        { text: 'Suspended',         cls: 'text-red-600 bg-red-50 border-red-200' },
  none:           { text: 'Not Started',       cls: 'text-slate-500 bg-slate-50 border-slate-200' },
}

function effectiveStatus(row) {
  if (!row) return 'none'
  if (row.status === 'verified' && row.expires_at && new Date(row.expires_at) <= new Date()) return 'expired'
  return row.status
}

export default function IdentityVerificationCard() {
  const [loaded, setLoaded] = useState(false)
  const [rows, setRows] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [ioLoading, setIoLoading] = useState(false)
  const [error, setError] = useState('')
  const [bvn, setBvn] = useState('')
  const [nin, setNin] = useState('')
  const [dob, setDob] = useState('')
  const [phone, setPhone] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const [{ data: stageRows }, { data: profData }, { data: legal }] = await Promise.all([
      supabase.from('creator_verifications').select('stage, status, expires_at, id_last4').eq('user_id', user.id),
      getMyPrivateProfile(),  // own phone (owner-only) via RPC
      supabase.from('identity_verifications').select('verified_first_name, verified_last_name')
        .eq('user_id', user.id).eq('status', 'verified').order('verified_at', { ascending: false }).limit(1).maybeSingle(),
    ])
    const byStage = {}
    for (const r of stageRows || []) byStage[r.stage] = r
    setRows(byStage)
    if (legal?.verified_first_name) setFirstName(f => f || legal.verified_first_name)
    if (legal?.verified_last_name) setLastName(l => l || legal.verified_last_name)
    if (profData?.phone) setPhone(p => p || profData.phone)
    setLoaded(true)
  }, [])

  useEffect(() => { load() }, [load])

  // Refresh when the server updates a stage (e.g. the IdentifyOrg webhook confirms the result).
  useEffect(() => {
    let channel = null
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      channel = supabase.channel('creator-verifications-' + user.id)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'creator_verifications', filter: `user_id=eq.${user.id}` }, () => load())
        .subscribe()
    })
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [load])

  const st = (k) => effectiveStatus(rows[k])
  const needBvn = st('rubies_bvn') !== 'verified'
  const needNin = st('rubies_nin') !== 'verified'
  const rubiesDone = !needBvn && !needNin
  const ioStatus = st('identifyorg')
  const allDone = rubiesDone && ioStatus === 'verified'
  const suspended = STAGES.some(s => st(s.key) === 'revoked')

  function formatDob(raw) {
    const digits = raw.replace(/\D/g, '').slice(0, 8)
    if (digits.length <= 2) return digits
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
  }

  async function submitRubies() {
    setError('')
    if (!firstName.trim() || !lastName.trim()) { setError('Enter your legal first and last name exactly as they appear on your BVN/NIN.'); return }
    if (!dob || dob.length < 10) { setError('Enter your date of birth (DD/MM/YYYY).'); return }
    if (!phone.trim()) { setError('Enter your phone number.'); return }
    if (needBvn && bvn.replace(/\D/g, '').length !== 11) { setError('Enter your 11-digit BVN.'); return }
    if (needNin && nin.replace(/\D/g, '').length !== 11) { setError('Enter your 11-digit NIN.'); return }
    setSubmitting(true)
    try {
      const [d, m, y] = dob.split('/')
      const body = { firstName: firstName.trim(), lastName: lastName.trim(), dob: `${y}-${m}-${d}`, phoneNumber: phone.replace(/\D/g, '') }
      if (needBvn) body.bvn = bvn.replace(/\D/g, '')
      if (needNin) body.nin = nin.replace(/\D/g, '')
      const { data, error: fnError } = await supabase.functions.invoke('rubies-kyc', { body })
      if (fnError) {
        let msg = 'Verification failed. Please check your details and try again.'
        try { const j = await fnError.context.json(); msg = j?.message || j?.error || msg } catch { /* keep default */ }
        setError(msg)
      } else if (!data?.ok) {
        setError(data?.message || data?.error || 'Verification failed. Please check your details and try again.')
      }
    } catch {
      setError('Verification failed. Please try again.')
    }
    setBvn(''); setNin('')
    setSubmitting(false)
    load()
  }

  async function startIdentifyOrg() {
    setError('')
    setIoLoading(true)
    try {
      const { data, error: fnError } = await supabase.functions.invoke('identifyorg-kyc', { body: {} })
      if (fnError) throw fnError
      if (data?.already_verified) { load(); return }
      if (!data?.applicant_url) throw new Error('No verification link returned. Please try again.')
      window.open(data.applicant_url, '_blank', 'noopener,noreferrer')
      load()
    } catch (e) {
      setError(e?.message ?? 'Could not start verification. Please try again.')
    } finally {
      setIoLoading(false)
    }
  }

  const Badge = ({ status }) => {
    const s = STATUS_STYLE[status] ?? STATUS_STYLE.none
    return <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${s.cls}`}>{s.text}</span>
  }

  return (
    <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="font-bold text-brand-dark">Identity Verification</p>
          <p className="text-xs text-brand-dark/40 mt-0.5">BVN, NIN and IdentifyOrg are all required before you can withdraw</p>
        </div>
        {allDone && <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200"><ShieldCheck className="w-3.5 h-3.5" /> Verified</span>}
      </div>

      {!loaded && (
        <div className="flex items-center gap-2 text-sm text-brand-dark/40 py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading verification status…
        </div>
      )}

      {loaded && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {STAGES.map((s, i) => (
              <div key={s.key} className="rounded-xl p-3 text-center" style={{ border: '1px solid #ede9fe', backgroundColor: '#faf5ff' }}>
                <p className="text-[11px] font-semibold text-brand-dark/40 uppercase tracking-widest mb-1">Step {i + 1}</p>
                <p className="text-sm font-bold text-brand-dark mb-1.5">{s.label}</p>
                <Badge status={st(s.key)} />
              </div>
            ))}
          </div>

          {suspended && (
            <div className="flex items-start gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#fff1f2', border: '1px solid #fecdd3' }}>
              <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-700">Your verification has been suspended. Please contact support.</p>
            </div>
          )}

          {allDone && (
            <div className="flex items-center gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
              <ShieldCheck className="w-8 h-8 text-emerald-500 flex-shrink-0" />
              <div>
                <p className="font-semibold text-emerald-800">Your identity has been verified</p>
                <p className="text-xs text-emerald-600 mt-0.5">Earnings become available for withdrawal 7 days after the brand's payment.</p>
              </div>
            </div>
          )}

          {!suspended && !rubiesDone && (
            <div className="space-y-4">
              <div className="flex items-start gap-2 p-3 rounded-xl text-sm" style={{ backgroundColor: '#f5f3ff', color: '#6366f1' }}>
                <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>We verify your BVN and NIN instantly. Your numbers are sent securely to our licensed KYC partner and are never stored by Brandior.</span>
              </div>
              <p className="text-xs text-brand-dark/50">
                Enter your legal name exactly as it appears on your BVN/NIN. This is only used to verify your identity — it doesn't change your Brandior profile name.
              </p>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Legal First Name</label>
                  <input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="As on your BVN/NIN" autoComplete="given-name"
                    className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff', backgroundColor: firstName ? '#f5f3ff' : '' }} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Legal Last Name</label>
                  <input value={lastName} onChange={e => setLastName(e.target.value)} placeholder="As on your BVN/NIN" autoComplete="family-name"
                    className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff', backgroundColor: lastName ? '#f5f3ff' : '' }} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Date of Birth</label>
                  <input value={dob} onChange={e => setDob(formatDob(e.target.value))} placeholder="DD/MM/YYYY" maxLength={10}
                    className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff' }} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Phone Number</label>
                  <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="e.g. 08012345678" type="tel"
                    className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff', backgroundColor: phone ? '#f5f3ff' : '' }} />
                </div>
                {needBvn && (
                  <div>
                    <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">BVN</label>
                    <SecretNumberInput value={bvn} onChange={e => setBvn(e.target.value.replace(/\D/g, '').slice(0, 11))}
                      label="BVN" placeholder="Enter your BVN (11 digits)" maxLength={11}
                      className="w-full px-3 py-2.5 border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff' }} />
                    <p className="text-xs text-brand-dark/40 mt-1.5">Dial *565*0# on your bank-registered number to get your BVN.</p>
                  </div>
                )}
                {needNin && (
                  <div>
                    <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">NIN</label>
                    <SecretNumberInput value={nin} onChange={e => setNin(e.target.value.replace(/\D/g, '').slice(0, 11))}
                      label="NIN" placeholder="Enter your NIN (11 digits)" maxLength={11}
                      className="w-full px-3 py-2.5 border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff' }} />
                    <p className="text-xs text-brand-dark/40 mt-1.5">Dial *346# to retrieve your NIN from NIMC.</p>
                  </div>
                )}
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button onClick={submitRubies} disabled={submitting}
                className="flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: darkPurple }}>
                {submitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Verifying…</> : <><ShieldCheck className="w-4 h-4" /> Verify BVN &amp; NIN</>}
              </button>
              <p className="text-xs text-brand-dark/30 text-center">By submitting, you consent to identity verification via our licensed KYC partner.</p>
            </div>
          )}

          {!suspended && rubiesDone && ioStatus !== 'verified' && (
            <div className="space-y-3">
              <div className="flex items-start gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#f5f3ff', border: '1px solid #ddd6fe' }}>
                <CheckCircle className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-brand-dark">BVN and NIN verified</p>
                  <p className="text-xs text-brand-dark/60 mt-0.5">
                    {ioStatus === 'review' || ioStatus === 'awaiting_funds'
                      ? 'Your IdentifyOrg verification is under review. This page updates automatically.'
                      : ioStatus === 'pending'
                        ? 'Finish the IdentifyOrg verification in the window that opened. This page updates automatically when it completes.'
                        : 'Complete the final step with IdentifyOrg to finish your verification.'}
                  </p>
                </div>
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              {ioStatus !== 'review' && ioStatus !== 'awaiting_funds' && (
                <button onClick={startIdentifyOrg} disabled={ioLoading}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold text-white disabled:opacity-50"
                  style={{ backgroundColor: darkPurple }}>
                  {ioLoading ? <><Loader2 className="w-4 h-4 animate-spin" /> Opening…</> : <><ExternalLink className="w-4 h-4" /> {ioStatus === 'pending' ? 'Continue IdentifyOrg verification' : 'Verify with IdentifyOrg'}</>}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
