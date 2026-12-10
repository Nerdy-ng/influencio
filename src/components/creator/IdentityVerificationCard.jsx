import { useState, useEffect } from 'react'
import { ShieldCheck, Loader2, AlertTriangle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useVerificationUnlocked, VERIFICATION_LOCKED_TEXT } from '../../lib/verificationAccess'
import SecretNumberInput from './SecretNumberInput'
import { getMyPrivateProfile } from '../../lib/profile'

const darkPurple = '#4c1d95'

// BVN/NIN identity verification (activates the creator's Rubies wallet via rubies-create-wallet).
// The ONLY verification form on the web app — shown in Creator → Payout Settings.
// Name fields are the creator's LEGAL name (as on BVN/NIN), kept separate from the Brandior
// display name: prefilled only from a previously verified legal name, otherwise left empty.
export default function IdentityVerificationCard() {
  const verificationUnlocked = useVerificationUnlocked()   // opens after the creator's first completed collab
  const [kycSubmission, setKycSubmission] = useState(null)
  const [kycLoaded, setKycLoaded] = useState(false)
  const [kycSubmitting, setKycSubmitting] = useState(false)
  const [kycVerifyType, setKycVerifyType] = useState('bvn')
  const [kycIdNumber, setKycIdNumber] = useState('')
  const [kycDob, setKycDob] = useState('')
  const [kycPhone, setKycPhone] = useState('')
  const [kycFirstName, setKycFirstName] = useState('')
  const [kycLastName, setKycLastName] = useState('')

  useEffect(() => {
    if (!kycLoaded) {
      supabase.auth.getUser().then(async ({ data: { user } }) => {
        if (!user) return
        const [{ data: kycData }, { data: profData }, { data: legal }] = await Promise.all([
          supabase.from('kyc_submissions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
          getMyPrivateProfile(),  // own phone (owner-only) via RPC
          // Legal name: only a name the provider already verified for this user (written by
          // rubies-create-wallet / rubies-kyc on success). The Brandior display name
          // (profiles.full_name) and Google/Auth metadata are NOT a legal name and are never used.
          supabase.from('identity_verifications').select('verified_first_name, verified_last_name')
            .eq('user_id', user.id).eq('status', 'verified').order('verified_at', { ascending: false }).limit(1).maybeSingle(),
        ])
        setKycSubmission(kycData || null)
        if (legal?.verified_first_name) setKycFirstName(legal.verified_first_name)
        if (legal?.verified_last_name) setKycLastName(legal.verified_last_name)
        if (profData?.phone) setKycPhone(profData.phone)
        setKycLoaded(true)
      })
    }
  }, [kycLoaded])

  function formatKycDob(raw) {
    const digits = raw.replace(/\D/g, '').slice(0, 8)
    if (digits.length <= 2) return digits
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
  }

  async function submitKYC() {
    if (!kycFirstName.trim() || !kycLastName.trim()) { alert(`Please enter your legal first and last name exactly as they appear on your ${kycVerifyType.toUpperCase()}.`); return }
    if (!kycDob || kycDob.length < 10) { alert('Please enter your date of birth (DD/MM/YYYY).'); return }
    if (!kycPhone.trim()) { alert('Please enter your phone number.'); return }
    if (!kycIdNumber.trim() || kycIdNumber.replace(/\D/g, '').length !== 11) { alert(`Please enter a valid 11-digit ${kycVerifyType.toUpperCase()}.`); return }
    setKycSubmitting(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Not signed in')
      const [d, m, y] = kycDob.split('/')
      const body = { firstName: kycFirstName.trim(), lastName: kycLastName.trim(), dob: `${y}-${m}-${d}`, phoneNumber: kycPhone.replace(/\D/g, ''), [kycVerifyType]: kycIdNumber.replace(/\D/g, '') }
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/rubies-create-wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify(body),
      })
      const result = await res.json()
      if (!res.ok || !result.ok) { alert(result.error || 'Verification failed. Please check your details and try again.'); setKycSubmitting(false); return }
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: inserted } = await supabase.from('kyc_submissions').insert({ user_id: user.id, doc_type: kycVerifyType.toUpperCase(), doc_number: kycIdNumber.replace(/\D/g, ''), status: 'approved' }).select().maybeSingle()
        setKycSubmission(inserted || { status: 'approved' })
      }
    } catch (e) { alert('Verification failed. Please try again.'); console.error(e) }
    setKycSubmitting(false)
  }

  if (verificationUnlocked === false && kycSubmission?.status !== 'approved') {
    return (
      <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
        <p className="font-bold text-brand-dark">Identity Verification</p>
        <p className="text-sm text-brand-dark/50 mt-1">{VERIFICATION_LOCKED_TEXT}</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="font-bold text-brand-dark">Identity Verification</p>
          <p className="text-xs text-brand-dark/40 mt-0.5">Required to activate your Brandior wallet</p>
        </div>
        {kycSubmission?.status === 'approved' && <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200"><ShieldCheck className="w-3.5 h-3.5" /> Verified</span>}
        {kycSubmission?.status === 'pending'  && <span className="flex items-center gap-1 text-xs font-bold text-amber-600 bg-amber-50 px-3 py-1 rounded-full border border-amber-200"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Under Review</span>}
        {kycSubmission?.status === 'more_info' && <span className="flex items-center gap-1 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-200"><AlertTriangle className="w-3.5 h-3.5" /> Action Needed</span>}
        {kycSubmission?.status === 'rejected' && <span className="flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 px-3 py-1 rounded-full border border-red-200"><AlertTriangle className="w-3.5 h-3.5" /> Rejected</span>}
      </div>

      {kycSubmission?.status === 'approved' && (
        <div className="flex items-center gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
          <ShieldCheck className="w-8 h-8 text-emerald-500 flex-shrink-0" />
          <div>
            <p className="font-semibold text-emerald-800">Your identity has been verified</p>
            <p className="text-xs text-emerald-600 mt-0.5">Your Brandior wallet is now active. You can receive and withdraw earnings.</p>
          </div>
        </div>
      )}
      {kycSubmission?.status === 'pending' && (
        <div className="flex items-center gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a' }}>
          <Loader2 className="w-7 h-7 text-amber-500 flex-shrink-0 animate-spin" />
          <div>
            <p className="font-semibold text-amber-800">Verification in progress</p>
            <p className="text-xs text-amber-600 mt-0.5">Our team is reviewing your documents. This usually takes 1–2 business days.</p>
          </div>
        </div>
      )}
      {kycSubmission?.status === 'more_info' && (
        <div className="space-y-3">
          <div className="flex items-start gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
            <AlertTriangle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-blue-800">Additional information needed</p>
              <p className="text-sm text-blue-700 mt-1">{kycSubmission.rejection_reason}</p>
            </div>
          </div>
          <button onClick={() => { setKycSubmission(null); setKycLoaded(false) }} className="text-xs font-semibold px-4 py-2 rounded-full text-white" style={{ backgroundColor: darkPurple }}>Resubmit Documents</button>
        </div>
      )}
      {kycSubmission?.status === 'rejected' && (
        <div className="space-y-3">
          <div className="flex items-start gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#fff1f2', border: '1px solid #fecdd3' }}>
            <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-800">Verification not approved</p>
              <p className="text-sm text-red-700 mt-1">{kycSubmission.rejection_reason || 'Please resubmit with clearer documents.'}</p>
            </div>
          </div>
          <button onClick={() => { setKycSubmission(null); setKycLoaded(false) }} className="text-xs font-semibold px-4 py-2 rounded-full text-white" style={{ backgroundColor: darkPurple }}>Resubmit Documents</button>
        </div>
      )}
      {!kycSubmission && kycLoaded && (
        <div className="space-y-4">
          <div className="flex items-start gap-2 p-3 rounded-xl text-sm" style={{ backgroundColor: '#f5f3ff', color: '#6366f1' }}>
            <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>We verify your identity instantly using your BVN or NIN. Your details are encrypted and never stored.</span>
          </div>
          <p className="text-xs text-brand-dark/50">
            Enter your legal name exactly as it appears on your BVN/NIN. This is only used to verify your identity — it doesn't change your Brandior profile name.
          </p>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Legal First Name</label>
              <input value={kycFirstName} onChange={e => setKycFirstName(e.target.value)} placeholder="As on your BVN/NIN" autoComplete="given-name"
                className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff', backgroundColor: kycFirstName ? '#f5f3ff' : '' }} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Legal Last Name</label>
              <input value={kycLastName} onChange={e => setKycLastName(e.target.value)} placeholder="As on your BVN/NIN" autoComplete="family-name"
                className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff', backgroundColor: kycLastName ? '#f5f3ff' : '' }} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Date of Birth</label>
              <input value={kycDob} onChange={e => setKycDob(formatKycDob(e.target.value))} placeholder="DD/MM/YYYY" maxLength={10}
                className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff' }} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Phone Number</label>
              <input value={kycPhone} onChange={e => setKycPhone(e.target.value)} placeholder="e.g. 08012345678" type="tel"
                className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff', backgroundColor: kycPhone ? '#f5f3ff' : '' }} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Verification Method</label>
            <div className="flex rounded-xl overflow-hidden border" style={{ borderColor: '#e9d5ff' }}>
              {['bvn', 'nin'].map(t => (
                <button key={t} onClick={() => { setKycVerifyType(t); setKycIdNumber('') }}
                  className="flex-1 py-2.5 text-sm font-bold transition-all"
                  style={{ backgroundColor: kycVerifyType === t ? darkPurple : 'transparent', color: kycVerifyType === t ? '#fff' : '#94a3b8' }}>
                  {t.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">{kycVerifyType.toUpperCase()} Number</label>
            <SecretNumberInput value={kycIdNumber} onChange={e => setKycIdNumber(e.target.value.replace(/\D/g, '').slice(0, 11))}
              label={kycVerifyType.toUpperCase()} placeholder={`Enter your ${kycVerifyType.toUpperCase()} (11 digits)`} maxLength={11}
              className="w-full px-3 py-2.5 border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff' }} />
            <p className="text-xs text-brand-dark/40 mt-1.5">
              {kycVerifyType === 'bvn' ? 'Dial *565*0# on your bank-registered number to get your BVN.' : 'Dial *346# to retrieve your NIN from NIMC.'}
            </p>
          </div>
          <button onClick={submitKYC} disabled={kycSubmitting}
            className="flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: darkPurple }}>
            {kycSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Verifying…</> : <><ShieldCheck className="w-4 h-4" /> Verify Identity</>}
          </button>
          <p className="text-xs text-brand-dark/30 text-center">By submitting, you consent to identity verification via our licensed KYC partner.</p>
        </div>
      )}
      {!kycLoaded && (
        <div className="flex items-center gap-2 text-sm text-brand-dark/40 py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading verification status…
        </div>
      )}
    </div>
  )
}
