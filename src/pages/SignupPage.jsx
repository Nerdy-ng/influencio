import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { Zap, Star, TrendingUp, Eye, EyeOff, ArrowRight, CheckCircle, Mail, Lock, User, ChevronLeft, MapPin, Briefcase, FileText, Globe, Building2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { inlineParts, loadSignupNotice } from '../lib/legalContent'
import { getLogo } from '../lib/brandSettings'
const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '');

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || ''

// Maps Supabase Auth error codes to user-friendly messages.
// Always log the raw error BEFORE calling this — these strings are for display only.
function signupErrorMessage(error) {
  const code = error?.code ?? ''
  const msg  = (error?.message ?? '').toLowerCase()

  if (code === 'over_email_send_rate_limit' || msg.includes('email rate limit') || msg.includes('rate limit'))
    return 'Registration emails are temporarily at capacity. Please wait a few minutes and try again.'

  if (code === 'user_already_exists' || msg.includes('already registered') || msg.includes('already exists'))
    return 'An account with this email already exists. Try signing in instead.'

  if (code === 'weak_password' || msg.includes('password') && msg.includes('strength'))
    return 'Please choose a stronger password (at least 8 characters, mixing letters and numbers).'

  if (code === 'captcha_failed' || msg.includes('captcha'))
    return 'Security verification failed. Please refresh the page and try again.'

  if (code === 'email_provider_disabled')
    return 'Email sign-up is currently unavailable. Please try again later or sign in with Google.'

  if (code === 'signup_disabled')
    return 'New registrations are temporarily paused. Please check back shortly.'

  if (error?.status === 500 || msg.includes('internal server'))
    return 'Something went wrong on our end. Please try again in a moment.'

  return 'Something went wrong. Please try again.'
}

// Same launch target as LaunchBanner — Nov 30, 2026 00:00 WAT (UTC+1)
const LAUNCH_TARGET = new Date('2026-11-30T00:00:00+01:00').getTime()

const pink = '#F72585'
const gold = '#D4AF37'
const purple = '#c084fc'
const darkPurple = '#4c1d95'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  )
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.7 9.05 7.4c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.32 2.99-2.53 4zm-3.1-17.3c.06 2.06-1.52 3.8-3.44 3.63-.27-1.82 1.57-3.78 3.44-3.63z"/>
    </svg>
  )
}

function RoleCard({ role, selected, onSelect }) {
  const isTalent = role === 'talent'
  const accent = isTalent ? pink : purple
  const Icon = isTalent ? Star : TrendingUp
  return (
    <button
      onClick={() => onSelect(role)}
      className="flex-1 rounded-2xl p-4 text-left transition-all duration-200 relative overflow-hidden bg-white"
      style={{
        border: selected ? `2px solid ${accent}` : '2px solid #e9d5ff',
        boxShadow: selected ? `0 4px 20px ${accent}18` : 'none',
      }}
    >
      {selected && <CheckCircle className="absolute top-3 right-3 w-4 h-4" style={{ color: accent }} />}
      <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3"
        style={{ backgroundColor: selected ? `${accent}15` : '#f3eeff' }}>
        <Icon className="w-4 h-4" style={{ color: selected ? accent : '#a855f7' }} />
      </div>
      <p className="font-bold text-brand-dark text-sm mb-0.5">
        {isTalent ? 'Talent' : 'Brand'}
      </p>
      <p className="text-brand-dark/40 text-xs leading-relaxed">
        {isTalent ? 'Monetize your talent & audience' : 'Find creators & launch campaigns'}
      </p>
    </button>
  )
}

const talentOptions = [
  { id: 'Content Talent',   emoji: '🎬', desc: 'Videos, Reels, TikToks & more' },
  { id: 'Voiceover Artist',  emoji: '🎙️', desc: 'Ads, explainers, brand narration' },
  { id: 'Brand Ambassador',  emoji: '🤝', desc: 'Long-term brand representation' },
  { id: 'Product Reviewer',  emoji: '⭐', desc: 'Honest reviews & unboxings' },
]

const TALENT_NICHES = [
  'Beauty & Skincare', 'Fashion & Style', 'Food & Cooking', 'Tech & Gadgets',
  'Fitness & Wellness', 'Travel & Lifestyle', 'Comedy', 'Entertainment',
  'Music', 'Finance & Business', 'Gaming', 'Parenting',
]

const BRAND_INDUSTRIES = [
  'FMCG / Consumer Goods', 'Technology', 'Fashion & Apparel', 'Food & Beverage',
  'Finance & Fintech', 'Health & Wellness', 'Entertainment & Media', 'E-commerce',
  'Hospitality & Travel', 'Education', 'Real Estate', 'Automotive',
]

export default function SignupPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { pathname } = useLocation()
  const isOAuthRolePicker = searchParams.get('oauth') === '1'
  const isProfileComplete = searchParams.get('step') === 'complete'

  // Detect direct-role URLs
  const pathRole = pathname === '/signup/brand' ? 'brand' : pathname === '/signup/creator' ? 'talent' : null

  const [role, setRole] = useState(() => {
    if (pathRole) return pathRole
    const r = searchParams.get('role') || localStorage.getItem('brandiór_role')
    return r === 'brand' ? 'brand' : 'talent'
  })

  const [step, setStep] = useState(() => {
    if (isProfileComplete) return 'complete'
    if (pathRole === 'brand') return 'form'
    if (pathRole === 'talent') return 'talent'
    return 'role'
  })
  const [talentTypes, setTalentTypes] = useState([])
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  // Notice from the Terms (Admin → Content → CMS, "Sign-up Notice"), shown under the agree line when active.
  const [termsNotice, setTermsNotice] = useState('')
  useEffect(() => {
    let cancelled = false
    loadSignupNotice(supabase).then(t => { if (!cancelled) setTermsNotice(t) })
    return () => { cancelled = true }
  }, [])
  const [form, setForm] = useState({ name: '', ownerName: '', email: '', password: '', website: '', industry: '' })
  const [errors, setErrors] = useState({})
  const [authError, setAuthError] = useState('')
  const [resendStatus, setResendStatus] = useState('') // '' | 'sending' | 'sent' | 'error'
  const [authLogo, setAuthLogo] = useState(() => getLogo('auth'))
  const [captchaToken, setCaptchaToken] = useState('')
  const turnstileRef = useRef(null)
  const turnstileWidgetId = useRef(null)

  // Profile completion state (for Google OAuth new users)
  const [profile, setProfile] = useState({ displayName: '', bio: '', location: '', niches: [], industry: '' })

  useEffect(() => {
    function onLogoUpdate() { setAuthLogo(getLogo('auth')) }
    window.addEventListener('brandior:logo-updated', onLogoUpdate)
    return () => window.removeEventListener('brandior:logo-updated', onLogoUpdate)
  }, [])

  // Pre-fill display name on the complete step. An existing profiles.full_name wins (this step
  // upserts it, so pre-filling the Google name would overwrite the creator's chosen name);
  // the Google/Auth name is only used when the profile has none.
  useEffect(() => {
    if (step === 'complete') {
      supabase.auth.getSession().then(async ({ data }) => {
        const user = data.session?.user
        if (!user) return
        const { data: prof } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
        const name = prof?.full_name?.trim() || user.user_metadata?.full_name || user.user_metadata?.name || ''
        if (name) setProfile(p => ({ ...p, displayName: p.displayName || name }))
      })
    }
  }, [step])

  useEffect(() => {
    // Only mount the widget while the form step is visible. When the user
    // navigates away and back, the dep on `step` re-runs this effect so a
    // fresh widget is rendered into the (re-mounted) div.
    if (!TURNSTILE_SITE_KEY || step !== 'form') return
    setCaptchaToken('') // ensure no stale token from a previous mount
    const scriptId = 'cf-ts'
    if (!document.getElementById(scriptId)) {
      const s = document.createElement('script')
      s.id = scriptId
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      document.head.appendChild(s)
    }
    let timer
    function tryRender() {
      if (window.turnstile && turnstileRef.current && turnstileWidgetId.current == null) {
        turnstileWidgetId.current = window.turnstile.render(turnstileRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (t) => setCaptchaToken(t),
          'expired-callback': () => setCaptchaToken(''),
          // Capture the Cloudflare error code (e.g. 300030 = hostname mismatch,
          // 110100 = invalid site key) so it appears in the console and UI.
          'error-callback': (code) => {
            console.error('[Turnstile] verification failed, code:', code)
            setCaptchaToken('')
            setAuthError(`Security check failed (code ${code}). Please refresh and try again.`)
          },
          theme: 'light',
        })
      } else {
        timer = setTimeout(tryRender, 150)
      }
    }
    tryRender()
    return () => {
      clearTimeout(timer)
      if (turnstileWidgetId.current != null && window.turnstile) {
        try { window.turnstile.remove(turnstileWidgetId.current) } catch {}
        turnstileWidgetId.current = null
      }
    }
  }, [step])

  function resetCaptcha() {
    if (turnstileWidgetId.current != null && window.turnstile) {
      try { window.turnstile.reset(turnstileWidgetId.current) } catch {}
    }
    setCaptchaToken('')
  }

  function validate() {
    const e = {}
    if (!form.name.trim()) e.name = role === 'brand' ? 'Brand name is required' : 'Full name is required'
    if (role === 'brand' && !form.ownerName.trim()) e.ownerName = 'Your name is required'
    if (!form.email.includes('@')) e.email = 'Enter a valid email'
    if (form.password.length < 8) e.password = 'Password must be at least 8 characters'
    if (role === 'brand' && !form.industry) e.industry = 'Please select your industry'
    return e
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) { setErrors(errs); return }
    if (TURNSTILE_SITE_KEY && !captchaToken) { setAuthError('Please complete the security check.'); return }
    setLoading(true)
    setAuthError('')
    const signUpOptions = {
      emailRedirectTo: `${window.location.origin}/confirmed`,
      data: {
        full_name: role === 'brand' ? form.ownerName : form.name,
        role,
        talent_types: talentTypes,
        // No handle: profile links never contain names — the database assigns a code (anti-spam).
        ...(role === 'brand' ? {
          industry: form.industry,
          website: form.website,
          brand_name: form.name,
          owner_name: form.ownerName,
        } : {}),
      },
    }
    if (TURNSTILE_SITE_KEY && captchaToken) signUpOptions.captchaToken = captchaToken
    const { data, error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: signUpOptions,
    })
    setLoading(false)
    if (error) {
      console.error('[Signup] supabase.auth.signUp failed — message:', error.message, '| code:', error.code ?? error.status)
      resetCaptcha()
      setAuthError(signupErrorMessage(error))
      return
    }
    // Email already registered: Supabase returns no error but a placeholder user with no identities,
    // and sends no confirmation email. Tell the user instead of showing "Check your inbox".
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      resetCaptcha()
      setAuthError(role === 'talent'
        ? 'An account with this email already exists. Log in instead. If it is a brand account, log in and choose "Add Creator Profile" from your menu.'
        : 'An account with this email already exists. Log in instead.')
      return
    }
    setStep('confirm')
  }

  async function handleOAuthRoleSave() {
    setLoading(true)
    await supabase.auth.updateUser({ data: { role } })
    // lock_role_on_signup only fires on auth.users INSERT, not on updateUser.
    // Google users who pick 'brand' would keep app_metadata.role='creator' without this.
    const workspace = role === 'talent' ? 'creator' : role
    await supabase.functions.invoke('sync-workspace', { body: { workspace } })
    localStorage.setItem('brandiór_role', role)
    setLoading(false)
    // Go to profile completion for new users, otherwise dashboard
    navigate(`/signup?step=complete&oauth=1&role=${role}`, { replace: true })
  }

  async function handleGoogleSignup() {
    // Store role and new-user flag so App.jsx can redirect properly after OAuth
    sessionStorage.setItem('brandiór_pending_role', role)
    sessionStorage.setItem('brandiór_new_signup', '1')
    setLoading(true)
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
        queryParams: { prompt: 'select_account' },
      },
    })
    setLoading(false)
  }

  async function handleCompleteProfile() {
    if (!profile.displayName.trim()) {
      setErrors({ displayName: 'Please enter your name' })
      return
    }
    if (role === 'talent' && profile.niches.length === 0) {
      setErrors({ niches: 'Select at least one niche' })
      return
    }
    if (role === 'brand' && !profile.industry) {
      setErrors({ industry: 'Please select your industry' })
      return
    }
    setLoading(true)
    await supabase.auth.updateUser({
      data: {
        full_name: profile.displayName,
        bio: profile.bio,
        location: profile.location,
        niches: profile.niches,
        industry: profile.industry,
        profile_complete: true,
        role,
      }
    })
    localStorage.setItem('brandiór_role', role)

    // Sync signup data into the profiles table so dashboards have it immediately
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        // Brands: this field is the COMPANY name, which is private (shown to creators only once the brand has paid
        // them). full_name keeps the owner's name from the first step, so it's never overwritten with the company.
        const fields = {
          ...(role === 'talent' ? { full_name: profile.displayName } : {}),
          ...(role === 'talent' ? {
            bio: profile.bio || null,
            location: profile.location || null,
            niches: profile.niches.length ? profile.niches : null,
          } : {
            company_name: profile.displayName,
            industry: profile.industry || null,
          }),
        }
        // role is server-controlled once the profile row exists (protect_profile_kyc_fields):
        // sending it again — even 'Talent' vs an existing 'talent' — rejected the WHOLE save, so
        // Google sign-ups lost their name, bio and niches. Only set role when creating the row.
        const { data: existing } = await supabase.from('profiles').select('id').eq('id', user.id).maybeSingle()
        const { error: profileErr } = existing
          ? await supabase.from('profiles').update(fields).eq('id', user.id)
          : await supabase.from('profiles').insert({ id: user.id, role: role === 'talent' ? 'Talent' : 'Brand', ...fields })
        if (profileErr) console.error('[signup] profile save failed:', profileErr.message)

        // Send onboarding email
        if (user.email) {
          supabase.functions.invoke('send-email', {
            body: {
              type: role === 'talent' ? 'creator_onboarding' : 'brand_onboarding',
              to:   user.email,
              data: { name: profile.displayName || user.email },
            },
          }).catch(() => {})
        }

        // Atomically set app_metadata.role + capabilities to match the chosen role.
        // Critical for Google users: app_metadata.role defaults to 'creator' at OAuth
        // creation time (lock_role_on_signup fires then with null user_metadata.role).
        const workspace = role === 'talent' ? 'creator' : role
        await supabase.functions.invoke('sync-workspace', { body: { workspace } })
      }
    } catch (_) {}

    setLoading(false)
    sessionStorage.removeItem('brandiór_completing')
    navigate(role === 'brand' ? '/brand-dashboard' : '/dashboard', { replace: true })
  }

  function handleChange(field, value) {
    const clean = field.toLowerCase().includes('password') ? value : stripInjection(value)
    setForm(f => ({ ...f, [field]: clean }))
    if (errors[field]) setErrors(e => ({ ...e, [field]: '' }))
  }

  // Registration gate — block new accounts until November 30, 2026.
  // step=complete is exempt: it completes the profile of an already-authenticated OAuth user.
  if (Date.now() < LAUNCH_TARGET && step !== 'complete') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6" style={{ backgroundColor: '#f3eeff' }}>
        <Link to="/" className="flex items-center mb-8">
          <img src={authLogo} alt="Brandior" className="object-contain rounded-xl" style={{ height: '120px', width: 'auto' }} />
        </Link>
        <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-sm text-center" style={{ border: '1px solid #e9d5ff' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '12px', lineHeight: 1 }}>🚀</div>
          <h1 className="text-2xl font-black text-brand-dark mb-3">Brandior launches November 30th</h1>
          <p className="text-brand-dark/50 text-sm leading-relaxed mb-8">
            Registration is currently closed. Come back on launch day to create your account.
          </p>
          <Link to="/login"
            className="inline-flex items-center justify-center gap-2 font-bold px-8 py-3 rounded-full text-sm text-white w-full"
            style={{ backgroundColor: '#7c3aed' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = '#6d28d9'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = '#7c3aed'}>
            Already have an account? Log in
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-start px-6 pt-6 pb-12" style={{ backgroundColor: '#f3eeff' }}>

      {/* Logo */}
      <Link to="/" className="flex items-center mb-2">
        <img src={authLogo} alt="Brandior" className="object-contain rounded-xl" style={{ height: 'clamp(80px, 22vw, 180px)', width: 'auto' }} />
      </Link>

      {/* Card */}
      <div className="w-full max-w-md bg-white rounded-3xl p-5 sm:p-8 shadow-sm" style={{ border: '1px solid #e9d5ff' }}>

        {/* STEP: ROLE SELECTION */}
        {step === 'role' && (
          <div>
            <h1 className="text-2xl font-black text-brand-dark mb-1">Create your account</h1>
            <p className="text-brand-dark/40 text-sm mb-6">How will you be using Brandior?</p>

            <div className="flex gap-3 mb-6">
              <RoleCard role="talent" selected={role === 'talent'} onSelect={setRole} />
              <RoleCard role="brand" selected={role === 'brand'} onSelect={setRole} />
            </div>

            <button
              onClick={() => isOAuthRolePicker ? handleOAuthRoleSave() : setStep(role === 'talent' ? 'talent' : 'form')}
              disabled={loading}
              className="w-full py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
              style={{ backgroundColor: darkPurple }}
            >
              {loading
                ? <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                : isOAuthRolePicker ? <>Save & Continue <ArrowRight className="w-4 h-4" /></> : <>Continue <ArrowRight className="w-4 h-4" /></>
              }
            </button>

            <p className="text-center text-brand-dark/35 text-xs mt-5">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold" style={{ color: darkPurple }}>Log in</Link>
            </p>
          </div>
        )}

        {/* STEP: TALENT TYPE (talents only) */}
        {step === 'talent' && (
          <div>
            <button onClick={() => pathRole ? navigate('/signup') : setStep('role')} className="flex items-center gap-1 text-brand-dark/35 hover:text-brand-dark text-xs mb-5 transition-colors">
              <ChevronLeft className="w-3.5 h-3.5" /> Back
            </button>

            <h1 className="text-2xl font-black text-brand-dark mb-1">What best describes you?</h1>
            <p className="text-brand-dark/40 text-sm mb-6">Select all that apply — brands will match you based on these.</p>

            <div className="grid grid-cols-2 gap-3 mb-6">
              {talentOptions.map(({ id, emoji, desc }) => {
                const selected = talentTypes.includes(id)
                return (
                  <button key={id}
                    onClick={() => setTalentTypes(prev =>
                      prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]
                    )}
                    className="flex flex-col items-center gap-2 py-5 px-3 rounded-2xl text-center transition-all"
                    style={{
                      backgroundColor: selected ? '#f3eeff' : '#fafafa',
                      border: selected ? `2px solid ${darkPurple}` : '2px solid #e9d5ff',
                    }}>
                    <span className="text-3xl">{emoji}</span>
                    <p className="font-bold text-brand-dark text-xs leading-tight">{id}</p>
                    <p className="text-brand-dark/35 text-[10px] leading-snug">{desc}</p>
                    {selected && <CheckCircle className="w-4 h-4 mt-0.5" style={{ color: darkPurple }} />}
                  </button>
                )
              })}
            </div>

            {talentTypes.length > 0 && (
              <p className="text-center text-xs text-brand-dark/40 mb-3">
                {talentTypes.length} selected: <span style={{ color: darkPurple }} className="font-semibold">{talentTypes.join(', ')}</span>
              </p>
            )}

            <button
              onClick={() => setStep('form')}
              disabled={talentTypes.length === 0}
              className="w-full py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-40"
              style={{ backgroundColor: darkPurple }}
            >
              Continue <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-center text-brand-dark/35 text-xs mt-5">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold" style={{ color: darkPurple }}>Log in</Link>
            </p>
          </div>
        )}

        {/* STEP: REGISTRATION FORM — TALENT */}
        {step === 'form' && role === 'talent' && (
          <div>
            <button onClick={() => setStep('talent')} className="flex items-center gap-1 text-brand-dark/35 hover:text-brand-dark text-xs mb-5 transition-colors">
              <ChevronLeft className="w-3.5 h-3.5" /> Back
            </button>

            {/* Talent header badge */}
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: `${pink}15`, border: `1.5px solid ${pink}30` }}>
                <Star className="w-5 h-5" style={{ color: pink }} />
              </div>
              <div>
                <h1 className="text-xl font-black text-brand-dark leading-tight">Create your Talent account</h1>
                <p className="text-brand-dark/40 text-xs">Get discovered by brands looking for creators like you</p>
              </div>
            </div>

            {/* Google */}
            <button onClick={handleGoogleSignup} disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-medium text-brand-dark text-sm border transition-all disabled:opacity-60 mb-4" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='#fff'}
              style={{ borderColor: '#e9d5ff' }}>
              <GoogleIcon /> Continue with Google
            </button>
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-brand-dark/8" />
              <span className="text-brand-dark/30 text-xs">or sign up with email</span>
              <div className="flex-1 h-px bg-brand-dark/8" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                  <input type="text" value={form.name} onChange={e => handleChange('name', e.target.value)}
                    placeholder="Amara Osei"
                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all"
                    style={{ border: errors.name ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }} />
                </div>
                {errors.name && <p className="text-xs mt-1" style={{ color: pink }}>{errors.name}</p>}
              </div>

              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                  <input type="email" value={form.email} onChange={e => handleChange('email', e.target.value)}
                    placeholder="amara@example.com"
                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all"
                    style={{ border: errors.email ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }} />
                </div>
                {errors.email && <p className="text-xs mt-1" style={{ color: pink }}>{errors.email}</p>}
              </div>

              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                  <input type={showPass ? 'text' : 'password'} value={form.password} onChange={e => handleChange('password', e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full pl-10 pr-11 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all"
                    style={{ border: errors.password ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }} />
                  <button type="button" onClick={() => setShowPass(v => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-brand-dark/25 hover:text-brand-dark/50 transition-colors">
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs mt-1" style={{ color: pink }}>{errors.password}</p>}
              </div>

              <p className="text-brand-dark/30 text-[11px] leading-relaxed">
                By creating an account you agree to our{' '}
                <a href="/terms" className="font-medium" style={{ color: purple }}>Terms of Service</a>{' '}
                and <a href="/privacy" className="font-medium" style={{ color: purple }}>Privacy Policy</a>.
              </p>
              {termsNotice && (
                <p className="text-brand-dark/60 text-[11px] leading-relaxed">
                  {inlineParts(termsNotice).map((p, j) => (p.bold ? <strong key={j}>{p.text}</strong> : p.text))}
                </p>
              )}
              {authError && <p className="text-xs text-center py-2 px-3 rounded-lg" style={{ color: pink, backgroundColor: '#fff0f5' }}>{authError}</p>}

              {TURNSTILE_SITE_KEY && <div ref={turnstileRef} className="flex justify-center" />}

              <button type="submit" disabled={loading}
                className="w-full py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                style={{ backgroundColor: darkPurple }}>
                {loading ? <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  : <>Create Talent Account <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>

            <p className="text-center text-brand-dark/35 text-xs mt-5">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold" style={{ color: darkPurple }}>Log in</Link>
            </p>
          </div>
        )}

        {/* STEP: REGISTRATION FORM — BRAND */}
        {step === 'form' && role === 'brand' && (
          <div>
            <button onClick={() => pathRole ? navigate('/signup') : setStep('role')} className="flex items-center gap-1 text-brand-dark/35 hover:text-brand-dark text-xs mb-5 transition-colors">
              <ChevronLeft className="w-3.5 h-3.5" /> Back
            </button>

            {/* Brand header badge */}
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: `${purple}18`, border: `1.5px solid ${purple}30` }}>
                <Building2 className="w-5 h-5" style={{ color: purple }} />
              </div>
              <div>
                <h1 className="text-xl font-black text-brand-dark leading-tight">Create your Brand account</h1>
                <p className="text-brand-dark/40 text-xs">Find and hire creators for your campaigns</p>
              </div>
            </div>

            {/* Google */}
            <button onClick={handleGoogleSignup} disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-medium text-brand-dark text-sm border transition-all disabled:opacity-60 mb-4" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='#fff'}
              style={{ borderColor: '#e9d5ff' }}>
              <GoogleIcon /> Continue with Google
            </button>
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-brand-dark/8" />
              <span className="text-brand-dark/30 text-xs">or sign up with email</span>
              <div className="flex-1 h-px bg-brand-dark/8" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">Brand / Company Name</label>
                <div className="relative">
                  <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                  <input type="text" value={form.name} onChange={e => handleChange('name', e.target.value)}
                    placeholder="GlowUp Cosmetics Ltd"
                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all"
                    style={{ border: errors.name ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }} />
                </div>
                {errors.name && <p className="text-xs mt-1" style={{ color: pink }}>{errors.name}</p>}
              </div>

              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">Owner / Contact Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                  <input type="text" value={form.ownerName} onChange={e => handleChange('ownerName', e.target.value)}
                    placeholder="Chisom Adeyemi"
                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all"
                    style={{ border: errors.ownerName ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }} />
                </div>
                {errors.ownerName && <p className="text-xs mt-1" style={{ color: pink }}>{errors.ownerName}</p>}
              </div>

              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">Industry</label>
                <div className="relative">
                  <Briefcase className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25 pointer-events-none" />
                  <select value={form.industry} onChange={e => handleChange('industry', e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark outline-none transition-all appearance-none bg-white"
                    style={{ border: errors.industry ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }}>
                    <option value="">Select your industry…</option>
                    {BRAND_INDUSTRIES.map(i => <option key={i} value={i}>{i}</option>)}
                  </select>
                </div>
                {errors.industry && <p className="text-xs mt-1" style={{ color: pink }}>{errors.industry}</p>}
              </div>

              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">Work Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                  <input type="email" value={form.email} onChange={e => handleChange('email', e.target.value)}
                    placeholder="hello@yourbrand.com"
                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all"
                    style={{ border: errors.email ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }} />
                </div>
                {errors.email && <p className="text-xs mt-1" style={{ color: pink }}>{errors.email}</p>}
              </div>


              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                  <input type={showPass ? 'text' : 'password'} value={form.password} onChange={e => handleChange('password', e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full pl-10 pr-11 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all"
                    style={{ border: errors.password ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }} />
                  <button type="button" onClick={() => setShowPass(v => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-brand-dark/25 hover:text-brand-dark/50 transition-colors">
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs mt-1" style={{ color: pink }}>{errors.password}</p>}
              </div>

              <p className="text-brand-dark/30 text-[11px] leading-relaxed">
                By creating an account you agree to our{' '}
                <a href="/terms" className="font-medium" style={{ color: purple }}>Terms of Service</a>{' '}
                and <a href="/privacy" className="font-medium" style={{ color: purple }}>Privacy Policy</a>.
              </p>
              {termsNotice && (
                <p className="text-brand-dark/60 text-[11px] leading-relaxed">
                  {inlineParts(termsNotice).map((p, j) => (p.bold ? <strong key={j}>{p.text}</strong> : p.text))}
                </p>
              )}
              {authError && <p className="text-xs text-center py-2 px-3 rounded-lg" style={{ color: pink, backgroundColor: '#fff0f5' }}>{authError}</p>}

              {TURNSTILE_SITE_KEY && <div ref={turnstileRef} className="flex justify-center" />}

              <button type="submit" disabled={loading}
                className="w-full py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                style={{ backgroundColor: darkPurple }}>
                {loading ? <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  : <>Create Brand Account <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>

            <p className="text-center text-brand-dark/35 text-xs mt-5">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold" style={{ color: darkPurple }}>Log in</Link>
            </p>
          </div>
        )}

        {/* STEP: COMPLETE PROFILE (new Google OAuth users) */}
        {step === 'complete' && (
          <div>
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: `${pink}15` }}>
                <CheckCircle className="w-5 h-5" style={{ color: pink }} />
              </div>
              <div>
                <h1 className="text-xl font-black text-brand-dark leading-tight">Almost there!</h1>
                <p className="text-brand-dark/40 text-xs">Complete your profile so {role === 'brand' ? 'talents' : 'brands'} can find you.</p>
              </div>
            </div>

            <div className="space-y-4">
              {/* Display name */}
              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">
                  {role === 'brand' ? 'Brand / Company Name' : 'Your Full Name'}
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                  <input
                    type="text"
                    value={profile.displayName}
                    onChange={e => { setProfile(p => ({ ...p, displayName: e.target.value })); setErrors(er => ({ ...er, displayName: '' })) }}
                    placeholder={role === 'brand' ? 'GlowUp Cosmetics Ltd' : 'Amara Osei'}
                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all"
                    style={{ border: errors.displayName ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }}
                  />
                </div>
                {errors.displayName && <p className="text-xs mt-1" style={{ color: pink }}>{errors.displayName}</p>}
              </div>

              {/* Talent: niche selection */}
              {role === 'talent' && (
                <div>
                  <label className="text-brand-dark/50 text-xs font-medium mb-2 block">
                    Your Niche(s) <span className="text-brand-dark/30">(select all that apply)</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {TALENT_NICHES.map(n => {
                      const sel = profile.niches.includes(n)
                      return (
                        <button key={n} type="button"
                          onClick={() => {
                            setProfile(p => ({ ...p, niches: sel ? p.niches.filter(x => x !== n) : [...p.niches, n] }))
                            setErrors(er => ({ ...er, niches: '' }))
                          }}
                          className="px-2.5 py-1 rounded-full text-xs font-medium border transition-all"
                          style={sel
                            ? { backgroundColor: darkPurple, color: '#fff', borderColor: darkPurple }
                            : { backgroundColor: '#f3eeff', color: '#7c3aed', borderColor: '#e9d5ff' }
                          }>
                          {n}
                        </button>
                      )
                    })}
                  </div>
                  {errors.niches && <p className="text-xs mt-1" style={{ color: pink }}>{errors.niches}</p>}
                </div>
              )}

              {/* Brand: industry selection */}
              {role === 'brand' && (
                <div>
                  <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">Industry</label>
                  <div className="relative">
                    <Briefcase className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                    <select
                      value={profile.industry}
                      onChange={e => { setProfile(p => ({ ...p, industry: e.target.value })); setErrors(er => ({ ...er, industry: '' })) }}
                      className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark outline-none transition-all appearance-none"
                      style={{ border: errors.industry ? `1.5px solid ${pink}` : '1.5px solid #e9d5ff' }}
                    >
                      <option value="">Select your industry…</option>
                      {BRAND_INDUSTRIES.map(i => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </div>
                  {errors.industry && <p className="text-xs mt-1" style={{ color: pink }}>{errors.industry}</p>}
                </div>
              )}

              {/* Bio */}
              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">
                  Short Bio <span className="text-brand-dark/30">(optional)</span>
                </label>
                <div className="relative">
                  <FileText className="absolute left-3.5 top-3 w-4 h-4 text-brand-dark/25" />
                  <textarea
                    value={profile.bio}
                    onChange={e => setProfile(p => ({ ...p, bio: e.target.value }))}
                    placeholder={role === 'brand'
                      ? 'Tell talents what your brand is about…'
                      : 'Describe your content style and what you bring to brands…'}
                    rows={3}
                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all resize-none"
                    style={{ border: '1.5px solid #e9d5ff' }}
                  />
                </div>
              </div>

              {/* Location */}
              <div>
                <label className="text-brand-dark/50 text-xs font-medium mb-1.5 block">
                  Location <span className="text-brand-dark/30">(optional)</span>
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-dark/25" />
                  <input
                    type="text"
                    value={profile.location}
                    onChange={e => setProfile(p => ({ ...p, location: e.target.value }))}
                    placeholder="Lagos, Nigeria"
                    className="w-full pl-10 pr-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none transition-all"
                    style={{ border: '1.5px solid #e9d5ff' }}
                  />
                </div>
              </div>

              <button
                onClick={handleCompleteProfile}
                disabled={loading}
                className="w-full py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                style={{ backgroundColor: darkPurple }}>
                {loading
                  ? <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  : <>Complete & Go to Dashboard <ArrowRight className="w-4 h-4" /></>
                }
              </button>

              <button
                onClick={() => { sessionStorage.removeItem('brandiór_completing'); navigate(role === 'brand' ? '/brand-dashboard' : '/dashboard', { replace: true }) }}
                className="w-full py-2 text-xs text-brand-dark/35 hover:text-brand-dark/60 transition-colors text-center">
                Skip for now — I'll complete my profile later
              </button>
            </div>
          </div>
        )}

        {/* STEP: EMAIL CONFIRMATION */}
        {step === 'confirm' && (
          <div className="text-center">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5"
              style={{
                backgroundColor: role === 'talent' ? `${pink}18` : `${purple}18`,
                border: `2px solid ${role === 'talent' ? pink : purple}30`,
              }}>
              <Mail className="w-7 h-7" style={{ color: role === 'talent' ? pink : purple }} />
            </div>

            <h1 className="text-2xl font-black text-brand-dark mb-2">Check your inbox</h1>
            <p className="text-brand-dark/40 text-sm mb-1">
              {role === 'brand'
                ? 'Your brand account is almost ready.'
                : "You're one step away from getting discovered."}
            </p>
            <p className="text-brand-dark/40 text-sm mb-1">We sent a confirmation link to</p>
            <p className="font-semibold text-sm mb-6" style={{ color: gold }}>{form.email}</p>

            <div className="rounded-2xl p-4 mb-6 text-left space-y-3" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
              {(role === 'brand'
                ? [
                    'Click the link in the email to confirm your account',
                    'Complete your brand profile to attract the right creators',
                    'Post jobs, browse talent, and launch your first campaign',
                  ]
                : [
                    'Click the link in the email to confirm your account',
                    'Complete your creator profile so brands can discover you',
                    'Start applying for gigs and brand collaboration opportunities',
                  ]
              ).map((s, i) => (
                <div key={i} className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0 mt-0.5"
                    style={{ backgroundColor: role === 'talent' ? pink : purple }}>{i + 1}</span>
                  <p className="text-brand-dark/60 text-sm">{s}</p>
                </div>
              ))}
            </div>

            <button onClick={async () => {
                const { data } = await supabase.auth.getSession()
                if (data.session) {
                  const u = data.session.user
                  localStorage.setItem('brandiór_user', u.id)
                  localStorage.setItem('brandiór_role', u.app_metadata?.role || role)
                }
                navigate(role === 'brand' ? '/brand-dashboard' : '/dashboard')
              }}
              className="w-full py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 mb-3"
              style={{ backgroundColor: role === 'talent' ? pink : darkPurple }}>
              {role === 'brand' ? 'Go to Brand Dashboard' : 'Go to Creator Dashboard'} <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-brand-dark/30 text-xs">
              Didn't receive it?{' '}
              <button
                type="button"
                disabled={resendStatus === 'sending'}
                onClick={async () => {
                  setResendStatus('sending')
                  const { error } = await supabase.auth.resend({
                    type: 'signup',
                    email: form.email.trim().toLowerCase(),
                    options: { emailRedirectTo: `${window.location.origin}/confirmed` },
                  })
                  setResendStatus(error ? 'error' : 'sent')
                }}
                className="font-semibold disabled:opacity-60"
                style={{ color: role === 'talent' ? pink : purple }}>
                {resendStatus === 'sending' ? 'Sending…' : 'Resend email'}
              </button>
            </p>
            {resendStatus === 'sent' && (
              <p className="text-xs mt-2" style={{ color: '#16a34a' }}>If this email is waiting for confirmation, a new link is on its way.</p>
            )}
            {resendStatus === 'error' && (
              <p className="text-xs mt-2 text-red-500">Couldn't resend right now. Please wait a minute and try again.</p>
            )}

            <div className="rounded-xl p-3 mt-5 text-left" style={{ backgroundColor: 'rgba(212,175,55,0.08)', border: '1px solid rgba(212,175,55,0.3)' }}>
              <p className="text-brand-dark/60 text-xs leading-relaxed">
                <span className="font-semibold text-brand-dark/80">Still no email after a few minutes?</span>{' '}
                You may already have a Brandior account with this email. No confirmation email is sent in that case.{' '}
                <Link to="/login" className="font-semibold" style={{ color: purple }}>Log in</Link> or{' '}
                <Link to="/forgot-password" className="font-semibold" style={{ color: purple }}>reset your password</Link>.
                {role === 'talent' && (
                  <>{' '}Have a brand account and want to work as a creator too? Log in and choose <span className="font-semibold">Add Creator Profile</span> from your menu.</>
                )}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
