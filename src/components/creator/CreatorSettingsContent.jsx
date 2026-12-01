import { useState, useRef, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import SecretNumberInput from './SecretNumberInput'
import {
  Save, X, Edit3, Camera, Eye, EyeOff, Hash, Plus, CheckCircle, Shield,
  ShieldCheck, Loader2, AlertTriangle, Award, Lock, KeyRound, Download,
  ImagePlus,
} from 'lucide-react'

const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '')
const purple = '#7c3aed'
const darkPurple = '#4c1d95'
const pink = '#F72585'

const NICHES = [
  'Beauty & Skincare', 'Fashion & Style', 'Food & Cooking', 'Tech & Gadgets',
  'Fitness & Health', 'Travel', 'Comedy & Entertainment', 'Parenting',
  'Finance & Business', 'Music', 'Gaming', 'Lifestyle', 'Sports', 'Education',
]

const CONTENT_STYLES = [
  { id: 'Talking Head', emoji: '🎙️' },
  { id: 'Voiceover',    emoji: '🔊' },
  { id: 'Aesthetic',    emoji: '✨' },
  { id: 'Tutorial',     emoji: '📚' },
  { id: 'Vlog',         emoji: '🎬' },
  { id: 'Comedy / Skit',emoji: '😂' },
  { id: 'Review',       emoji: '⭐' },
  { id: 'Unboxing',     emoji: '📦' },
]

const CREATOR_TIER_CONFIG = {
  spark:    { label: 'Spark',    color: '#F72585', desc: 'Profile complete. Ready to collaborate with brands.' },
  rising:   { label: 'Rising',   color: '#a78bfa', desc: 'Your first paid collabs done. Brands are noticing you.' },
  pro:      { label: 'Pro',      color: '#60a5fa', desc: 'Consistent track record across multiple brands.' },
  champion: { label: 'Champion', color: '#D4AF37', desc: 'Elite creator status. Among the most trusted on Brandior.' },
}

const NEXT_CREATOR_TIER = {
  spark:    { label: 'Rising',   completions: 3,  brands: 0, color: '#a78bfa' },
  rising:   { label: 'Pro',      completions: 10, brands: 3, color: '#60a5fa' },
  pro:      { label: 'Champion', completions: 25, brands: 6, color: '#D4AF37' },
  champion: null,
}

const SECURITY_QUESTIONS = [
  "What was the name of your first pet?",
  "What is your mother's maiden name?",
  "What city were you born in?",
  "What was the name of your first school?",
  "What is the name of the street you grew up on?",
  "What was your childhood nickname?",
  "What is your oldest sibling's middle name?",
  "What was the make and model of your first car?",
  "What is the name of your favourite childhood friend?",
  "What was the first concert you attended?",
]

const STATES = {
  Nigeria: ['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT Abuja','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'],
  'South Africa': ['Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','Northern Cape','North West','Western Cape'],
  Kenya: ['Baringo','Bomet','Bungoma','Busia','Elgeyo-Marakwet','Embu','Garissa','Homa Bay','Isiolo','Kajiado','Kakamega','Kericho','Kiambu','Kilifi','Kirinyaga','Kisii','Kisumu','Kitui','Kwale','Laikipia','Lamu','Machakos','Makueni','Mandera','Marsabit','Meru','Migori','Mombasa',"Murang'a",'Nairobi','Nakuru','Nandi','Narok','Nyamira','Nyandarua','Nyeri','Samburu','Siaya','Taita-Taveta','Tana River','Tharaka-Nithi','Trans Nzoia','Turkana','Uasin Gishu','Vihiga','Wajir','West Pokot'],
  Ghana: ['Ahafo','Ashanti','Bono','Bono East','Central','Eastern','Greater Accra','North East','Northern','Oti','Savannah','Upper East','Upper West','Volta','Western','Western North'],
}

const emptyProfile = {
  name: '', nickname: '', email: '', handle: '', location: '',
  niches: [], website: '', talentTypes: [], bio: '', initials: '?', avatar: '',
  hashtags: [], contentStyles: [], availableForHire: true, tier: null, rating: 4.2,
  pricing: { type: 'negotiable', rates: [] }, portfolio: [], featuredVideo: '',
  socials: [
    { platform: 'Instagram', handle: '', followers: '', engagement: '', connected: false, color: '#E1306C' },
    { platform: 'TikTok',    handle: '', followers: '', engagement: '', connected: false, color: '#010101' },
    { platform: 'YouTube',   handle: '', followers: '', engagement: '', connected: false, color: '#FF0000' },
    { platform: 'Twitter/X', handle: '', followers: '', engagement: '', connected: false, color: '#1DA1F2' },
    { platform: 'Facebook',  handle: '', followers: '', engagement: '', connected: false, color: '#1877F2' },
  ],
}

function EditableField({ label, value, onChange, placeholder, multiline, isEditing }) {
  return (
    <div>
      <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">{label}</label>
      {isEditing ? (
        multiline ? (
          <textarea value={value} onChange={e => onChange(stripInjection(e.target.value))} rows={3}
            className="w-full px-3 py-2.5 rounded-xl text-sm text-brand-dark outline-none resize-none"
            style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }} placeholder={placeholder} />
        ) : (
          <input type="text" value={value} onChange={e => onChange(stripInjection(e.target.value))}
            className="w-full px-3 py-2.5 rounded-xl text-sm text-brand-dark outline-none"
            style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }} placeholder={placeholder} />
        )
      ) : (
        <p className={`text-sm py-1 ${value ? 'text-brand-dark' : 'text-brand-dark/25 italic'}`}>
          {value || placeholder}
        </p>
      )}
    </div>
  )
}

function AccountSettingsCard({ settingsEditMode, realEmail }) {
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { if (realEmail) setNewEmail(realEmail) }, [realEmail])

  async function handleUpdate() {
    setError('')
    const updates = {}
    if (newEmail && newEmail !== realEmail) updates.email = newEmail
    if (newPassword.length >= 8) updates.password = newPassword
    if (!Object.keys(updates).length) { setError('Nothing to update.'); return }
    setSaving(true)
    const { error: err } = await supabase.auth.updateUser(updates)
    setSaving(false)
    if (err) { setError(err.message); return }
    setSaved(true)
    setNewPassword('')
    setTimeout(() => setSaved(false), 2500)
  }

  return (
    <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
      <p className="font-bold text-brand-dark mb-4">Account Settings</p>
      <div className="space-y-4">
        <div>
          <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Email Address</label>
          {settingsEditMode ? (
            <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="your@email.com"
              className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark outline-none"
              style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }} />
          ) : (
            <p className="text-sm py-1" style={{ color: realEmail ? '#0a0a0a' : 'rgba(10,0,32,0.25)' }}>{realEmail || 'your@email.com'}</p>
          )}
        </div>
        <div>
          <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Change Password</label>
          {settingsEditMode ? (
            <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="New password (min 8 chars)"
              className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark outline-none"
              style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }} />
          ) : (
            <p className="text-sm text-brand-dark/25 italic py-1">••••••••</p>
          )}
        </div>
        {error && <p className="text-xs" style={{ color: '#ef4444' }}>{error}</p>}
        {settingsEditMode && (
          <button onClick={handleUpdate} disabled={saving}
            className="px-5 py-2.5 rounded-full text-sm font-bold text-white flex items-center gap-2 disabled:opacity-60"
            style={{ backgroundColor: saved ? '#16a34a' : darkPurple }}>
            {saving
              ? <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              : saved ? <><CheckCircle className="w-4 h-4" /> Saved!</> : 'Update Account'}
          </button>
        )}
      </div>
    </div>
  )
}

function SecurityCard() {
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [pinVisible, setPinVisible] = useState(false)
  const [pin, setPin] = useState('')
  const [pinConfirm, setPinConfirm] = useState('')
  const [pinError, setPinError] = useState('')
  const [pinSaved, setPinSaved] = useState(false)
  const [questions, setQuestions] = useState([{ q: '', a: '' }, { q: '', a: '' }, { q: '', a: '' }])
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      const m = user.user_metadata || {}
      if (m.securityQuestions) setQuestions(m.securityQuestions)
      if (m.withdrawalPin) setPin(m.withdrawalPin)
    })
  }, [])

  function updateQ(i, field, val) {
    setQuestions(qs => qs.map((q, idx) => idx === i ? { ...q, [field]: val } : q))
  }

  async function handleSave() {
    setError('')
    const incomplete = questions.some(q => (q.q && !q.a) || (!q.q && q.a))
    if (incomplete) { setError('Please provide both a question and answer for each row.'); return }
    setSaving(true)
    await supabase.auth.updateUser({ data: { securityQuestions: questions } })
    setSaving(false)
    setSaved(true)
    setEditing(false)
    setTimeout(() => setSaved(false), 2500)
  }

  async function handleSavePin() {
    setPinError('')
    if (!/^\d{4}$/.test(pin)) { setPinError('PIN must be exactly 4 digits.'); return }
    if (pin !== pinConfirm) { setPinError('PINs do not match.'); return }
    await supabase.auth.updateUser({ data: { withdrawalPin: pin } })
    setPinSaved(true)
    setPinConfirm('')
    setTimeout(() => setPinSaved(false), 2500)
  }

  const usedQs = questions.map(q => q.q).filter(Boolean)

  return (
    <div className="rounded-2xl overflow-hidden shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
      <div className="flex items-center gap-3 px-6 py-5" style={{ background: 'linear-gradient(135deg, #0d0020 0%, #2d0060 100%)' }}>
        <div className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: 'rgba(250,129,18,0.15)' }}>
          <Shield className="w-5 h-5" style={{ color: '#FA8112' }} />
        </div>
        <div>
          <p className="font-bold text-white">Account & Withdrawal Security</p>
          <p className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>Protect your earnings and account from unauthorised access</p>
        </div>
      </div>

      <div className="p-6 space-y-7">
        {/* Security Questions */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4" style={{ color: purple }} />
              <p className="font-semibold text-brand-dark text-sm">Security Questions</p>
            </div>
            {!editing ? (
              <button onClick={() => setEditing(true)}
                className="text-xs font-semibold px-3.5 py-1.5 rounded-full text-white"
                style={{ backgroundColor: darkPurple }}>
                {questions.some(q => q.q) ? 'Edit' : 'Set Up'}
              </button>
            ) : (
              <div className="flex gap-2">
                <button onClick={() => setEditing(false)} className="text-xs font-semibold px-3.5 py-1.5 rounded-full border text-brand-dark/50" style={{ borderColor: '#e9d5ff' }}>Cancel</button>
                <button onClick={handleSave} disabled={saving}
                  className="text-xs font-semibold px-3.5 py-1.5 rounded-full text-white flex items-center gap-1.5 disabled:opacity-60"
                  style={{ backgroundColor: saved ? '#16a34a' : darkPurple }}>
                  {saving ? <span className="w-3 h-3 rounded-full border-2 border-white/30 border-t-white animate-spin" /> : saved ? <><ShieldCheck className="w-3 h-3" /> Saved!</> : 'Save Questions'}
                </button>
              </div>
            )}
          </div>
          <p className="text-xs text-brand-dark/40 mb-4">These questions verify your identity when you forget your password or request a withdrawal.</p>
          {!editing && !questions.some(q => q.q) ? (
            <div className="flex items-center gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#fff7ed', border: '1px solid #fed7aa' }}>
              <AlertTriangle className="w-4 h-4 flex-shrink-0" style={{ color: '#ea580c' }} />
              <p className="text-xs text-orange-700 font-medium">Security questions not set. Your account has limited recovery options.</p>
            </div>
          ) : !editing ? (
            <div className="space-y-2">
              {questions.filter(q => q.q).map((q, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                  <ShieldCheck className="w-4 h-4 flex-shrink-0" style={{ color: '#22c55e' }} />
                  <div className="min-w-0"><p className="text-xs font-semibold text-brand-dark truncate">{q.q}</p><p className="text-xs text-brand-dark/30">Answer set ••••••</p></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, i) => (
                <div key={i} className="p-4 rounded-2xl space-y-2" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
                  <p className="text-[10px] font-bold text-brand-dark/40 uppercase tracking-widest">Question {i + 1}</p>
                  <select value={q.q} onChange={e => updateQ(i, 'q', stripInjection(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl text-sm outline-none" style={{ border: '1px solid #e9d5ff', color: '#1a0030', backgroundColor: 'white' }}>
                    <option value="">— Select a question —</option>
                    {SECURITY_QUESTIONS.filter(sq => !usedQs.includes(sq) || sq === q.q).map(sq => <option key={sq} value={sq}>{sq}</option>)}
                  </select>
                  <input type="text" value={q.a} onChange={e => updateQ(i, 'a', stripInjection(e.target.value))} placeholder="Your answer"
                    className="w-full px-3 py-2.5 rounded-xl text-sm outline-none" style={{ border: '1px solid #e9d5ff', color: '#1a0030', backgroundColor: 'white' }} />
                </div>
              ))}
              {error && <p className="text-xs text-red-500">{error}</p>}
            </div>
          )}
        </div>

        <div style={{ borderTop: '1px solid #e9d5ff' }} />

        {/* Withdrawal PIN */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Lock className="w-4 h-4" style={{ color: purple }} />
            <p className="font-semibold text-brand-dark text-sm">Withdrawal PIN</p>
          </div>
          <p className="text-xs text-brand-dark/40 mb-4">A 4-digit PIN is required every time you request a payout. Keep it private — never share it with anyone.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold text-brand-dark/40 uppercase tracking-widest block mb-1.5">{pin ? 'New PIN' : 'Set PIN'}</label>
              <div className="relative">
                <input type={pinVisible ? 'text' : 'password'} value={pin}
                  onChange={e => { if (/^\d{0,4}$/.test(stripInjection(e.target.value))) setPin(stripInjection(e.target.value)) }}
                  maxLength={4} placeholder="••••"
                  className="w-full px-4 py-3 rounded-xl text-sm outline-none tracking-[0.5em] font-bold"
                  style={{ border: '1.5px solid #e9d5ff', color: '#0F0020', backgroundColor: '#fff' }} />
                <button type="button" onClick={() => setPinVisible(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-dark/30 hover:text-brand-dark/60 transition-colors">
                  {pinVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="text-[10px] font-bold text-brand-dark/40 uppercase tracking-widest block mb-1.5">Confirm PIN</label>
              <input type="password" value={pinConfirm}
                onChange={e => { if (/^\d{0,4}$/.test(stripInjection(e.target.value))) setPinConfirm(stripInjection(e.target.value)) }}
                maxLength={4} placeholder="••••"
                className="w-full px-4 py-3 rounded-xl text-sm outline-none tracking-[0.5em] font-bold"
                style={{ border: '1.5px solid #e9d5ff', color: '#0F0020', backgroundColor: '#fff' }} />
            </div>
          </div>
          {pinError && <p className="text-xs text-red-500 mt-2">{pinError}</p>}
          <button onClick={handleSavePin}
            className="mt-3 flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold text-white transition-colors"
            style={{ backgroundColor: pinSaved ? '#16a34a' : darkPurple }}>
            {pinSaved ? <><ShieldCheck className="w-4 h-4" /> PIN Saved!</> : <><Lock className="w-4 h-4" /> Save PIN</>}
          </button>
        </div>

        <div style={{ borderTop: '1px solid #e9d5ff' }} />

        {/* Safety tips */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="w-4 h-4" style={{ color: '#22c55e' }} />
            <p className="font-semibold text-brand-dark text-sm">Stay Safe on Brandior</p>
          </div>
          <ul className="space-y-2.5">
            {[
              { icon: '🔐', text: 'Never share your password or PIN with anyone — Brandior staff will never ask for them.' },
              { icon: '💸', text: 'Always receive payment through the platform. Off-platform payments are not protected.' },
              { icon: '🚨', text: 'Report any brand asking to pay you directly outside Brandior. Your account may be at risk.' },
              { icon: '📧', text: 'Beware of phishing emails. Brandior only emails from @brandior.africa.' },
              { icon: '🔑', text: 'Use a strong, unique password and update your security questions regularly.' },
            ].map(({ icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-xs text-brand-dark/60 leading-relaxed">
                <span className="flex-shrink-0 text-base">{icon}</span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

export default function CreatorSettingsContent() {
  const [profile, setProfile] = useState(emptyProfile)
  const [settingsEditMode, setSettingsEditMode] = useState(false)
  const [profileSnapshot, setProfileSnapshot] = useState(null)
  const [hashInput, setHashInput] = useState('')
  const [saved, setSaved] = useState(false)
  const [achievementStats, setAchievementStats] = useState({ completions: 0, brands: 0 })

  // Password change
  const [pwForm, setPwForm] = useState({ next: '', confirm: '' })
  const [pwSaving, setPwSaving] = useState(false)
  const [pwMsg, setPwMsg] = useState(null)

  // 2FA
  const [mfaFactor, setMfaFactor] = useState(null)
  const [mfaLoading, setMfaLoading] = useState(false)
  const [mfaEnrolling, setMfaEnrolling] = useState(false)
  const [mfaStep, setMfaStep] = useState(0)
  const [mfaQr, setMfaQr] = useState('')
  const [mfaEnrollId, setMfaEnrollId] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [mfaCodeErr, setMfaCodeErr] = useState('')
  const [mfaMsg, setMfaMsg] = useState(null)

  // KYC
  const [kycSubmission, setKycSubmission] = useState(null)
  const [kycLoaded, setKycLoaded] = useState(false)
  const [kycSubmitting, setKycSubmitting] = useState(false)
  const [kycVerifyType, setKycVerifyType] = useState('bvn')
  const [kycIdNumber, setKycIdNumber] = useState('')
  const [kycDob, setKycDob] = useState('')
  const [kycPhone, setKycPhone] = useState('')
  const [kycFirstName, setKycFirstName] = useState('')
  const [kycLastName, setKycLastName] = useState('')

  // Data export
  const [downloading, setDownloading] = useState(false)

  // Avatar upload
  const avatarFileRef = useRef(null)

  // Load profile data
  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const m = user.user_metadata || {}
      setProfile(p => ({
        ...p,
        email:            user.email || p.email,
        nickname:         m.full_name || m.nickname || p.nickname,
        handle:           m.handle || p.handle,
        bio:              m.bio || p.bio,
        location:         m.location || p.location,
        niches:           m.niches || p.niches,
        website:          m.website || p.website,
        hashtags:         m.hashtags || p.hashtags,
        contentStyles:    m.contentStyles || p.contentStyles,
        availableForHire: m.availableForHire ?? p.availableForHire,
        talentTypes:      m.talentTypes || p.talentTypes,
        pricing:          m.pricing ? { ...m.pricing, rates: (m.pricing.rates || []).map(r => ({ ...r, group: r.group || 'Platform' })) } : p.pricing,
        socials:          m.socials || p.socials,
        name:             m.full_name || m.nickname || p.name,
      }))
      const { data: profileRow } = await supabase.from('profiles').select('portfolio, avatar_url, creator_avatar_url, tier').eq('id', user.id).single()
      if (profileRow) {
        setProfile(p => ({
          ...p,
          portfolio: profileRow.portfolio?.length ? profileRow.portfolio : p.portfolio,
          avatar:    profileRow.avatar_url || profileRow.creator_avatar_url || m.avatar || p.avatar,
          tier:      profileRow.tier || null,
        }))
      }
      supabase.from('collabs').select('brand_id').eq('creator_id', user.id).eq('status', 'completed').eq('payment_status', 'released')
        .then(({ data: paidCollabs }) => {
          if (paidCollabs) setAchievementStats({ completions: paidCollabs.length, brands: new Set(paidCollabs.map(c => c.brand_id)).size })
        })
    })
  }, [])

  // Load MFA and KYC on mount
  useEffect(() => { loadMfa() }, [])
  useEffect(() => {
    if (!kycLoaded) {
      supabase.auth.getUser().then(async ({ data: { user } }) => {
        if (!user) return
        const [{ data: kycData }, { data: profData }] = await Promise.all([
          supabase.from('kyc_submissions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
          supabase.from('profiles').select('full_name, phone').eq('id', user.id).maybeSingle(),
        ])
        setKycSubmission(kycData || null)
        if (profData?.full_name) {
          const parts = profData.full_name.trim().split(/\s+/)
          setKycFirstName(parts[0] ?? '')
          setKycLastName(parts.slice(1).join(' ') || '')
        }
        if (profData?.phone) setKycPhone(profData.phone)
        setKycLoaded(true)
      })
    }
  }, [kycLoaded])

  async function loadMfa() {
    setMfaLoading(true)
    try {
      const { data } = await supabase.auth.mfa.listFactors()
      const verified = (data?.totp || []).find(f => f.status === 'verified')
      setMfaFactor(verified || null)
    } catch {}
    setMfaLoading(false)
  }

  function formatKycDob(raw) {
    const digits = raw.replace(/\D/g, '').slice(0, 8)
    if (digits.length <= 2) return digits
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
  }

  async function submitKYC() {
    if (!kycFirstName.trim() || !kycLastName.trim()) { alert('Please enter your first and last name.'); return }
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

  async function handleChangePassword() {
    if (!pwForm.next || pwForm.next !== pwForm.confirm) { setPwMsg({ type: 'error', text: 'New passwords do not match.' }); return }
    if (pwForm.next.length < 8) { setPwMsg({ type: 'error', text: 'Password must be at least 8 characters.' }); return }
    setPwSaving(true)
    const { error } = await supabase.auth.updateUser({ password: pwForm.next })
    setPwSaving(false)
    if (error) { setPwMsg({ type: 'error', text: error.message }); return }
    setPwMsg({ type: 'success', text: 'Password updated successfully.' })
    setPwForm({ next: '', confirm: '' })
    setTimeout(() => setPwMsg(null), 4000)
  }

  async function handleDownloadCreatorData() {
    setDownloading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not signed in')
      const [{ data: profileRow }, { data: notifications }, { data: collabs }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('collabs').select('*').eq('creator_id', user.id).order('created_at', { ascending: false }),
      ])
      const json = JSON.stringify({ exported_at: new Date().toISOString(), account: { email: user.email, created_at: user.created_at }, profile: profileRow ?? {}, notifications: notifications ?? [], collabs: collabs ?? [] }, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = `brandior-creator-data-${Date.now()}.json`; a.click(); URL.revokeObjectURL(url)
    } catch (e) { alert('Export failed: ' + (e.message || 'Something went wrong.')) }
    finally { setDownloading(false) }
  }

  async function handleEnroll2FA() {
    setMfaEnrolling(true); setMfaCodeErr('')
    try {
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' })
      if (error) { setMfaCodeErr(error.message); setMfaEnrolling(false); return }
      setMfaQr(data.totp.qr_code); setMfaEnrollId(data.id); setMfaStep(1)
    } catch (e) { setMfaCodeErr(e.message) }
    setMfaEnrolling(false)
  }

  async function handleVerify2FA() {
    if (!mfaCode || mfaCode.length !== 6) { setMfaCodeErr('Enter the 6-digit code from your authenticator app.'); return }
    setMfaEnrolling(true); setMfaCodeErr('')
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfaEnrollId, code: mfaCode })
      if (error) { setMfaCodeErr(error.message); setMfaEnrolling(false); return }
      setMfaStep(0); setMfaCode(''); setMfaQr(''); setMfaEnrollId('')
      setMfaMsg({ type: 'success', text: '2FA enabled. Your account is now more secure.' })
      await loadMfa()
      setTimeout(() => setMfaMsg(null), 5000)
    } catch (e) { setMfaCodeErr(e.message) }
    setMfaEnrolling(false)
  }

  async function handleDisable2FA() {
    if (!mfaFactor) return
    setMfaEnrolling(true)
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: mfaFactor.id })
      if (error) { setMfaMsg({ type: 'error', text: error.message }); setMfaEnrolling(false); return }
      setMfaFactor(null)
      setMfaMsg({ type: 'success', text: '2FA disabled.' })
      setTimeout(() => setMfaMsg(null), 4000)
    } catch (e) { setMfaMsg({ type: 'error', text: e.message }) }
    setMfaEnrolling(false)
  }

  function startEditSettings() {
    setProfileSnapshot(JSON.parse(JSON.stringify(profile)))
    setSettingsEditMode(true)
  }

  function cancelEditSettings() {
    setProfile(profileSnapshot)
    setProfileSnapshot(null)
    setSettingsEditMode(false)
  }

  async function saveSettings() {
    setProfileSnapshot(null)
    setSettingsEditMode(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await supabase.auth.updateUser({
      data: {
        full_name: profile.nickname, nickname: profile.nickname, handle: profile.handle,
        bio: profile.bio, location: profile.location, niches: profile.niches,
        website: profile.website, hashtags: profile.hashtags, contentStyles: profile.contentStyles,
        availableForHire: profile.availableForHire, talentTypes: profile.talentTypes,
        pricing: profile.pricing,
      }
    })
    const rates = profile.pricing?.rates || []
    const minPrice = rates.map(r => Number(r.amount)).filter(n => n > 0).reduce((min, n) => n < min ? n : min, Infinity)
    // socials / platforms are NOT written here — they're edited manually on the
    // Profile page (and in the mobile app). Writing this page's stale copy would wipe them.
    await supabase.from('profiles').upsert({
      id: user.id, handle: profile.handle, full_name: profile.nickname, bio: profile.bio,
      location: profile.location, niches: profile.niches || [],
      content_types: profile.contentStyles || [], talent_types: profile.talentTypes || [],
      hashtags: profile.hashtags || [], website: profile.website,
      available_for_hire: profile.availableForHire, pricing: profile.pricing || {},
      min_price: isFinite(minPrice) ? minPrice : 0,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id' })
  }

  function updateField(field, value) {
    setProfile(p => ({
      ...p,
      [field]: value,
      initials: field === 'nickname'
        ? (value.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?')
        : p.initials,
    }))
  }

  function addHashtag() {
    let t = hashInput.trim().replace(/^#/, '')
    if (t && !profile.hashtags.includes(t)) {
      setProfile(p => ({ ...p, hashtags: [...p.hashtags, t] }))
    }
    setHashInput('')
  }

  function removeHashtag(t) {
    setProfile(p => ({ ...p, hashtags: p.hashtags.filter(x => x !== t) }))
  }

  async function handleAvatarFile(file) {
    if (!file || !file.type.startsWith('image/')) return
    const previewUrl = URL.createObjectURL(file)
    setProfile(p => ({ ...p, avatar: previewUrl }))
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const ext = file.name.split('.').pop()
      const path = `${user.id}/${Date.now()}.${ext}`
      const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true })
      if (error) return
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path)
      setProfile(p => ({ ...p, avatar: publicUrl }))
      await supabase.auth.updateUser({ data: { avatar: publicUrl } })
      await supabase.from('profiles').upsert({ id: user.id, avatar_url: publicUrl, creator_avatar_url: publicUrl, updated_at: new Date().toISOString() }, { onConflict: 'id' })
    } catch { /* keep preview */ }
  }

  return (
    <div className="space-y-5">
      {/* Edit / Save bar */}
      <div className="flex items-center justify-between">
        <p className="text-xs text-brand-dark/40">
          {settingsEditMode ? 'Editing profile — changes are live' : 'Click Edit to update your profile'}
        </p>
        {settingsEditMode ? (
          <div className="flex items-center gap-2">
            <button onClick={cancelEditSettings}
              className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full border text-brand-dark/50 hover:text-brand-dark/70 transition-colors"
              style={{ borderColor: '#e9d5ff' }}>
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
            <button onClick={saveSettings}
              className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full text-white"
              style={{ backgroundColor: darkPurple }}>
              <Save className="w-3.5 h-3.5" /> Save Changes
            </button>
          </div>
        ) : (
          <button onClick={startEditSettings}
            className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-full text-white"
            style={{ backgroundColor: darkPurple }}>
            <Edit3 className="w-3.5 h-3.5" /> Edit Profile
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6 items-start">
        {/* Left column */}
        <div className="space-y-5">

          {/* Public Info */}
          <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
            <div className="flex items-center justify-between mb-5">
              <p className="font-bold text-brand-dark">Public Info</p>
              <span className="text-[10px] font-semibold flex items-center gap-1" style={{ color: '#22c55e' }}>
                <Eye className="w-3 h-3" /> Visible to brands
              </span>
            </div>

            {/* Profile picture */}
            <div className="flex items-center gap-4 mb-5 pb-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <div className="relative flex-shrink-0">
                {profile.avatar ? (
                  <img src={profile.avatar} alt={profile.nickname || 'Profile'} className="w-16 h-16 rounded-2xl object-cover" style={{ border: '2px solid #e9d5ff' }} />
                ) : (
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center font-black text-xl"
                    style={{ backgroundColor: '#f3eeff', border: '2px solid #e9d5ff', color: '#7c3aed' }}>
                    {profile.initials !== '?' ? profile.initials : (
                      <svg viewBox="0 0 24 24" className="w-8 h-8" fill="#c084fc"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>
                    )}
                  </div>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-brand-dark mb-1">Profile Photo</p>
                <p className="text-[11px] text-brand-dark/40 mb-2">Shown on your public profile and pitches</p>
                <input ref={avatarFileRef} type="file" accept="image/*" className="hidden" onChange={e => handleAvatarFile(e.target.files?.[0])} />
                <button onClick={() => avatarFileRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-colors"
                  style={{ backgroundColor: '#f3eeff', color: '#7c3aed', border: '1px solid #e9d5ff' }}>
                  <Camera className="w-3 h-3" /> {profile.avatar ? 'Change photo' : 'Upload photo'}
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-5 mb-5">
              <EditableField label="Nickname / Talent Name" value={profile.nickname} onChange={v => updateField('nickname', v)} placeholder="e.g. BeautyByAmaka" isEditing={settingsEditMode} />
              <EditableField label="Brandior Username" value={profile.handle} onChange={v => updateField('handle', v)} placeholder="@yourhandle" isEditing={settingsEditMode} />
              {/* Location */}
              <div>
                <label className="block text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5">Location</label>
                {settingsEditMode ? (() => {
                  const parts = profile.location?.split(', ') || []
                  const selectedCountry = parts.length >= 2 ? parts.slice(1).join(', ') : ''
                  const selectedState = parts[0] || ''
                  return (
                    <div className="flex gap-2">
                      <select value={selectedCountry}
                        onChange={e => updateField('location', e.target.value ? `, ${e.target.value}` : '')}
                        className="flex-1 rounded-xl px-3 py-2 text-sm border focus:outline-none"
                        style={{ borderColor: '#e9d5ff', color: '#0F0020', backgroundColor: '#fff' }}>
                        <option value="">Country</option>
                        {Object.keys(STATES).map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <select value={selectedState}
                        onChange={e => updateField('location', e.target.value ? `${e.target.value}, ${selectedCountry}` : (selectedCountry ? `, ${selectedCountry}` : ''))}
                        disabled={!selectedCountry}
                        className="flex-1 rounded-xl px-3 py-2 text-sm border focus:outline-none disabled:opacity-40"
                        style={{ borderColor: '#e9d5ff', color: '#0F0020', backgroundColor: '#fff' }}>
                        <option value="">State / Region</option>
                        {(STATES[selectedCountry] || []).map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  )
                })() : (
                  <p className="text-sm font-medium text-brand-dark py-2">{profile.location || <span className="text-brand-dark/30 italic">Not set</span>}</p>
                )}
              </div>
              {/* Niche */}
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest">Niche / Category</label>
                  {settingsEditMode && (
                    <span className="text-[10px]" style={{ color: profile.niches.length >= 3 ? pink : 'rgba(15,0,32,0.4)' }}>
                      {profile.niches.length}/3 selected
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {settingsEditMode ? NICHES.map(n => {
                    const selected = profile.niches.includes(n)
                    const maxed = profile.niches.length >= 3 && !selected
                    return (
                      <button key={n} type="button" disabled={maxed}
                        onClick={() => setProfile(p => ({ ...p, niches: p.niches.includes(n) ? p.niches.filter(x => x !== n) : [...p.niches, n] }))}
                        className="px-3 py-1.5 rounded-full text-xs font-medium transition-all disabled:opacity-30"
                        style={{ backgroundColor: selected ? darkPurple : 'rgba(124,58,237,0.04)', color: selected ? 'white' : 'rgba(15,0,32,0.4)', border: selected ? `1px solid ${purple}` : '1px solid #e9d5ff' }}>
                        {n}
                      </button>
                    )
                  }) : (
                    profile.niches.length > 0
                      ? profile.niches.map(n => <span key={n} className="px-3 py-1.5 rounded-full text-xs font-medium" style={{ backgroundColor: darkPurple, color: 'white', border: `1px solid ${purple}` }}>{n}</span>)
                      : <p className="text-sm text-brand-dark/25 italic py-1">No niches selected</p>
                  )}
                </div>
              </div>
              <div className="sm:col-span-2">
                <EditableField label="Website / Portfolio URL" value={profile.website} onChange={v => updateField('website', v)} placeholder="https://yourportfolio.com" isEditing={settingsEditMode} />
              </div>
              <div className="sm:col-span-2">
                <EditableField label="Bio" value={profile.bio} onChange={v => updateField('bio', v)} placeholder="Tell brands about yourself…" multiline isEditing={settingsEditMode} />
              </div>
            </div>

            {/* Available for hire */}
            <div className="flex items-center justify-between py-4 px-5 rounded-2xl"
              style={{ backgroundColor: '#0d0020', border: `1px solid ${profile.availableForHire ? 'rgba(34,197,94,0.25)' : 'rgba(255,255,255,0.08)'}` }}>
              <div>
                <p className="text-sm font-semibold text-white">Available for hire</p>
                <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>Brands can see you're open to new campaigns</p>
              </div>
              <button onClick={async () => {
                const next = !profile.availableForHire
                setProfile(p => ({ ...p, availableForHire: next }))
                const { data: { user } } = await supabase.auth.getUser()
                if (user) await supabase.from('profiles').upsert({ id: user.id, available_for_hire: next }, { onConflict: 'id' })
              }}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex-shrink-0"
                style={{ backgroundColor: profile.availableForHire ? '#22c55e' : 'rgba(255,255,255,0.1)', color: profile.availableForHire ? '#fff' : 'rgba(255,255,255,0.4)', boxShadow: profile.availableForHire ? '0 0 12px rgba(34,197,94,0.35)' : 'none' }}>
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: profile.availableForHire ? '#fff' : 'rgba(255,255,255,0.3)' }} />
                {profile.availableForHire ? 'Open' : 'Closed'}
              </button>
            </div>
          </div>

          {/* Hashtags */}
          <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
            <div className="flex items-center gap-1.5 mb-4">
              <Hash className="w-4 h-4" style={{ color: purple }} />
              <p className="font-bold text-brand-dark">Hashtags</p>
              <span className="text-[10px] text-brand-dark/30 ml-1">— helps brands discover you</span>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {profile.hashtags.map(t => (
                <span key={t} className="flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full"
                  style={{ backgroundColor: `${purple}12`, color: darkPurple, border: `1px solid ${purple}30` }}>
                  #{t}
                  {settingsEditMode && (
                    <button onClick={() => removeHashtag(t)} className="hover:text-red-400 transition-colors">
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
              {profile.hashtags.length === 0 && <span className="text-xs text-brand-dark/25 italic">No hashtags yet</span>}
            </div>
            {settingsEditMode && (
              <div className="flex gap-2">
                <div className="flex-1 flex items-center rounded-xl overflow-hidden" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                  <span className="pl-3 text-sm font-bold" style={{ color: purple }}>#</span>
                  <input value={hashInput} onChange={e => setHashInput(stripInjection(e.target.value))} onKeyDown={e => e.key === 'Enter' && addHashtag()} placeholder="fashion, beauty, lagos…"
                    className="flex-1 px-2 py-2 text-xs text-brand-dark outline-none bg-transparent" />
                </div>
                <button onClick={addHashtag} className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1" style={{ backgroundColor: darkPurple }}>
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>
            )}
          </div>

          {/* Content Style */}
          <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
            <div className="flex items-center justify-between mb-4">
              <p className="font-bold text-brand-dark">Content Style</p>
              <span className="text-[10px] text-brand-dark/30">Select all that apply</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {CONTENT_STYLES.map(({ id, emoji }) => {
                const selected = profile.contentStyles.includes(id)
                return (
                  <button key={id} disabled={!settingsEditMode}
                    onClick={() => setProfile(p => ({ ...p, contentStyles: p.contentStyles.includes(id) ? p.contentStyles.filter(s => s !== id) : [...p.contentStyles, id] }))}
                    className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-2xl text-center transition-all relative"
                    style={{ backgroundColor: selected ? `${purple}15` : 'rgba(124,58,237,0.04)', border: selected ? `2px solid ${purple}` : '2px solid #e9d5ff', cursor: settingsEditMode ? 'pointer' : 'default', opacity: !settingsEditMode && !selected ? 0.5 : 1 }}>
                    {selected && <CheckCircle className="absolute top-1.5 right-1.5 w-3 h-3" style={{ color: purple }} />}
                    <span className="text-xl">{emoji}</span>
                    <span className="text-[11px] font-semibold text-brand-dark leading-tight">{id}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">

          {/* Achievement */}
          {(() => {
            const tierCfg = CREATOR_TIER_CONFIG[profile.tier]
            const nextTier = profile.tier ? NEXT_CREATOR_TIER[profile.tier] : null
            const isMax = profile.tier === 'champion'
            return (
              <div className="rounded-3xl overflow-hidden" style={{ border: `1px solid ${tierCfg ? tierCfg.color + '22' : '#F7258520'}`, backgroundColor: '#0d0020' }}>
                <div className="px-6 pt-5 pb-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: 'rgba(255,255,255,0.3)' }}>Brandior Achievement</p>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      {tierCfg ? (
                        <><p className="text-3xl font-black tracking-tight" style={{ color: tierCfg.color, letterSpacing: '-0.02em' }}>{tierCfg.label}</p>
                        <p className="text-xs mt-1 leading-relaxed" style={{ color: 'rgba(255,255,255,0.4)' }}>{tierCfg.desc}</p></>
                      ) : (
                        <><p className="text-3xl font-black tracking-tight" style={{ color: '#F7258550', letterSpacing: '-0.02em' }}>Spark</p>
                        <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>Complete your profile to unlock</p></>
                      )}
                    </div>
                    <div className="w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center mt-0.5"
                      style={{ backgroundColor: tierCfg ? `${tierCfg.color}15` : '#F7258508', border: `1px solid ${tierCfg ? tierCfg.color + '30' : '#F7258525'}` }}>
                      {tierCfg ? <Award className="w-4 h-4" style={{ color: tierCfg.color }} /> : <Lock className="w-4 h-4" style={{ color: '#F7258550' }} />}
                    </div>
                  </div>
                </div>
                <div className="px-6 py-4">
                  {isMax ? (
                    <div>
                      <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>{tierCfg.desc}</p>
                      <p className="text-[10px] font-bold uppercase tracking-widest mt-3" style={{ color: tierCfg.color + '80' }}>Pinnacle</p>
                    </div>
                  ) : !profile.tier ? (
                    <div>
                      <p className="text-[11px] font-semibold mb-2" style={{ color: '#F72585' + '99' }}>Progress to Spark</p>
                      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>Complete your creator profile — name, photo, niche, rate card, and payout wallet.</p>
                    </div>
                  ) : nextTier ? (
                    <>
                      <p className="text-[11px] font-semibold mb-3" style={{ color: nextTier.color + '99' }}>Progress to {nextTier.label}</p>
                      <div className="space-y-2.5">
                        <div>
                          <div className="flex justify-between mb-1.5">
                            <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.3)' }}>Paid completions</p>
                            <p className="text-xs font-bold" style={{ color: nextTier.color }}>{achievementStats.completions} / {nextTier.completions}</p>
                          </div>
                          <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
                            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, (achievementStats.completions / nextTier.completions) * 100)}%`, backgroundColor: nextTier.color }} />
                          </div>
                        </div>
                        {nextTier.brands > 0 && (
                          <div>
                            <div className="flex justify-between mb-1.5">
                              <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.3)' }}>Unique brands</p>
                              <p className="text-xs font-bold" style={{ color: nextTier.color }}>{achievementStats.brands} / {nextTier.brands}</p>
                            </div>
                            <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
                              <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, (achievementStats.brands / nextTier.brands) * 100)}%`, backgroundColor: nextTier.color }} />
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            )
          })()}

          {/* Private Info */}
          <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
            <div className="flex items-center justify-between mb-4">
              <p className="font-bold text-brand-dark">Private Info</p>
              <span className="text-[10px] font-semibold flex items-center gap-1" style={{ color: 'rgba(15,0,32,0.4)' }}>
                <EyeOff className="w-3 h-3" /> Not shown to brands
              </span>
            </div>
            <EditableField label="Official / Legal Name" value={profile.name} onChange={v => updateField('name', v)} placeholder="Your full legal name" isEditing={settingsEditMode} />
          </div>

          <AccountSettingsCard settingsEditMode={settingsEditMode} realEmail={profile.email} />
          <SecurityCard />

          {/* Identity Verification (KYC) */}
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
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">First Name</label>
                    <input value={kycFirstName} onChange={e => setKycFirstName(e.target.value)} placeholder="First name"
                      className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none" style={{ borderColor: '#e9d5ff', backgroundColor: kycFirstName ? '#f5f3ff' : '' }} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Last Name</label>
                    <input value={kycLastName} onChange={e => setKycLastName(e.target.value)} placeholder="Last name"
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

          {/* Talent Types */}
          <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
            <div className="flex items-center justify-between mb-4">
              <p className="font-bold text-brand-dark">Talent Types</p>
              <span className="text-[10px] text-brand-dark/30">Select all that apply</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { id: 'Content Talent',   emoji: '🎬' },
                { id: 'Voiceover Artist', emoji: '🎙️' },
                { id: 'Brand Ambassador', emoji: '🤝' },
                { id: 'Product Reviewer', emoji: '⭐' },
              ].map(({ id, emoji }) => {
                const selected = profile.talentTypes.includes(id)
                return (
                  <button key={id} disabled={!settingsEditMode}
                    onClick={() => setProfile(p => ({ ...p, talentTypes: p.talentTypes.includes(id) ? p.talentTypes.filter(t => t !== id) : [...p.talentTypes, id] }))}
                    className="flex flex-col items-center gap-2 py-4 px-3 rounded-2xl text-center transition-all relative"
                    style={{ backgroundColor: selected ? darkPurple : 'rgba(124,58,237,0.04)', border: selected ? `2px solid ${purple}` : '2px solid #e9d5ff', color: selected ? 'white' : '#0a0a0a', cursor: settingsEditMode ? 'pointer' : 'default', opacity: !settingsEditMode && !selected ? 0.5 : 1 }}>
                    {selected && <CheckCircle className="absolute top-2 right-2 w-3.5 h-3.5" style={{ color: purple }} />}
                    <span className="text-2xl">{emoji}</span>
                    <span className="text-xs font-semibold leading-tight">{id}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Change Password */}
          <div className="rounded-2xl p-6 shadow-sm space-y-4" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
            <p className="font-bold" style={{ color: '#0F0020' }}>Change Password</p>
            {['next', 'confirm'].map(k => (
              <div key={k}>
                <label className="block text-xs font-bold uppercase tracking-wide mb-1.5" style={{ color: 'rgba(15,0,32,0.4)' }}>
                  {k === 'next' ? 'New password' : 'Confirm new password'}
                </label>
                <input type="password" value={pwForm[k]} onChange={e => setPwForm(f => ({ ...f, [k]: e.target.value }))}
                  placeholder={k === 'next' ? 'At least 8 characters' : 'Repeat new password'}
                  className="w-full px-4 py-3 text-sm rounded-2xl focus:outline-none" style={{ border: '1.5px solid #e9d5ff', color: '#0F0020', backgroundColor: '#fff' }} />
              </div>
            ))}
            {pwMsg && <p className={`text-xs font-semibold ${pwMsg.type === 'success' ? 'text-green-600' : 'text-red-500'}`}>{pwMsg.text}</p>}
            <button onClick={handleChangePassword} disabled={pwSaving || !pwForm.next || !pwForm.confirm}
              className="px-6 py-2.5 rounded-full text-sm font-bold text-white transition-colors disabled:opacity-50"
              style={{ backgroundColor: darkPurple }}>
              {pwSaving ? 'Updating…' : 'Update Password'}
            </button>
          </div>

          {/* Two-Factor Authentication */}
          <div className="rounded-2xl p-6 shadow-sm space-y-4" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
            <div className="flex items-center gap-2 mb-1">
              <Shield className="w-4 h-4" style={{ color: darkPurple }} />
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'rgba(15,0,32,0.4)' }}>Two-Factor Authentication</p>
            </div>
            {mfaMsg && <p className={`text-xs font-semibold ${mfaMsg.type === 'success' ? 'text-green-600' : 'text-red-500'}`}>{mfaMsg.text}</p>}
            {mfaLoading ? (
              <div className="flex items-center gap-2 py-2">
                <Loader2 className="w-4 h-4 animate-spin" style={{ color: purple }} />
                <span className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>Checking 2FA status…</span>
              </div>
            ) : mfaFactor ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl" style={{ backgroundColor: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.2)' }}>
                  <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
                  <p className="text-sm font-semibold text-green-700">2FA is enabled on your account</p>
                </div>
                <button onClick={handleDisable2FA} disabled={mfaEnrolling}
                  className="w-full py-3 rounded-full text-sm font-bold border transition-colors disabled:opacity-50"
                  style={{ color: '#ef4444', borderColor: '#fca5a5' }}>
                  {mfaEnrolling ? 'Disabling…' : 'Disable 2FA'}
                </button>
              </div>
            ) : mfaStep === 0 ? (
              <div className="space-y-3">
                <p className="text-sm" style={{ color: 'rgba(15,0,32,0.5)' }}>Add an extra layer of security using an authenticator app like Google Authenticator or Authy.</p>
                {mfaCodeErr && <p className="text-xs text-red-500 font-semibold">{mfaCodeErr}</p>}
                <button onClick={handleEnroll2FA} disabled={mfaEnrolling}
                  className="w-full py-3 rounded-full text-sm font-bold text-white transition-colors disabled:opacity-50"
                  style={{ backgroundColor: darkPurple }}>
                  {mfaEnrolling ? 'Setting up…' : 'Enable 2FA'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm font-semibold" style={{ color: '#0F0020' }}>Step 1 — Scan this QR code with your authenticator app</p>
                {mfaQr && <div className="flex justify-center p-4 rounded-2xl bg-white" style={{ border: '1px solid #e9d5ff' }}><img src={mfaQr} alt="2FA QR code" style={{ width: 160, height: 160 }} /></div>}
                <p className="text-sm font-semibold" style={{ color: '#0F0020' }}>Step 2 — Enter the 6-digit code from the app</p>
                <input type="text" inputMode="numeric" maxLength={6} value={mfaCode}
                  onChange={e => { setMfaCode(e.target.value.replace(/\D/g, '')); setMfaCodeErr('') }}
                  placeholder="000000" className="w-full px-4 py-3 text-center text-xl font-bold tracking-widest rounded-2xl focus:outline-none"
                  style={{ border: '1.5px solid #e9d5ff' }} />
                {mfaCodeErr && <p className="text-xs text-red-500 font-semibold">{mfaCodeErr}</p>}
                <div className="flex gap-3">
                  <button onClick={() => { setMfaStep(0); setMfaCode(''); setMfaQr(''); setMfaEnrollId(''); setMfaCodeErr('') }}
                    className="flex-1 py-3 rounded-full text-sm font-bold border border-gray-200" style={{ color: 'rgba(15,0,32,0.5)' }}>Cancel</button>
                  <button onClick={handleVerify2FA} disabled={mfaEnrolling || mfaCode.length !== 6}
                    className="flex-1 py-3 rounded-full text-sm font-bold text-white transition-colors disabled:opacity-50"
                    style={{ backgroundColor: darkPurple }}>
                    {mfaEnrolling ? 'Verifying…' : 'Verify & Enable'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Privacy & Data */}
          <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
            <p className="font-bold mb-1" style={{ color: '#0F0020' }}>Privacy & Data</p>
            <p className="text-brand-dark/40 text-sm mb-4">Download a copy of all your account data, collabs, and notifications.</p>
            <button onClick={handleDownloadCreatorData} disabled={downloading}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold text-white transition-opacity disabled:opacity-50"
              style={{ backgroundColor: darkPurple }}>
              <Download className="w-4 h-4" />
              {downloading ? 'Exporting…' : 'Download My Data'}
            </button>
          </div>

          {/* Danger Zone */}
          <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #ffe4e6', backgroundColor: 'white' }}>
            <p className="font-bold text-red-500 mb-1">Danger Zone</p>
            <p className="text-brand-dark/40 text-sm mb-1">Need to delete your account?</p>
            <p className="text-brand-dark/40 text-sm">
              Please{' '}
              <a href="/creator/support" className="font-semibold underline" style={{ color: '#7c3aed' }}>contact Brandior Support</a>
              {' '}and our team will assist you.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
