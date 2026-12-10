import { useState, useEffect } from 'react'
import { ShieldCheck, Loader2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { getMyPrivateProfile } from '../../lib/profile'
import SecretNumberInput from '../creator/SecretNumberInput'

const darkPurple = '#4c1d95'

// Brand identity verification — required before a brand can pay for a collab (hire-pay and
// collab-pay both return kyc_required otherwise). Uses the existing rubies-kyc Edge Function, the
// same server path the mobile app uses: it validates BVN/NIN with Rubies and sets
// profiles.identity_verified server-side. Nothing sensitive is stored in the browser.
export default function BrandIdentityVerificationCard({ onVerified }) {
  const [loaded, setLoaded] = useState(false)
  const [verified, setVerified] = useState(false)
  const [type, setType] = useState('bvn')
  const [idNumber, setIdNumber] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [dob, setDob] = useState('')            // DD/MM/YYYY
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoaded(true); return }
      // identity_verified is owner-only: read via get_my_private_profile()
      const { data } = await getMyPrivateProfile()
      setVerified(!!data?.identity_verified)
      setLoaded(true)
    })()
  }, [])

  function formatDob(raw) {
    const d = raw.replace(/\D/g, '').slice(0, 8)
    if (d.length <= 2) return d
    if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
    return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
  }

  async function submit() {
    setError('')
    if (!firstName.trim() || !lastName.trim()) { setError(`Enter your legal first and last name exactly as on your ${type.toUpperCase()}.`); return }
    if (type === 'bvn' && dob.length !== 10) { setError('Enter your date of birth (DD/MM/YYYY).'); return }
    if (idNumber.length !== 11) { setError(`Enter a valid 11-digit ${type.toUpperCase()}.`); return }
    setSubmitting(true)
    try {
      const [d, m, y] = dob.split('/')
      const body = { firstName: firstName.trim(), lastName: lastName.trim(), [type]: idNumber, ...(dob.length === 10 ? { dob: `${y}-${m}-${d}` } : {}) }
      const { data, error: fnError } = await supabase.functions.invoke('rubies-kyc', { body })
      // rubies-kyc answers { success: true } on a verified identity.
      if (fnError || !(data?.success || data?.ok)) {
        let msg = data?.error
        if (!msg) { try { msg = (await fnError?.context?.json?.())?.error } catch { /* not JSON */ } }
        setError(msg || 'Verification failed. Check your details and try again.')
        return
      }
      setVerified(true)
      setIdNumber('')
      onVerified?.()
    } catch {
      setError('Verification failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!loaded) return null
  if (verified) {
    return (
      <div className="flex items-center gap-3 p-4 rounded-2xl mb-6" style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
        <ShieldCheck className="w-6 h-6 text-emerald-500 flex-shrink-0" />
        <p className="text-sm font-semibold text-emerald-800">Identity verified — you can book creators.</p>
      </div>
    )
  }

  const input = 'w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none'
  return (
    <div id="verify-identity" className="rounded-2xl p-6 shadow-sm mb-6" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
      <p className="font-bold text-brand-dark">Verify your identity</p>
      <p className="text-xs text-brand-dark/50 mt-0.5 mb-4">Required before you can pay for a collaboration. Your BVN/NIN is checked by our licensed KYC partner and is not stored by Brandior.</p>
      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="Legal first name" className={input} style={{ borderColor: '#e9d5ff' }} />
        <input value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Legal last name" className={input} style={{ borderColor: '#e9d5ff' }} />
      </div>
      <div className="flex rounded-xl overflow-hidden border mb-3" style={{ borderColor: '#e9d5ff' }}>
        {['bvn', 'nin'].map(t => (
          <button key={t} type="button" onClick={() => { setType(t); setIdNumber('') }}
            className="flex-1 py-2.5 text-sm font-bold"
            style={{ backgroundColor: type === t ? darkPurple : 'transparent', color: type === t ? '#fff' : '#94a3b8' }}>
            {t.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="mb-3">
        <SecretNumberInput value={idNumber} onChange={e => setIdNumber(e.target.value.replace(/\D/g, '').slice(0, 11))}
          label={type.toUpperCase()} placeholder={`${type.toUpperCase()} (11 digits)`} className={input} style={{ borderColor: '#e9d5ff' }} />
      </div>
      {type === 'bvn' && (
        <input value={dob} onChange={e => setDob(formatDob(e.target.value))} placeholder="Date of birth (DD/MM/YYYY)" inputMode="numeric"
          className={`${input} mb-3`} style={{ borderColor: '#e9d5ff' }} />
      )}
      {error && <p className="text-xs text-red-500 mb-3" role="alert">{error}</p>}
      <button onClick={submit} disabled={submitting}
        className="flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold text-white disabled:opacity-50" style={{ backgroundColor: darkPurple }}>
        {submitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Verifying…</> : <><ShieldCheck className="w-4 h-4" /> Verify identity</>}
      </button>
    </div>
  )
}
