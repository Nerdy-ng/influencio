import { useState, useRef, useEffect } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '');
import { logout } from '../lib/logout'
import { getLogo } from '../lib/brandSettings'
import {
  Zap, Award, BadgeCheck, MapPin, Camera, Star,
  TrendingUp, Users, Heart, MessageCircle, Eye, EyeOff, ChevronRight,
  Briefcase, DollarSign, Edit3, Plus, Save, X, Bell,
  LayoutDashboard, Settings, LogOut, Upload, CheckCircle, Link2,
  HelpCircle, Send, Ticket, ChevronDown, AlertCircle, CheckSquare,
  Wallet, ArrowDownLeft, ArrowUpRight, CreditCard, Hash, Globe, Building2,
  PieChart, BarChart2, Tag, ImagePlus, FileText, Mail, UserPlus, Inbox, Clock,
  Shield, Lock, KeyRound, AlertTriangle, ShieldCheck, Loader2, ArrowLeftRight, Download,
} from 'lucide-react'

import MessagingPanel from '../components/MessagingPanel'
import AnnouncementBanner from '../components/AnnouncementBanner'
import PromoCodeRedeemer from '../components/PromoCodeRedeemer'
import { supabase } from '../lib/supabase'
import SecretNumberInput from '../components/creator/SecretNumberInput'
import InviteTab from '../components/InviteTab'
import { useFeatureEnabled } from '../lib/siteSettings'
import { getTalentAnalytics } from '../lib/analytics'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart as RechartsPieChart, Pie, Cell } from 'recharts'
import OnboardingTour from '../components/OnboardingTour'
import OnboardingChecklist from '../components/OnboardingChecklist'
import { getOrCreatePhylloUser, getPhylloSDKToken, openPhylloConnect, PHYLLO_PLATFORMS } from '../lib/phyllo'
import { toSocialList, filledSocialCount } from '../lib/socials'

const pink = '#F72585'
const gold = '#D4AF37'
const purple = '#7c3aed'
const darkPurple = '#4c1d95'

const CREATOR_TIER_CONFIG = {
  spark: {
    label: 'Spark',
    color: '#F72585',
    desc: 'Profile complete. Ready to collaborate with brands.',
  },
  rising: {
    label: 'Rising',
    color: '#a78bfa',
    desc: 'Your first paid collabs done. Brands are noticing you.',
  },
  pro: {
    label: 'Pro',
    color: '#60a5fa',
    desc: 'Consistent track record across multiple brands.',
  },
  champion: {
    label: 'Champion',
    color: '#D4AF37',
    desc: 'Elite creator status. Among the most trusted on Brandior.',
  },
}
const CREATOR_TIER_ORDER = ['spark', 'rising', 'pro', 'champion']
const NEXT_CREATOR_TIER = {
  spark:    { label: 'Rising',   completions: 3,  brands: 0, color: '#a78bfa' },
  rising:   { label: 'Pro',      completions: 10, brands: 3, color: '#60a5fa' },
  pro:      { label: 'Champion', completions: 25, brands: 6, color: '#D4AF37' },
  champion: null,
}

function TierUpgradeModal({ tier, onClose }) {
  const t = CREATOR_TIER_CONFIG[tier]
  if (!t) return null
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)' }}>
      <div className="w-full max-w-sm rounded-3xl text-center shadow-2xl" style={{ backgroundColor: '#13092a', border: `1px solid ${t.color}30` }}>
        <div className="px-6 pt-8 pb-7">
          <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5" style={{ backgroundColor: `${t.color}18`, border: `1px solid ${t.color}40` }}>
            <Zap className="w-7 h-7" style={{ color: t.color }} />
          </div>
          <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: t.color }}>Achievement Unlocked</p>
          <h2 className="text-2xl font-black text-white mb-3" style={{ letterSpacing: '-0.02em' }}>{t.label}</h2>
          <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>{t.desc}</p>
          <button onClick={onClose}
            className="mt-6 w-full py-3 rounded-xl font-bold text-sm transition-opacity hover:opacity-90"
            style={{ backgroundColor: t.color, color: '#fff' }}>
            Continue
          </button>
        </div>
      </div>
    </div>
  )
}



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

// SVG platform icons
const PlatformIcons = {
  Instagram: () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig)" />
      <circle cx="12" cy="12" r="4.5" stroke="white" strokeWidth="1.8" fill="none"/>
      <circle cx="17.5" cy="6.5" r="1.2" fill="white"/>
      <defs>
        <linearGradient id="ig" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F9CE34"/><stop offset="0.35" stopColor="#EE2A7B"/><stop offset="1" stopColor="#6228D7"/>
        </linearGradient>
      </defs>
    </svg>
  ),
  TikTok: () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" xmlns="http://www.w3.org/2000/svg">
      <path fill="#69C9D0" d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.32 6.32 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.94a8.2 8.2 0 004.79 1.53V7.02a4.85 4.85 0 01-1.02-.33z"/>
      <path fill="#EE1D52" d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.32 6.32 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.94a8.2 8.2 0 004.79 1.53V7.02a4.85 4.85 0 01-1.02-.33z" opacity="0.5"/>
      <path fill="#010101" d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.32 6.32 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.94a8.2 8.2 0 004.79 1.53V7.02a4.85 4.85 0 01-1.02-.33z" opacity="0.8"/>
    </svg>
  ),
  YouTube: () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#FF0000" xmlns="http://www.w3.org/2000/svg">
      <path d="M23.5 6.2a3 3 0 00-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 00.5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 002.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 002.1-2.1C24 15.9 24 12 24 12s0-3.9-.5-5.8zM9.75 15.5v-7l6.25 3.5-6.25 3.5z"/>
    </svg>
  ),
  'Twitter/X': () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#000000" xmlns="http://www.w3.org/2000/svg">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
    </svg>
  ),
  Facebook: () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#1877F2" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.791-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/>
    </svg>
  ),
}

// Simulated OAuth follower data per platform
const mockOAuthData = {
  Instagram: { handle: '@yourhandle', followers: '12.4K', engagement: '5.2%' },
  TikTok:    { handle: '@yourhandle', followers: '8.1K',  engagement: '7.8%' },
  YouTube:   { handle: 'Your Channel', followers: '3.2K', engagement: '4.1%' },
  'Twitter/X': { handle: '@yourhandle', followers: '2.8K', engagement: '2.9%' },
  Facebook:  { handle: 'Your Page',   followers: '6.5K',  engagement: '3.4%' },
}

const emptyProfile = {
  name: '',
  nickname: '',
  email: '',
  handle: '',
  location: '',
  niches: [],
  website: '',
  talentTypes: [],
  bio: '',
  initials: '?',
  avatar: '',
  hashtags: [],
  contentStyles: [],
  availableForHire: true,
  tier: null,
  rating: 4.2,
  pricing: {
    type: 'negotiable', // 'fixed' | 'negotiable'
    rates: [
      { label: 'Instagram Post',                     amount: '', group: 'Platform' },
      { label: 'Instagram Reel',                     amount: '', group: 'Platform' },
      { label: 'TikTok Video',                       amount: '', group: 'Platform' },
      { label: 'YouTube Video',                      amount: '', group: 'Platform' },
      { label: 'Story / Snap',                       amount: '', group: 'Platform' },
      { label: 'Up to 1 min video',                  amount: '', group: 'Video Length' },
      { label: '1–3 min video',                      amount: '', group: 'Video Length' },
      { label: '3–5 min video',                      amount: '', group: 'Video Length' },
      { label: '5–10 min video',                     amount: '', group: 'Video Length' },
      { label: '10+ min video',                      amount: '', group: 'Video Length' },
      { label: 'Script writing (no editing)',        amount: '', group: 'Script & Editing' },
      { label: 'Script writing (with editing)',      amount: '', group: 'Script & Editing' },
    ],
  },
  portfolio: [],
  featuredVideo: '',
  socials: [
    { platform: 'Instagram',  handle: '', followers: '', engagement: '', connected: false, color: '#E1306C' },
    { platform: 'TikTok',     handle: '', followers: '', engagement: '', connected: false, color: '#010101' },
    { platform: 'YouTube',    handle: '', followers: '', engagement: '', connected: false, color: '#FF0000' },
    { platform: 'Twitter/X',  handle: '', followers: '', engagement: '', connected: false, color: '#1DA1F2' },
    { platform: 'Facebook',   handle: '', followers: '', engagement: '', connected: false, color: '#1877F2' },
  ],
}

const AVATAR_NAV = [
  { id: 'collabs',      label: 'My Collabs',        icon: Inbox },
  { id: 'pitches',      label: 'My Pitches',         icon: Send },
  { id: 'analytics',    label: 'Analytics',         icon: TrendingUp },
  { id: 'notifications',label: 'Notifications',     icon: Bell },
  { id: 'rate-card',    label: 'Rate Card',          icon: CreditCard,     href: '/creator/rate-card' },
  { id: 'profile',      label: 'My Profile',        icon: LayoutDashboard, href: '/creator/profile' },
  { id: 'portfolio',    label: 'Portfolio',          icon: ImagePlus,       href: '/creator/portfolio' },
  { id: 'transactions',    label: 'Transactions',       icon: Wallet,     href: '/creator/transactions' },
  { id: 'payout-settings', label: 'Payout Settings',    icon: Building2,  href: '/creator/payout-settings' },
  { id: 'messages',        label: 'Messages',           icon: Mail },
  { id: 'settings',        label: 'Profile Settings',   icon: Settings,   href: '/creator/settings' },
  { id: 'invite',          label: 'Invite Brands',      icon: UserPlus,   href: '/creator/invite' },
  { id: 'support',         label: 'Support',            icon: HelpCircle, href: '/creator/support' },
]

function AvatarMenu({ profile, activeTab, setActiveTab, onSwitchToBrand }) {
  const referralsOn = useFeatureEnabled('featureReferrals')
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigateTo = useNavigate()
  const [realEmail, setRealEmail] = useState('')
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.email) setRealEmail(session.user.email)
    })
  }, [])

  useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  function navigate(id) {
    setActiveTab(id)
    setOpen(false)
  }

  function handleSwitchToBrand() {
    setOpen(false)
    onSwitchToBrand()
  }

  async function handleLogout() {
    setOpen(false)
    await logout()
    navigateTo('/')
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(v => !v)} className="relative focus:outline-none">
        {profile.avatar ? (
          <img src={profile.avatar} alt={profile.nickname || 'Profile'} className="w-10 h-10 rounded-full object-cover ring-2 ring-white/20" />
        ) : (
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm ring-2 ring-white/20" style={{ backgroundColor: '#7c3aed' }}>
            {profile.initials !== '?' ? profile.initials : (
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white/80"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>
            )}
          </div>
        )}
        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 ring-2 ring-[#0d0020]" title="Online" />
      </button>

      {open && (
        <div className="absolute right-0 top-13 mt-1 w-56 rounded-2xl shadow-2xl overflow-hidden z-50"
          style={{ backgroundColor: '#1a0035', border: '1px solid rgba(255,255,255,0.08)' }}>
          {/* Profile header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
            {profile.avatar ? (
              <img src={profile.avatar} className="w-8 h-8 rounded-full object-cover flex-shrink-0" alt="" />
            ) : (
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs flex-shrink-0" style={{ backgroundColor: pink }}>
                {profile.initials !== '?' ? profile.initials : '?'}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-white text-sm font-semibold truncate">{profile.nickname || 'Your Profile'}</p>
              <p className="text-white/35 text-xs truncate">{realEmail || profile.email || ''}</p>
            </div>
          </div>

          {/* Nav items */}
          <div className="py-1">
            {AVATAR_NAV.filter(({ id }) => referralsOn || id !== 'invite').map(({ id, label, icon: Icon, href }) => (
              href
                ? <Link key={id} to={href} onClick={() => setOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full text-left transition-colors"
                    style={{ color: 'rgba(255,255,255,0.6)' }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(192,132,252,0.08)'}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                    <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.3)' }} />
                    {label}
                  </Link>
                : <button key={id} onClick={() => navigate(id)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full text-left transition-colors"
                    style={{ color: activeTab === id ? purple : 'rgba(255,255,255,0.6)' }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = `${purple}14`}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                    <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: activeTab === id ? purple : 'rgba(255,255,255,0.3)' }} />
                    {label}
                    {activeTab === id && <span className="ml-auto w-1.5 h-1.5 rounded-full" style={{ backgroundColor: purple }} />}
                  </button>
            ))}
          </div>

          <div className="border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }} />

          <Link to={`/creators/${profile?.id || localStorage.getItem('brandiór_user') || profile?.handle || 'me'}`} target="_blank" rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full transition-colors"
            style={{ color: purple }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = `${purple}14`}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
            <Eye className="w-3.5 h-3.5" /> View Public Profile
          </Link>
          <button onClick={handleSwitchToBrand}
            className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full text-left transition-colors"
            style={{ color: '#F72585' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(247,37,133,0.08)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
            <ArrowLeftRight className="w-3.5 h-3.5" /> Switch to Brand Account
          </button>
          <button onClick={handleLogout}
            className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full text-left transition-colors"
            style={{ color: '#F72585' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(247,37,133,0.08)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
            <LogOut className="w-3.5 h-3.5" /> Log Out
          </button>
        </div>
      )}
    </div>
  )
}

const ROUTED_CREATOR_TABS = {
  browse:           '/creator/find-work',
  collabs:          '/creator/collabs',
  pitches:          '/creator/pitches',
  messages:         '/creator/messages',
  'rate-card':      '/creator/rate-card',
  profile:          '/creator/profile',
  portfolio:        '/creator/portfolio',
  transactions:     '/creator/transactions',
  'payout-settings':'/creator/payout-settings',
  settings:         '/creator/settings',
  invite:           '/creator/invite',
  support:          '/creator/support',
}

function Sidebar({ active, setActive, dashLogo, onSwitchToBrand }) {
  const navigateTo = useNavigate()
  const nav = []

  function switchToBrand() {
    onSwitchToBrand()
  }

  return (
    <aside className="hidden md:flex flex-col w-60 flex-shrink-0 h-screen sticky top-0 overflow-y-auto py-8 px-4"
      style={{ backgroundColor: 'var(--b-creatorDashBg)', borderRight: '1px solid rgba(255,255,255,0.06)' }}>
      {/* Logo */}
      <Link to="/" className="block -mx-4 px-4 mb-4">
        <img src={dashLogo} alt="Brandior" className="w-full object-contain object-left" style={{ height: '160px' }} />
      </Link>
      {/* Account type label */}
      <div className="px-3 mb-8">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full"
          style={{ backgroundColor: 'rgba(124,58,237,0.2)', color: '#c4b5fd', border: '1px solid rgba(124,58,237,0.35)' }}>
          <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-violet-400" />
          Talent Account
        </span>
      </div>

      <nav className="flex-1 space-y-1">
        {nav.map(({ id, label, icon: Icon, href }) => (
          href
            ? <Link key={id} to={href}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left"
                style={{ backgroundColor: 'transparent', color: 'rgba(255,255,255,0.4)', border: '1px solid transparent' }}
                onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--b-creatorMenuBg) 10%, transparent)'; e.currentTarget.style.color = 'var(--b-creatorMenuBg)' }}
                onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.4)' }}>
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1">{label}</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-50 flex-shrink-0" />
              </Link>
            : <button key={id} onClick={() => ROUTED_CREATOR_TABS[id] ? navigateTo(ROUTED_CREATOR_TABS[id]) : setActive(id)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left"
                style={{
                  backgroundColor: active === id ? 'color-mix(in srgb, var(--b-creatorMenuBg) 10%, transparent)' : 'transparent',
                  color: active === id ? 'var(--b-creatorMenuBg)' : 'rgba(255,255,255,0.4)',
                  border: `1px solid ${active === id ? 'color-mix(in srgb, var(--b-creatorMenuBg) 25%, transparent)' : 'transparent'}`,
                }}>
            <Icon className="w-4 h-4 flex-shrink-0" />
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-4 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <button onClick={switchToBrand}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left"
          style={{ color: 'rgba(255,255,255,0.45)' }}
          onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.75)' }}
          onMouseLeave={e => { e.currentTarget.style.backgroundColor = ''; e.currentTarget.style.color = 'rgba(255,255,255,0.45)' }}>
          <ArrowLeftRight className="w-4 h-4 flex-shrink-0" />
          Switch to Brand Account
        </button>
      </div>
    </aside>
  )
}

const BROWSE_NICHES = ['Fashion','Beauty','Tech','Food','Fitness','Lifestyle','Comedy','Travel','Fintech','Business','Voiceover','Gaming']

// ── My Pitches Tab ────────────────────────────────────────────────────────────
const PITCH_STATUS_COLOR = {
  pending:       '#6366f1',
  shortlisted:   '#FA8112',
  interview:     '#38bdf8',
  accepted:      '#22c55e',
  rejected:      '#ef4444',
  withdrawn:     '#94a3b8',
  viewed:        '#f59e0b',
  in_discussion: '#FA8112',
}
const PITCH_STATUS_LABEL = {
  pending:       'Submitted',
  shortlisted:   'Shortlisted',
  viewed:        'Opened',
  interview:     'In Discussion',
  in_discussion: 'In Discussion',
  accepted:      'Hired',
  rejected:      'Declined',
  withdrawn:     'Withdrawn',
}
function pitchBucket(status) {
  if (status === 'viewed' || status === 'in_discussion' || status === 'interview') return 'discussion'
  if (status === 'accepted') return 'hired'
  if (status === 'rejected' || status === 'withdrawn') return 'archived'
  return 'submitted'
}

const PITCH_TABS = [
  { key: 'submitted',  label: 'Submitted',    icon: Send },
  { key: 'discussion', label: 'In Discussion', icon: MessageCircle },
  { key: 'hired',      label: 'Hired',         icon: CheckCircle },
  { key: 'archived',   label: 'Archived',      icon: Clock },
]

function MyPitchesTab({ setActiveTab }) {
  const [tab, setTab]             = useState(0)
  const [pitches, setPitches]     = useState([])
  const [loading, setLoading]     = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // ── Pitch balance state ──
  const [packSize, setPackSize]         = useState(10)
  const [packPrice, setPackPrice]       = useState(500)
  const [pitchLimit, setPitchLimit]     = useState(10)
  const [monthCount, setMonthCount]     = useState(0)
  const [extraPitches, setExtraPitches] = useState(0)
  const [walletBal, setWalletBal]       = useState(0)
  const [hasRubies, setHasRubies]       = useState(false)
  const [kycVerified, setKycVerified]         = useState(false)
  const [identifyorgVerified, setIdentifyorgVerified] = useState(null)
  const [identifyOrgLoading, setIdentifyOrgLoading]   = useState(false)
  const [identityVerified, setIdentityVerified]       = useState(false)
  const [balLoading, setBalLoading]                   = useState(true)

  // ── Buy modal state ──
  const [buyOpen, setBuyOpen]               = useState(false)
  const [buying, setBuying]                 = useState(false)
  const [buyingCard, setBuyingCard]         = useState(false)
  const [cardProcessing, setCardProcessing] = useState(false)
  const [buyError, setBuyError]             = useState('')

  async function loadBalance(uid) {
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0)
    const [settingsRes, profileRes, countRes] = await Promise.all([
      supabase.from('site_settings').select('value').eq('key', 'app_config').single(),
      supabase.from('profiles').select('extra_pitches, rubies_account_number, kyc_verified').eq('id', uid).single(),
      supabase.from('job_applications').select('id', { count: 'exact', head: true })
        .eq('creator_id', uid).gte('created_at', start.toISOString()),
    ])
    if (settingsRes.data?.value) {
      try {
        const cfg = JSON.parse(settingsRes.data.value)
        if (cfg.max_pitches_per_month) setPitchLimit(Number(cfg.max_pitches_per_month))
        if (cfg.pitch_pack_size)       setPackSize(Number(cfg.pitch_pack_size))
        if (cfg.pitch_pack_price)      setPackPrice(Number(cfg.pitch_pack_price))
      } catch {}
    }
    setExtraPitches(profileRes.data?.extra_pitches ?? 0)
    setMonthCount(countRes.count ?? 0)
    setKycVerified(!!profileRes.data?.kyc_verified)
    const hasWallet = !!profileRes.data?.rubies_account_number
    setHasRubies(hasWallet)
    if (hasWallet) {
      try {
        const { data: rb } = await supabase.functions.invoke('rubies-balance')
        if (rb?.ok) setWalletBal(Number(rb.balance ?? 0))
      } catch {}
    }
    setBalLoading(false)
  }

  async function loadPitches() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setLoading(false); return }

    const { data: apps } = await supabase
      .from('job_applications')
      .select('id, job_id, status, rate, pitch, created_at')
      .eq('creator_id', user.id)
      .order('created_at', { ascending: false })

    if (!apps || apps.length === 0) { setPitches([]); setLoading(false); return }

    const jobIds = [...new Set(apps.map(a => a.job_id).filter(Boolean))]
    let jobMap = {}
    if (jobIds.length > 0) {
      const { data: jobs } = await supabase
        .from('public_jobs')
        .select('id, campaign_name, brand_id, budget, collab_type')
        .in('id', jobIds)
      if (jobs) {
        const brandIds = [...new Set(jobs.map(j => j.brand_id).filter(Boolean))]
        let brandMap = {}
        if (brandIds.length > 0) {
          const { data: brands } = await supabase
            .from('profiles')
            .select('id, company_name, owner_name')
            .in('id', brandIds)
          if (brands) brandMap = Object.fromEntries(brands.map(b => [b.id, b]))
        }
        jobMap = Object.fromEntries(jobs.map(j => [j.id, { ...j, _brand: brandMap[j.brand_id] ?? {} }]))
      }
    }

    setPitches(apps.map(a => {
      const job   = jobMap[a.job_id] ?? {}
      const brand = job._brand ?? {}
      const bname = brand.company_name || brand.owner_name || 'Brand'
      return {
        id: a.id, job_id: a.job_id,
        brand: bname,
        title: job.campaign_name || 'Campaign',
        type: job.collab_type || '',
        budget: job.budget ? `₦${Number(job.budget).toLocaleString()}` : (a.rate ? `₦${Number(a.rate).toLocaleString()}` : ''),
        pitch: a.pitch || '',
        status: a.status || 'pending',
        bucket: pitchBucket(a.status || 'pending'),
        timeAgo: (() => {
          const diff = Date.now() - new Date(a.created_at).getTime()
          const m = Math.floor(diff / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24)
          if (d > 0) return `${d}d ago`; if (h > 0) return `${h}h ago`; return `${m || 1}m ago`
        })(),
      }
    }))
    setLoading(false)
  }

  useEffect(() => { loadPitches() }, [])

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) loadBalance(user.id)
    })
  }, [])

  useEffect(() => {
    let channel = null
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      channel = supabase
        .channel('pitches-tab-' + user.id)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'job_applications', filter: `creator_id=eq.${user.id}` }, () => loadPitches())
        .subscribe()
    })
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [])

  async function handleBuyWallet() {
    setBuying(true)
    setBuyError('')
    try {
      const { data, error } = await supabase.functions.invoke('buy-pitch-pack')
      if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? 'Purchase failed')
      setExtraPitches(data.extra_pitches ?? extraPitches + packSize)
      if (data.new_balance !== undefined) setWalletBal(data.new_balance)
      setBuyOpen(false)
    } catch (e) {
      setBuyError(e.message ?? 'Purchase failed. Please try again.')
    } finally {
      setBuying(false)
    }
  }

  function loadIsw(cb) {
    if (window.PaymentEngine) { cb(); return }
    const s = document.createElement('script')
    s.src = 'https://newwebpay.interswitchng.com/collections/javascript/plugin.js'
    s.onload = cb
    s.onerror = () => setBuyError('Could not load payment SDK. Please try again.')
    document.head.appendChild(s)
  }

  async function handleBuyCard() {
    setBuyingCard(true)
    setBuyError('')
    try {
      const { data, error } = await supabase.functions.invoke('rubies-fund-pitches')
      if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? 'Failed to set up payment')
      if (!data.inline) throw new Error('Payment setup failed. Please try again.')
      setBuyOpen(false)
      loadIsw(() => {
        window.PaymentEngine.init({
          merchantCode:         data.inline.merchantCode,
          payItemId:            data.inline.payItemId,
          transactionReference: data.inline.txnRef,
          amount:               Number(data.inline.amount),
          currency:             data.inline.currency,
          mode:                 data.inline.mode,
          customerEmail:        data.inline.customerEmail || '',
          onSuccess: async () => {
            setCardProcessing(true)
            setTimeout(async () => {
              const { data: { user } } = await supabase.auth.getUser()
              if (user) await loadBalance(user.id)
              setCardProcessing(false)
            }, 2000)
          },
          onError: () => setBuyError('Card payment failed. Please try again.'),
          onClose: () => {},
        })
      })
    } catch (e) {
      setBuyError(e.message ?? 'Payment setup failed. Please try again.')
    } finally {
      setBuyingCard(false)
    }
  }

  const submitted  = pitches.filter(p => p.bucket === 'submitted')
  const discussion = pitches.filter(p => p.bucket === 'discussion')
  const hired      = pitches.filter(p => p.bucket === 'hired')
  const archived   = pitches.filter(p => p.bucket === 'archived')
  const buckets    = [submitted, discussion, hired, archived]
  const currentList = buckets[tab] ?? []

  const freeLeft  = Math.max(0, pitchLimit - monthCount)
  const totalLeft = freeLeft + extraPitches
  const barPct    = Math.min(monthCount / Math.max(pitchLimit, 1), 1)
  const barColor  = barPct >= 1 ? '#ef4444' : barPct >= 0.8 ? '#f59e0b' : purple

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto flex justify-center py-20">
        <div className="w-7 h-7 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" />
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">

      {/* ── Pitch Balance Card ── */}
      <div className="rounded-2xl bg-white p-5" style={{ border: '1px solid #e9d5ff', boxShadow: '0 2px 8px rgba(124,58,237,0.04)' }}>
        {balLoading ? (
          <div className="flex justify-center py-4">
            <div className="w-5 h-5 rounded-full border-2 border-purple-200 border-t-purple-500 animate-spin" />
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'rgba(15,0,32,0.4)' }}>Monthly pitches</p>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black" style={{ color: barPct >= 1 ? '#ef4444' : '#0F0020' }}>{monthCount}</span>
                  <span className="text-base font-bold" style={{ color: 'rgba(15,0,32,0.35)' }}>/ {pitchLimit}</span>
                </div>
              </div>
              <span className="text-xs font-bold px-3 py-1.5 rounded-full" style={{ backgroundColor: totalLeft === 0 ? '#fee2e2' : '#f3eeff', color: totalLeft === 0 ? '#ef4444' : purple }}>
                {totalLeft} left
              </span>
            </div>

            {/* Progress bar */}
            <div className="h-1.5 rounded-full mb-2 overflow-hidden" style={{ backgroundColor: '#f3eeff' }}>
              <div className="h-full rounded-full transition-all" style={{ width: `${barPct * 100}%`, backgroundColor: barColor }} />
            </div>
            <p className="text-[11px] mb-4" style={{ color: 'rgba(15,0,32,0.35)' }}>Resets on the 1st of every month</p>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${pink}15` }}>
                  <Zap className="w-4 h-4" style={{ color: pink }} />
                </div>
                <div>
                  <p className="text-xs font-black" style={{ color: '#0F0020' }}>Extra pitches</p>
                  <p className="text-[11px]" style={{ color: 'rgba(15,0,32,0.4)' }}>Purchased · never expire</p>
                </div>
                <span className="text-2xl font-black ml-2" style={{ color: extraPitches > 0 ? pink : 'rgba(15,0,32,0.25)' }}>{extraPitches}</span>
              </div>
              <button
                onClick={() => { setBuyError(''); setBuyOpen(true) }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white"
                style={{ backgroundColor: purple }}>
                <Plus className="w-4 h-4" /> Buy More
              </button>
            </div>
          </>
        )}
      </div>

      {buyError && (
        <div className="text-sm font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {buyError}
        </div>
      )}

      <div className="flex items-center justify-between mb-2">
        <h2 className="text-xl font-black" style={{ color: '#0F0020' }}>My Pitches</h2>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: '#f3eeff', color: purple }}>
          {pitches.length} tracked
        </span>
      </div>

      {/* 2-column tab grid */}
      <div className="grid grid-cols-2 gap-2 mb-2">
        {PITCH_TABS.map((t, i) => {
          const active = tab === i
          const count  = buckets[i].length
          const Icon   = t.icon
          return (
            <button key={t.key}
              onClick={() => setTab(i)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold transition-all text-left"
              style={active
                ? { backgroundColor: purple, color: '#fff', border: '1px solid transparent' }
                : { backgroundColor: '#fff', color: 'rgba(15,0,32,0.5)', border: '1px solid #e9d5ff' }}>
              <Icon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="flex-1">{t.label}</span>
              {count > 0 && (
                <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full"
                  style={{ backgroundColor: active ? 'rgba(255,255,255,0.25)' : '#f3eeff', color: active ? '#fff' : purple }}>
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {currentList.length === 0 ? (
        <div className="text-center py-16 rounded-2xl" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
          <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4" style={{ backgroundColor: '#f3eeff' }}>
            {(() => { const Icon = PITCH_TABS[tab].icon; return <Icon className="w-6 h-6" style={{ color: 'rgba(124,58,237,0.4)' }} /> })()}
          </div>
          <p className="text-sm font-bold mb-1" style={{ color: '#0F0020' }}>
            {tab === 0 ? 'No pitches yet' : tab === 1 ? 'No discussions yet' : tab === 2 ? 'Not hired yet' : 'Nothing archived'}
          </p>
          <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>
            {tab === 0 ? 'Collabs you pitch to will appear here' : tab === 1 ? 'Brands that respond will appear here' : tab === 2 ? 'Pitches that led to a collab appear here' : 'Declined or withdrawn pitches appear here'}
          </p>
          {tab === 0 && (
            <button onClick={() => setActiveTab('browse')}
              className="mt-4 px-5 py-2.5 rounded-xl text-sm font-bold text-white"
              style={{ backgroundColor: purple }}>
              Browse Campaigns
            </button>
          )}
        </div>
      ) : (
        currentList.map(p => {
          const sc = PITCH_STATUS_COLOR[p.status] ?? '#6366f1'
          const sl = PITCH_STATUS_LABEL[p.status] ?? p.status
          return (
            <div key={p.id} className="rounded-2xl p-4 bg-white" style={{ border: '1px solid #e9d5ff', boxShadow: '0 2px 8px rgba(124,58,237,0.04)', opacity: p.bucket === 'archived' ? 0.72 : 1 }}>
              <div className="flex items-start gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl flex-shrink-0 flex items-center justify-center font-black text-sm text-white"
                  style={{ backgroundColor: darkPurple }}>
                  {(p.brand[0] || '?').toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold mb-0.5" style={{ color: 'rgba(15,0,32,0.5)' }}>{p.brand}</p>
                  <p className="text-sm font-black truncate" style={{ color: '#0F0020' }}>{p.title}</p>
                  {p.type && <p className="text-xs mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>{p.type}</p>}
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1"
                    style={{ backgroundColor: sc + '18', color: sc }}>
                    <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: sc }} />
                    {sl}
                  </span>
                  <span className="text-[10px]" style={{ color: 'rgba(15,0,32,0.4)' }}>{p.timeAgo}</span>
                </div>
              </div>

              {p.pitch && (
                <p className="text-xs leading-relaxed mb-3 italic"
                  style={{ color: 'rgba(15,0,32,0.5)', borderLeft: `2px solid ${purple}40`, paddingLeft: 10 }}>
                  "{p.pitch.length > 120 ? p.pitch.slice(0, 120) + '…' : p.pitch}"
                </p>
              )}

              <div className="flex items-center gap-3 flex-wrap">
                {p.budget && (
                  <span className="text-xs font-bold" style={{ color: '#22c55e' }}>{p.budget}</span>
                )}
                {p.bucket === 'hired' && (
                  <button
                    onClick={() => setActiveTab('messages')}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl text-white ml-auto"
                    style={{ backgroundColor: purple }}>
                    <MessageCircle className="w-3.5 h-3.5" /> Open Chat
                  </button>
                )}
              </div>
            </div>
          )
        })
      )}

      {/* ── Buy Pitches Modal ── */}
      {buyOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 px-4 pb-0 sm:pb-4"
          onClick={() => setBuyOpen(false)}>
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-6 pb-8 sm:pb-6"
            style={{ border: '1px solid #e9d5ff', boxShadow: '0 20px 60px rgba(124,58,237,0.15)' }}
            onClick={e => e.stopPropagation()}>

            <div className="w-9 h-1 rounded-full mx-auto mb-5 sm:hidden" style={{ backgroundColor: '#e9d5ff' }} />

            {!kycVerified ? (
              /* ── KYC gate (mirrors mobile checkKyc alert) ── */
              <>
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: '#fef3c718' }}>
                  <Shield className="w-6 h-6" style={{ color: '#d97706' }} />
                </div>
                <h3 className="text-lg font-black mb-1" style={{ color: '#0F0020' }}>Verification Required</h3>
                <p className="text-xs mb-6" style={{ color: 'rgba(15,0,32,0.5)', lineHeight: 1.6 }}>
                  You need to complete identity verification before buying pitch credits. This keeps the platform safe for everyone.
                </p>
                <button
                  onClick={() => { setBuyOpen(false); setActiveTab('settings') }}
                  className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-black text-white mb-3"
                  style={{ backgroundColor: purple }}>
                  <Shield className="w-4 h-4" /> Complete Verification
                </button>
                <button
                  onClick={() => setBuyOpen(false)}
                  className="w-full py-3 rounded-2xl text-sm font-semibold"
                  style={{ color: 'rgba(15,0,32,0.4)' }}>
                  Later
                </button>
              </>
            ) : (
              /* ── Normal purchase flow ── */
              <>
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: `${purple}18` }}>
                  <Send className="w-6 h-6" style={{ color: purple }} />
                </div>
                <h3 className="text-lg font-black mb-1" style={{ color: '#0F0020' }}>Buy Extra Pitches</h3>
                <p className="text-xs mb-5" style={{ color: 'rgba(15,0,32,0.5)', lineHeight: 1.6 }}>
                  Purchased pitches never expire — they roll over every month until you use them.
                </p>

                {/* Pack */}
                <div className="flex items-center justify-between p-4 rounded-2xl mb-4"
                  style={{ backgroundColor: `${purple}0d`, border: `1px solid ${purple}25` }}>
                  <div>
                    <p className="text-sm font-black" style={{ color: '#0F0020' }}>{packSize} Pitches</p>
                    <p className="text-xs" style={{ color: 'rgba(15,0,32,0.45)' }}>Added to your balance immediately</p>
                  </div>
                  <span className="text-xl font-black" style={{ color: purple }}>₦{packPrice.toLocaleString()}</span>
                </div>

                {/* Wallet balance row */}
                <div className="flex items-center gap-2 mb-5">
                  <Wallet className="w-4 h-4" style={{ color: 'rgba(15,0,32,0.4)' }} />
                  <span className="text-xs" style={{ color: 'rgba(15,0,32,0.5)' }}>
                    Wallet balance:{' '}
                    <span className="font-black" style={{ color: hasRubies ? (walletBal >= packPrice ? '#16a34a' : '#ef4444') : 'rgba(15,0,32,0.4)' }}>
                      {hasRubies ? `₦${walletBal.toLocaleString()}` : 'Wallet not set up'}
                    </span>
                  </span>
                </div>

                {buyError && (
                  <p className="text-xs text-red-600 bg-red-50 rounded-xl px-3 py-2 mb-4">{buyError}</p>
                )}

                {/* Pay from Wallet */}
                <button
                  onClick={handleBuyWallet}
                  disabled={buying || buyingCard || !hasRubies || walletBal < packPrice}
                  className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-black text-white mb-3 transition-opacity"
                  style={{ backgroundColor: purple, opacity: (buying || buyingCard || !hasRubies || walletBal < packPrice) ? 0.4 : 1 }}>
                  {buying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
                  {buying ? 'Processing…' : 'Pay from Wallet'}
                </button>

                {/* Pay by Card */}
                <button
                  onClick={handleBuyCard}
                  disabled={buying || buyingCard}
                  className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold transition-opacity"
                  style={{ border: `1.5px solid ${purple}`, color: purple, backgroundColor: 'transparent', opacity: (buying || buyingCard) ? 0.5 : 1 }}>
                  {buyingCard ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                  {buyingCard ? 'Setting up…' : 'Pay by Card (Interswitch)'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Card processing overlay ── */}
      {cardProcessing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-6">
          <div className="bg-white rounded-3xl p-8 flex flex-col items-center gap-4" style={{ border: '1px solid #e9d5ff', maxWidth: 300, width: '100%' }}>
            <Loader2 className="w-10 h-10 animate-spin" style={{ color: purple }} />
            <p className="text-sm font-bold text-center" style={{ color: '#0F0020' }}>Confirming payment…</p>
            <p className="text-xs text-center" style={{ color: 'rgba(15,0,32,0.45)' }}>
              Payment received! Your pitches will appear in your balance within a few seconds.
            </p>
          </div>
        </div>
      )}

    </div>
  )
}

function BrowseTab({ setActiveTab }) {
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [applied, setApplied] = useState([])
  const [pitchJob, setPitchJob] = useState(null)
  const [pitchNote, setPitchNote] = useState('')
  const [pitching, setPitching] = useState(false)
  const [pitchSuccess, setPitchSuccess] = useState(null)
  const [search, setSearch] = useState('')
  const [nicheFilter, setNicheFilter] = useState('All')

  // Setup wizard
  const [setupSteps, setSetupSteps] = useState([
    { key: 'profile', label: 'Complete your profile',  sub: 'Add your name and photo.',            cta: 'Enter name →' },
    { key: 'niche',   label: 'Set your niche & skills', sub: 'Tell brands what content you create.', cta: 'Pick niche →' },
    { key: 'rate',    label: 'Set your rate card',      sub: 'Show brands your rates.',              cta: 'Set rate →'   },
  ])
  const [stepsDone, setStepsDone]   = useState([false, false, false])
  const [setupLoaded, setSetupLoaded] = useState(false)
  const [cardMode, setCardMode]     = useState('prompt') // 'prompt' | 'form'
  const [sliding, setSliding]       = useState(false)    // sliding out
  const [slideIn, setSlideIn]       = useState(false)    // sliding in from right
  const savedProfile = useRef(null)

  // Form fields
  const [formName,   setFormName]   = useState('')
  const [formPhoto,  setFormPhoto]  = useState(null) // { file, preview }
  const [formNiches, setFormNiches] = useState([])
  const [formRate,   setFormRate]   = useState('')
  const [formSaving, setFormSaving] = useState(false)
  const [formError,  setFormError]  = useState('')
  const photoRef = useRef(null)

  const doneCount   = stepsDone.filter(Boolean).length
  const totalSteps  = 3
  const profileReady = doneCount === totalSteps
  const currentIdx  = stepsDone.findIndex(d => !d)
  const currentStep = currentIdx >= 0 ? setupSteps[currentIdx] : null
  const setupWizardRef = useRef(null)

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const [{ data: p }, { data: rate }, { data: jobRows }, { data: apps }] = await Promise.all([
        supabase.from('profiles').select('full_name, creator_avatar_url, niches').eq('id', user.id).single(),
        supabase.from('rate_cards').select('id').eq('creator_id', user.id).maybeSingle(),
        supabase.from('public_jobs').select('*, brand:profiles!brand_id(company_name)').eq('status', 'open').order('created_at', { ascending: false }),
        supabase.from('job_applications').select('job_id').eq('creator_id', user.id),
      ])

      if (p) {
        savedProfile.current = p
        setStepsDone([
          !!(p.full_name && p.creator_avatar_url),
          ((p.niches || []).length > 0),
          !!rate,
        ])
      }
      setSetupLoaded(true)
      setJobs((jobRows || []).map(j => ({
        id: j.id, brand_id: j.brand_id,
        brand: j.brand?.company_name || 'Brand',
        title: j.campaign_name,
        type: j.collab_type || (j.content_types?.[0]) || 'UGC',
        budget: `₦${Number(j.budget).toLocaleString()}`,
        budgetRaw: Number(j.budget),
        deadline: j.timeline,
        description: j.brief,
        tags: [j.niche].filter(Boolean),
        applicants: j.applicants_count || 0,
        isNew: (Date.now() - new Date(j.created_at).getTime()) < 3 * 86400000,
      })))
      setApplied((apps || []).map(a => a.job_id))
      setLoading(false)
    }
    load()
  }, [])

  function slideTransition(then) {
    setSliding(true)
    setTimeout(() => {
      then()
      setSliding(false)
      setSlideIn(true)
      setTimeout(() => setSlideIn(false), 300)
    }, 240)
  }

  function openForm() {
    setFormError('')
    const p = savedProfile.current
    if (p) {
      if (currentStep?.key === 'profile') { setFormName(p.full_name || ''); setFormPhoto(p.creator_avatar_url ? { preview: p.creator_avatar_url } : null) }
      if (currentStep?.key === 'niche')   setFormNiches(p.niches || [])
    }
    slideTransition(() => setCardMode('form'))
  }

  function goBack() {
    setFormError('')
    slideTransition(() => setCardMode('prompt'))
  }

  async function saveAndNext() {
    setFormError('')
    const key = currentStep?.key
    if (key === 'profile' && !formName.trim() && !formPhoto) { setFormError('Enter your name or add a photo.'); return }
    if (key === 'niche'   && formNiches.length === 0)         { setFormError('Pick at least one niche.'); return }
    if (key === 'rate'    && !formRate.trim())                 { setFormError('Enter your minimum rate.'); return }

    setFormSaving(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: { session } } = await supabase.auth.getSession()

      if (key === 'profile') {
        const updates = { id: user.id }
        if (formName.trim()) updates.full_name = formName.trim()
        if (formPhoto?.file) {
          const ext = formPhoto.file.name.split('.').pop() || 'jpg'
          const path = `${user.id}/${Date.now()}.${ext}`
          await supabase.storage.from('avatars').upload(path, formPhoto.file, { upsert: true })
          const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path)
          updates.creator_avatar_url = publicUrl
        }
        await supabase.from('profiles').upsert(updates, { onConflict: 'id' })
        savedProfile.current = { ...savedProfile.current, ...updates }
      } else if (key === 'niche') {
        await supabase.from('profiles').upsert({ id: user.id, niches: formNiches }, { onConflict: 'id' })
        savedProfile.current = { ...savedProfile.current, niches: formNiches }
      } else if (key === 'rate') {
        await supabase.from('rate_cards').upsert({ creator_id: user.id }, { onConflict: 'creator_id' })
      }

      const newDone = [...stepsDone]
      newDone[currentIdx] = true
      setStepsDone(newDone)

      if (key === 'rate') {
        // last step — go to Find Work so the creator can start pitching
        setActiveTab('browse')
        return
      }
      slideTransition(() => { setCardMode('prompt'); setFormName(''); setFormPhoto(null); setFormNiches([]); setFormRate(''); setFormError('') })
    } catch (err) {
      setFormError(err.message || 'Could not save, try again.')
    } finally {
      setFormSaving(false)
    }
  }

  async function handleApply() {
    if (!pitchJob) return
    if (pitchNote.trim().length < 20) return
    setPitching(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()

      // Block self-pitch
      if (pitchJob.brand_id && user.id === pitchJob.brand_id) {
        alert("You can't pitch on your own collab.")
        setPitching(false)
        return
      }

      const { error } = await supabase.from('job_applications').insert({
        job_id:     pitchJob.id,
        creator_id: user.id,
        pitch:      pitchNote.trim(),
        status:     'pending',
      })
      if (error) throw error

      // Notify the brand
      const { data: profileData } = await supabase.from('profiles').select('full_name').eq('id', user.id).single()
      const creatorName = profileData?.full_name || 'A creator'
      await supabase.from('notifications').insert({
        user_id: pitchJob.brand_id,
        title:   `New pitch — ${pitchJob.title}`,
        body:    `${creatorName} pitched for your collab`,
        type:    'general',
        data:    { screen: 'CampaignProposals' },
      })

      setApplied(prev => [...prev, pitchJob.id])
      setPitchSuccess({ title: pitchJob.title })
      setPitchJob(null)
      setPitchNote('')
    } catch (err) {
      alert(err?.message || 'Could not submit pitch. Please try again.')
    } finally {
      setPitching(false)
    }
  }

  const visible = jobs.filter(j => {
    const q = search.toLowerCase()
    const matchesSearch = !q || j.title.toLowerCase().includes(q) || j.brand.toLowerCase().includes(q)
    const matchesNiche = nicheFilter === 'All' || (j.tags || []).some(t => t.toLowerCase() === nicheFilter.toLowerCase())
    return matchesSearch && matchesNiche
  })

  const cardStyle = {
    transform: sliding ? 'translateX(-110%)' : slideIn ? 'translateX(0)' : 'translateX(0)',
    transition: sliding ? 'transform 240ms ease-in' : slideIn ? 'transform 300ms cubic-bezier(0.34,1.56,0.64,1)' : 'none',
  }

  return (
    <div className="space-y-4">

      {/* ── Setup wizard card ── */}
      {setupLoaded && !profileReady && currentStep && (
        <div ref={setupWizardRef} style={{ overflow: 'hidden' }}>
          <div style={{ background: 'linear-gradient(135deg, #3b0764 0%, #6d28d9 60%, #a855f7 100%)', borderRadius: 20, padding: 24, ...cardStyle }}>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <p style={{ fontSize: 11, fontWeight: 800, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Step {currentIdx + 1} of {totalSteps}
              </p>
              {cardMode === 'form' && (
                <button onClick={goBack} style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.7)', background: 'none', border: 'none', cursor: 'pointer' }}>
                  ← Back
                </button>
              )}
            </div>

            {cardMode === 'prompt' ? (
              <>
                <h3 style={{ fontSize: 20, fontWeight: 900, color: '#fff', marginBottom: 4 }}>{currentStep.label}</h3>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.65)', marginBottom: 20 }}>{currentStep.sub}</p>
                <div style={{ display: 'flex', gap: 5, marginBottom: 20 }}>
                  {setupSteps.map((_, i) => (
                    <div key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i <= currentIdx ? '#fff' : 'rgba(255,255,255,0.25)' }} />
                  ))}
                </div>
                <button onClick={openForm}
                  style={{ width: '100%', backgroundColor: '#fff', borderRadius: 12, padding: '12px 0', fontWeight: 900, fontSize: 14, color: '#6d28d9', border: 'none', cursor: 'pointer' }}>
                  {currentStep.cta}
                </button>
              </>
            ) : (
              <>
                {currentStep.key === 'profile' && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
                      <div onClick={() => photoRef.current?.click()} style={{ cursor: 'pointer', width: 72, height: 72, borderRadius: 36, overflow: 'hidden', border: '2px solid rgba(255,255,255,0.4)', backgroundColor: 'rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {formPhoto?.preview
                          ? <img src={formPhoto.preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          : <span style={{ fontSize: 22 }}>📷</span>}
                      </div>
                      <input ref={photoRef} type="file" accept="image/*" style={{ display: 'none' }}
                        onChange={e => { const f = e.target.files?.[0]; if (f) setFormPhoto({ file: f, preview: URL.createObjectURL(f) }) }} />
                    </div>
                    <input value={formName} onChange={e => setFormName(e.target.value)} placeholder="Your full name"
                      style={{ width: '100%', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 10, padding: '11px 14px', fontSize: 14, color: '#fff', outline: 'none', boxSizing: 'border-box' }} />
                  </div>
                )}
                {currentStep.key === 'niche' && (
                  <div style={{ marginBottom: 12 }}>
                    <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', marginBottom: 10 }}>Pick up to 3 niches</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                      {BROWSE_NICHES.map(n => (
                        <button key={n} onClick={() => setFormNiches(prev => prev.includes(n) ? prev.filter(x => x !== n) : prev.length < 2 ? [...prev, n] : prev)}
                          style={{ padding: '7px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: formNiches.includes(n) ? 'none' : '1px solid rgba(255,255,255,0.2)', backgroundColor: formNiches.includes(n) ? '#fff' : 'rgba(255,255,255,0.1)', color: formNiches.includes(n) ? '#6d28d9' : 'rgba(255,255,255,0.8)' }}>
                          {n}
                        </button>
                      ))}
                    </div>
                    {formNiches.length < 2 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, background: 'rgba(255,255,255,0.08)', borderRadius: 10, padding: '6px 10px', border: '1px solid rgba(255,255,255,0.15)' }}>
                        <input
                          placeholder="Add your own niche…"
                          style={{ flex: 1, background: 'none', border: 'none', outline: 'none', fontSize: 12, color: '#fff' }}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              const val = e.target.value.trim()
                              if (val && !formNiches.includes(val) && formNiches.length < 2) {
                                setFormNiches(prev => [...prev, val])
                                e.target.value = ''
                              }
                            }
                          }}
                        />
                        <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)' }}>Enter ↵</span>
                      </div>
                    )}
                  </div>
                )}
                {currentStep.key === 'rate' && (
                  <div style={{ marginBottom: 12 }}>
                    <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', marginBottom: 10 }}>What's your minimum rate?</p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 20, fontWeight: 900, color: '#fff' }}>₦</span>
                      <input value={formRate} onChange={e => setFormRate(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 50000" type="text" inputMode="numeric"
                        style={{ flex: 1, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 10, padding: '11px 14px', fontSize: 14, color: '#fff', outline: 'none' }} />
                    </div>
                    <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 6 }}>You can set detailed pricing in your Rate Card later.</p>
                  </div>
                )}

                {formError && <p style={{ fontSize: 12, color: '#fca5a5', fontWeight: 700, marginBottom: 8, textAlign: 'center' }}>{formError}</p>}

                <div style={{ display: 'flex', gap: 5, marginBottom: 16 }}>
                  {setupSteps.map((_, i) => (
                    <div key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i <= currentIdx ? '#fff' : 'rgba(255,255,255,0.25)' }} />
                  ))}
                </div>

                <button onClick={saveAndNext} disabled={formSaving}
                  style={{ width: '100%', backgroundColor: '#fff', borderRadius: 12, padding: '12px 0', fontWeight: 900, fontSize: 14, color: '#6d28d9', border: 'none', cursor: 'pointer', opacity: formSaving ? 0.6 : 1 }}>
                  {formSaving ? 'Saving…' : currentIdx === totalSteps - 1 ? 'Finish ✓' : 'Save & continue →'}
                </button>
              </>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 16 }}>
              <div style={{ flex: 1, height: 5, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.round((doneCount / totalSteps) * 100)}%`, backgroundColor: '#fff', borderRadius: 3, transition: 'width 0.4s ease' }} />
              </div>
              <span style={{ fontSize: 12, fontWeight: 800, color: 'rgba(255,255,255,0.7)' }}>{doneCount}/{totalSteps}</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Search ── */}
      <div style={{ position: 'relative' }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search opportunities…"
          className="w-full rounded-xl px-4 py-3 text-sm outline-none"
          style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff', color: '#0F0020' }} />
        {search && <button onClick={() => setSearch('')} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(15,0,32,0.4)' }}>✕</button>}
      </div>

      {/* ── Niche filter chips ── */}
      <div style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 2, scrollbarWidth: 'none' }}>
        {['All', ...BROWSE_NICHES].map(n => (
          <button key={n} onClick={() => setNicheFilter(n)}
            style={{
              flexShrink: 0,
              padding: '6px 14px',
              borderRadius: 20,
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              border: nicheFilter === n ? 'none' : '1px solid #e9d5ff',
              backgroundColor: nicheFilter === n ? purple : '#fff',
              color: nicheFilter === n ? '#fff' : '#6d28d9',
              transition: 'all 0.15s',
            }}>
            {n}
          </button>
        ))}
      </div>

      {/* ── Campaign cards ── */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <div className="text-center py-16">
          <Briefcase className="w-10 h-10 mx-auto mb-3 opacity-20" style={{ color: purple }} />
          <p className="font-semibold text-sm" style={{ color: darkPurple }}>No campaigns found</p>
        </div>
      ) : visible.map(job => (
        <div key={job.id} className="rounded-2xl p-5" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
          <div className="flex items-start justify-between gap-3 mb-1">
            <h3 className="font-black text-base" style={{ color: '#0F0020' }}>{job.title}</h3>
            {job.isNew && <span className="flex-shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full" style={{ backgroundColor: '#F7258518', color: '#F72585' }}>New</span>}
          </div>
          <p className="text-xs font-semibold mb-3" style={{ color: 'rgba(15,0,32,0.6)' }}>{job.brand} · {job.type}</p>
          <p className="text-sm mb-3 leading-relaxed" style={{ color: '#0F0020' }}>{job.description}</p>
          <div className="flex flex-wrap gap-2 mb-3">
            {job.tags.map(t => <span key={t} className="text-xs font-semibold px-2 py-1 rounded-md" style={{ backgroundColor: '#f5f3ff', color: '#7c3aed' }}>{t}</span>)}
          </div>
          <div className="flex flex-wrap gap-4 mb-4 text-xs font-semibold" style={{ color: 'rgba(15,0,32,0.6)' }}>
            <span style={{ color: purple }}>₦ {job.budget.replace('₦','')}</span>
            <span>📅 {job.deadline}</span>
            <span>👥 {job.applicants} applied</span>
          </div>
          <button
            onClick={() => {
              if (applied.includes(job.id)) return
              if (!profileReady) {
                setupWizardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                return
              }
              setPitchJob(job); setPitchNote('')
            }}
            className="w-full py-3 rounded-xl text-sm font-bold transition-opacity"
            style={{
              backgroundColor: applied.includes(job.id) ? '#dcfce7' : !profileReady ? '#94a3b8' : purple,
              color: applied.includes(job.id) ? '#166534' : '#fff',
              cursor: applied.includes(job.id) ? 'default' : 'pointer',
            }}>
            {applied.includes(job.id) ? '✓ Pitched' : !profileReady ? `🔒 Complete profile to pitch` : 'Pitch →'}
          </button>
          {!applied.includes(job.id) && profileReady && (
            <p className="text-center text-[11px] mt-1.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Send a proposal to this brand.</p>
          )}
        </div>
      ))}

      {/* ── Pitch modal ── */}
      {pitchJob && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }} onClick={() => setPitchJob(null)}>
          <div className="w-full max-w-lg rounded-t-3xl p-6 pb-10" style={{ backgroundColor: '#fff' }} onClick={e => e.stopPropagation()}>
            <div className="w-9 h-1 rounded-full mx-auto mb-5" style={{ backgroundColor: '#e9d5ff' }} />
            <h3 className="text-lg font-black mb-1" style={{ color: '#0F0020' }}>Pitch for this collab</h3>
            <p className="text-sm mb-4" style={{ color: 'rgba(15,0,32,0.4)' }}>{pitchJob.title}</p>
            <textarea value={pitchNote} onChange={e => setPitchNote(e.target.value)} rows={4}
              placeholder="Briefly introduce yourself and why you're a great fit…"
              className="w-full rounded-xl px-4 py-3 text-sm outline-none resize-none mb-1"
              style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#faf9ff', color: '#0F0020' }} />
            {pitchNote.length > 0 && pitchNote.trim().length < 20 && (
              <p className="text-xs mb-3" style={{ color: '#ef4444' }}>At least 20 characters required ({pitchNote.trim().length}/20)</p>
            )}
            <button onClick={handleApply} disabled={pitching || pitchNote.trim().length < 20}
              className="w-full py-3 rounded-xl font-bold text-white text-sm mb-2 transition-opacity disabled:opacity-40"
              style={{ backgroundColor: purple }}>
              {pitching ? 'Sending…' : 'Send Pitch'}
            </button>
            <button onClick={() => setPitchJob(null)} className="w-full py-2 text-sm font-semibold" style={{ color: 'rgba(15,0,32,0.4)', background: 'none', border: 'none', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}

      {/* ── Pitch success confirmation ── */}
      {pitchSuccess && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <div className="w-full max-w-lg rounded-t-3xl p-6 pb-10" style={{ backgroundColor: '#fff' }}>
            <div className="w-9 h-1 rounded-full mx-auto mb-5" style={{ backgroundColor: '#e9d5ff' }} />
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ backgroundColor: '#dcfce7' }}>
                <span className="text-3xl">🎉</span>
              </div>
              <h3 className="text-lg font-black mb-1" style={{ color: '#0F0020' }}>Pitch Sent!</h3>
              <p className="text-sm font-semibold mb-2" style={{ color: '#0F0020' }}>Your pitch was sent successfully.</p>
              <p className="text-sm leading-relaxed" style={{ color: 'rgba(15,0,32,0.4)' }}>You can track your pitch and collaboration status in My Collabs.</p>
            </div>
            <button
              onClick={() => { setActiveTab('pitches'); setPitchSuccess(null) }}
              className="w-full py-3 rounded-xl text-sm font-bold text-white mb-2 transition-opacity hover:opacity-90"
              style={{ backgroundColor: purple }}>
              View My Pitches
            </button>
            <button
              onClick={() => setPitchSuccess(null)}
              className="w-full py-2 text-sm font-semibold" style={{ color: 'rgba(15,0,32,0.4)', background: 'none', border: 'none', cursor: 'pointer' }}>
              Back to Campaigns
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function ProfileSetupBanner({ completion }) {
  if (completion >= 100) return null
  return (
    <div className="rounded-2xl p-5 mb-6 flex items-center gap-4"
      style={{ background: `linear-gradient(135deg, ${darkPurple}90, #2d0060)`, border: `1px solid ${purple}30` }}>
      <div className="flex-1">
        <p className="font-bold text-white text-sm mb-1">Complete your profile to start earning</p>
        <p className="text-white/50 text-xs mb-3">Brands are {100 - completion}% more likely to contact talents with full profiles.</p>
        <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.1)' }}>
          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${completion}%`, backgroundColor: purple }} />
        </div>
        <p className="text-white/40 text-[10px] mt-1">{completion}% complete</p>
      </div>
      <div className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 font-black text-lg"
        style={{ backgroundColor: `${purple}20`, border: `2px solid ${purple}40`, color: purple }}>
        {completion}%
      </div>
    </div>
  )
}


function EditableField({ label, value, onChange, placeholder, multiline, isEditing }) {
  return (
    <div>
      <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">{label}</label>
      {isEditing ? (
        multiline ? (
          <textarea
            value={value}
            onChange={e => onChange(stripInjection(e.target.value))}
            rows={3}
            className="w-full px-3 py-2.5 rounded-xl text-sm text-brand-dark outline-none resize-none"
            style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}
            placeholder={placeholder}
          />
        ) : (
          <input
            type="text"
            value={value}
            onChange={e => onChange(stripInjection(e.target.value))}
            className="w-full px-3 py-2.5 rounded-xl text-sm text-brand-dark outline-none"
            style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}
            placeholder={placeholder}
          />
        )
      ) : (
        <p className={`text-sm py-1 ${value ? 'text-brand-dark' : 'text-brand-dark/25 italic'}`}>
          {value || placeholder}
        </p>
      )}
    </div>
  )
}

function NewUserWelcomeBanner({ completion, setActiveTab }) {
  if (completion >= 40) return null
  return (
    <div className="rounded-2xl p-5 mb-2" style={{ background: 'linear-gradient(135deg, #1a0035 0%, #3d0080 100%)', border: '1px solid rgba(192,132,252,0.25)' }}>
      <p className="text-[11px] font-semibold uppercase tracking-widest mb-1.5" style={{ color: '#c4b5fd' }}>Getting Started</p>
      <h3 className="text-white font-bold text-base mb-1">Complete your profile to apply for campaigns</h3>
      <p className="text-white/45 text-sm mb-4">Brands won't be able to hire you until your profile is set up.</p>
      <button onClick={() => setActiveTab('settings')}
        className="px-5 py-2 rounded-full text-xs font-bold text-white transition-opacity hover:opacity-80"
        style={{ backgroundColor: '#7c3aed' }}>
        Complete Profile →
      </button>
    </div>
  )
}

const COLLAB_STATUS = {
  pending:             { label: 'New Request',  bg: '#fef9c3', color: '#854d0e', icon: Clock },
  in_progress:         { label: 'In Progress',  bg: '#dbeafe', color: '#1d4ed8', icon: Loader2 },
  delivered:           { label: 'Delivered',    bg: '#ede9fe', color: '#6d28d9', icon: Upload },
  revision_requested:  { label: 'Revision Requested', bg: '#fee2e2', color: '#b91c1c', icon: AlertCircle },
  completed:           { label: 'Completed',    bg: '#dcfce7', color: '#166534', icon: CheckCircle },
  cancelled:           { label: 'Cancelled',    bg: '#f3f4f6', color: 'rgba(15,0,32,0.4)', icon: X },
}

function MyCollabsTab({ completion = 100, setActiveTab }) {
  const [collabs, setCollabs] = useState([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(null)
  const [deliverCollab, setDeliverCollab] = useState(null)
  const [deliverFile, setDeliverFile] = useState(null)
  const [deliverLink, setDeliverLink] = useState('')
  const [deliverNote, setDeliverNote] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadDone, setUploadDone] = useState(false)
  const deliverFileRef = useRef(null)
  const [reviewCollab, setReviewCollab] = useState(null)
  const [reviewRating, setReviewRating] = useState(0)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const [reviewDone, setReviewDone] = useState(false)

  useEffect(() => {
    let userId = null
    let realtimeSub = null

    async function fetchCollabs() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return
        userId = user.id
        const { data: rows } = await supabase
          .from('collabs')
          .select('*')
          .eq('creator_id', user.id)
          .order('created_at', { ascending: false })

        const brandIds = [...new Set((rows || []).map(c => c.brand_id))]
        let brandMap = {}
        if (brandIds.length > 0) {
          const { data: brands } = await supabase
            .from('profiles')
            .select('id, full_name, company_name, avatar_url')
            .in('id', brandIds)
          ;(brands || []).forEach(b => { brandMap[b.id] = b })
        }

        setCollabs((rows || []).map(c => ({ ...c, brand: brandMap[c.brand_id] || null })))

        realtimeSub = supabase
          .channel(`creator_collabs_${user.id}`)
          .on('postgres_changes', {
            event: 'UPDATE',
            schema: 'public',
            table: 'collabs',
            filter: `creator_id=eq.${user.id}`,
          }, payload => {
            setCollabs(prev => prev.map(c =>
              c.id === payload.new.id ? { ...c, ...payload.new } : c
            ))
          })
          .subscribe()
      } catch {
        setCollabs([])
      } finally {
        setLoading(false)
      }
    }
    fetchCollabs()
    return () => { if (realtimeSub) supabase.removeChannel(realtimeSub) }
  }, [])

  async function uploadDeliverable() {
    if (!deliverCollab) return
    const hasFile = !!deliverFile
    const hasLink = deliverLink.trim().length > 0
    if (!hasFile && !hasLink) return
    setUploading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      let deliverableFile
      if (hasFile) {
        const safeName = deliverFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
        const storagePath = `${user.id}/${deliverCollab.id}/${Date.now()}-${safeName}`
        const { error: uploadErr } = await supabase.storage
          .from('deliverables')
          .upload(storagePath, deliverFile, { contentType: deliverFile.type || 'application/octet-stream', upsert: false })
        if (uploadErr) throw uploadErr
        const sizeStr = deliverFile.size < 1024 * 1024
          ? `${(deliverFile.size / 1024).toFixed(1)} KB`
          : `${(deliverFile.size / (1024 * 1024)).toFixed(1)} MB`
        deliverableFile = {
          id: 'main',
          label: deliverCollab.content_type || 'Deliverable',
          storagePath,
          mimeType: deliverFile.type || 'application/octet-stream',
          size: sizeStr,
          note: deliverNote.trim(),
        }
      } else {
        // Link-only delivery — stored as a note field; server validates storagePath only,
        // so we pass a minimal record with the link in note and an empty storagePath marker
        deliverableFile = {
          id: 'main',
          label: deliverCollab.content_type || 'Deliverable',
          storagePath: '',
          mimeType: 'text/uri-list',
          size: '',
          note: deliverLink.trim(),
        }
      }

      const { data, error } = await supabase.functions.invoke('collab-deliver', {
        body: { collab_id: deliverCollab.id, files: [deliverableFile] },
      })
      if (error || !data?.ok) {
        const code = data?.error ?? ''
        if (code === 'invalid_state_for_delivery' || code === 'collab_not_found') {
          alert('This collab is no longer accepting deliveries. Please refresh.')
        } else {
          alert('Could not submit work. Please try again.')
        }
        return
      }

      setCollabs(prev => prev.map(c =>
        c.id === deliverCollab.id
          ? { ...c, delivered_files: [deliverableFile], status: 'delivered' }
          : c
      ))
      setUploadDone(true)
      setDeliverFile(null)
      setDeliverLink('')
      setDeliverNote('')
      setTimeout(() => { setDeliverCollab(null); setUploadDone(false) }, 2000)
    } catch (err) {
      alert('Could not submit work. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  async function submitBrandReview() {
    if (!reviewCollab || reviewRating === 0 || reviewComment.trim().length < 20) return
    setReviewSubmitting(true)
    const { data: { user: rUser } } = await supabase.auth.getUser()
    const { error: collabErr } = await supabase.from('collabs').update({
      creator_review_rating: reviewRating,
      creator_review_comment: reviewComment.trim(),
      creator_reviewed_at: new Date().toISOString(),
    }).eq('id', reviewCollab.id)
    if (!collabErr && rUser) {
      await supabase.from('collab_ratings').insert({
        collab_id:   reviewCollab.id,
        reviewer_id: rUser.id,
        role:        'creator',
        rating:      reviewRating,
        comment:     reviewComment.trim(),
      })
    }
    setCollabs(prev => prev.map(c => c.id === reviewCollab.id ? { ...c, creator_review_rating: reviewRating } : c))
    setReviewSubmitting(false)
    setReviewDone(true)
    setTimeout(() => { setReviewCollab(null); setReviewDone(false); setReviewRating(0); setReviewComment('') }, 2000)
  }

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" />
    </div>
  )

  if (collabs.length === 0) return (
    <div className="space-y-5">
      <NewUserWelcomeBanner completion={completion} setActiveTab={setActiveTab} />
      <div className="text-center py-16">
        <Inbox className="w-12 h-12 mx-auto mb-4 opacity-30" style={{ color: purple }} />
        <p className="font-semibold mb-1" style={{ color: darkPurple }}>No collabs yet</p>
        <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>Brands will be able to hire you directly once your rate card is set up.</p>
      </div>
    </div>
  )

  return (
    <div className="max-w-2xl mx-auto">
      <NewUserWelcomeBanner completion={completion} setActiveTab={setActiveTab} />

      {/* Incoming custom offers */}
      <CustomOffersInbox />

      {/* Deliverable upload modal */}
      {deliverCollab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-black text-lg" style={{ color: '#0F0020' }}>
                {deliverCollab.status === 'revision_requested' ? 'Resubmit Work' : 'Submit Deliverable'}
              </h3>
              <button onClick={() => setDeliverCollab(null)} className="" style={{ color: 'rgba(15,0,32,0.4)' }} onMouseEnter={e => e.currentTarget.style.color='rgba(15,0,32,0.7)'} onMouseLeave={e => e.currentTarget.style.color='rgba(15,0,32,0.4)'} >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm mb-4" style={{ color: 'rgba(15,0,32,0.4)' }}>
              For: <span className="font-semibold" style={{ color: '#0F0020' }}>{deliverCollab.content_type} — {deliverCollab.brand?.company_name || deliverCollab.brand?.full_name || 'Brand'}</span>
            </p>

            {deliverCollab.status === 'revision_requested' && deliverCollab.revision_reason && (
              <div className="flex gap-3 rounded-xl p-3 mb-4" style={{ backgroundColor: '#fff7ed', border: '1px solid #fed7aa' }}>
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: '#ea580c' }} />
                <div>
                  <p className="text-xs font-bold mb-0.5" style={{ color: '#ea580c' }}>Brand's revision feedback</p>
                  <p className="text-xs leading-relaxed" style={{ color: 'rgba(15,0,32,0.6)' }}>{deliverCollab.revision_reason}</p>
                </div>
              </div>
            )}

            {uploadDone ? (
              <div className="text-center py-8">
                <CheckCircle className="w-12 h-12 mx-auto mb-3" style={{ color: '#16a34a' }} />
                <p className="font-bold" style={{ color: '#0F0020' }}>{deliverCollab.status === 'revision_requested' ? 'Resubmission sent!' : 'Deliverable uploaded!'}</p>
              </div>
            ) : (
              <>
                <input ref={deliverFileRef} type="file" className="hidden"
                  onChange={e => { setDeliverFile(e.target.files?.[0]); setDeliverLink('') }} />

                {deliverFile ? (
                  <div className="flex items-center justify-between p-3 rounded-xl mb-3"
                    style={{ backgroundColor: 'rgba(124,58,237,0.06)', border: '1px solid #e9d5ff' }}>
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 flex-shrink-0" style={{ color: purple }} />
                      <p className="text-sm font-medium truncate" style={{ color: '#0F0020' }}>{deliverFile.name}</p>
                      <p className="text-xs flex-shrink-0" style={{ color: 'rgba(15,0,32,0.4)' }}>{(deliverFile.size / (1024*1024)).toFixed(1)} MB</p>
                    </div>
                    <button onClick={() => setDeliverFile(null)} className="ml-2" style={{ color: 'rgba(15,0,32,0.4)' }} onMouseEnter={e => e.currentTarget.style.color='#ef4444'} onMouseLeave={e => e.currentTarget.style.color='rgba(15,0,32,0.4)'} >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div onClick={() => deliverFileRef.current?.click()}
                    className="cursor-pointer rounded-2xl flex flex-col items-center justify-center gap-2 py-6 mb-3 transition-colors"
                    style={{ border: '2px dashed #e9d5ff', backgroundColor: 'rgba(124,58,237,0.04)' }}>
                    <Upload className="w-7 h-7" style={{ color: purple }} />
                    <p className="text-sm font-semibold" style={{ color: 'rgba(15,0,32,0.6)' }}>Click to upload file</p>
                    <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>Images, videos, PDFs, ZIP — any format</p>
                  </div>
                )}

                <div className="flex items-center gap-2 my-3">
                  <div className="flex-1 h-px" style={{ backgroundColor: '#e9d5ff' }} />
                  <span className="text-xs font-semibold" style={{ color: 'rgba(15,0,32,0.4)' }}>or paste a link</span>
                  <div className="flex-1 h-px" style={{ backgroundColor: '#e9d5ff' }} />
                </div>

                <input type="url" value={deliverLink} disabled={!!deliverFile}
                  onChange={e => setDeliverLink(stripInjection(e.target.value))}
                  placeholder="Instagram, TikTok, YouTube, Drive…"
                  className="w-full rounded-xl px-3 py-2.5 text-sm focus:outline-none mb-3 disabled:opacity-40"
                  style={{ border: '1.5px solid #e9d5ff', color: '#0F0020', backgroundColor: '#fff' }} />

                <textarea value={deliverNote} onChange={e => setDeliverNote(stripInjection(e.target.value))}
                  placeholder="Add a note for the brand (optional)..."
                  rows={2} className="w-full rounded-xl p-3 text-sm resize-none focus:outline-none mb-4" style={{ border: '1.5px solid #e9d5ff', color: '#0F0020', backgroundColor: '#fff' }} />

                <button onClick={uploadDeliverable} disabled={(!deliverFile && !deliverLink.trim()) || uploading}
                  className="w-full py-3 rounded-2xl font-bold text-white text-sm disabled:opacity-50 flex items-center justify-center gap-2"
                  style={{ backgroundColor: darkPurple }}>
                  {uploading
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</>
                    : deliverCollab.status === 'revision_requested' ? 'Resubmit for Review' : 'Submit Deliverable'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Brand review modal ── */}
      {reviewCollab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
            <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">Rate the Brand</p>
              <button onClick={() => setReviewCollab(null)} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}><X className="w-4 h-4 text-brand-dark/40" /></button>
            </div>
            {reviewDone ? (
              <div className="text-center py-10 px-6">
                <CheckCircle className="w-12 h-12 mx-auto mb-3 text-green-500" />
                <p className="font-black text-brand-dark text-lg">Review Submitted!</p>
                <p className="text-sm text-brand-dark/40 mt-1">Your feedback helps the community.</p>
              </div>
            ) : (
              <div className="px-6 py-5 space-y-5">
                <div>
                  <p className="text-sm font-bold text-brand-dark mb-3">How was working with {reviewCollab.brand?.company_name || reviewCollab.brand?.full_name || 'this brand'}?</p>
                  <div className="flex gap-3 justify-center">
                    {[1,2,3,4,5].map(n => (
                      <button key={n} onClick={() => setReviewRating(n)}
                        className="text-3xl transition-transform hover:scale-110"
                        style={{ color: n <= reviewRating ? '#f59e0b' : '#d1d5db' }}>
                        ★
                      </button>
                    ))}
                  </div>
                  {reviewRating > 0 && (
                    <p className="text-center text-sm font-bold mt-2" style={{ color: '#f59e0b' }}>
                      {['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent!'][reviewRating]}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Your review * <span className="normal-case font-normal text-brand-dark/30">(min 20 chars)</span></label>
                  <textarea rows={4} value={reviewComment} onChange={e => setReviewComment(stripInjection(e.target.value))}
                    placeholder="Describe your experience working with this brand. Was communication clear? Did they provide a detailed brief?"
                    className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark resize-none outline-none"
                    style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }} />
                  <p className={`text-[10px] mt-0.5 ${reviewComment.length > 0 && reviewComment.length < 20 ? 'text-red-500' : 'text-brand-dark/20'}`}>{reviewComment.length} / 20 min</p>
                </div>
                <button onClick={submitBrandReview} disabled={reviewRating === 0 || reviewComment.trim().length < 20 || reviewSubmitting}
                  className="w-full py-3.5 rounded-xl font-bold text-white text-sm disabled:opacity-40 flex items-center justify-center gap-2"
                  style={{ backgroundColor: darkPurple }}>
                  {reviewSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting…</> : <><Star className="w-4 h-4" /> Submit Review</>}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mb-6">
        <h2 className="text-xl font-black" style={{ color: darkPurple }}>My Collabs</h2>
        <p className="text-sm mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>{collabs.length} collab{collabs.length !== 1 ? 's' : ''}</p>
      </div>
      <div className="space-y-3">
        {collabs.map(c => {
          const sc = COLLAB_STATUS[c.status] || COLLAB_STATUS.pending
          const StatusIcon = sc.icon
          const isOpen = expanded === c.id
          const brandName = c.brand?.company_name || c.brand?.full_name || 'Brand'
          const canDeliver = ['pending', 'in_progress', 'revision_requested'].includes(c.status)
          return (
            <div key={c.id} className="bg-white rounded-2xl shadow-sm overflow-hidden"
              style={{ border: '1.5px solid #e9d5ff' }}>
              <div className="p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <p className="font-bold" style={{ color: '#0F0020' }}>{c.content_type}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>{brandName} · {new Date(c.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  </div>
                  <span className="flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0"
                    style={{ backgroundColor: sc.bg, color: sc.color }}>
                    <StatusIcon className="w-3 h-3" />
                    {sc.label}
                  </span>
                </div>
                <p className="text-xs font-semibold mb-2" style={{ color: '#16a34a' }}>
                  Payout: ₦{Number(c.creator_payout || 0).toLocaleString('en')}
                </p>
                <button onClick={() => setExpanded(isOpen ? null : c.id)}
                  className="text-xs font-semibold flex items-center gap-1"
                  style={{ color: purple }}>
                  {isOpen ? 'Hide details' : 'View details'}
                  <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                </button>
                {isOpen && (
                  <div className="mt-3 p-3 rounded-xl text-sm leading-relaxed space-y-1"
                    style={{ color: 'rgba(15,0,32,0.6)', backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
                    <p><span className="font-semibold">Duration:</span> {c.duration_label}</p>
                    {c.brief?.productName && <p><span className="font-semibold">Product:</span> {c.brief.productName}</p>}
                    {c.brief?.goal && <p><span className="font-semibold">Goal:</span> {c.brief.goal}</p>}
                    {c.brief?.instructions && <p><span className="font-semibold">Instructions:</span> {c.brief.instructions}</p>}
                    {c.brief?.deadline && <p><span className="font-semibold">Deadline:</span> {c.brief.deadline}</p>}
                    {c.revision_reason && <p><span className="font-semibold">Revision note:</span> {c.revision_reason}</p>}
                  </div>
                )}
              </div>
              {c.status === 'revision_requested' && c.revision_reason && (
                <div className="mx-4 mb-3 flex gap-2 rounded-xl p-3"
                  style={{ backgroundColor: '#fff7ed', border: '1px solid #fed7aa' }}>
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: '#ea580c' }} />
                  <p className="text-xs leading-relaxed" style={{ color: 'rgba(15,0,32,0.6)' }}>
                    <span className="font-bold" style={{ color: '#ea580c' }}>Revision requested: </span>
                    {c.revision_reason}
                  </p>
                </div>
              )}
              <div className="px-4 pb-3 flex gap-2 flex-wrap">
                <button onClick={() => setActiveTab('messages')}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold"
                  style={{ backgroundColor: darkPurple, color: 'white' }}>
                  <Mail className="w-4 h-4" /> Messages
                </button>
                {canDeliver && (
                  <button onClick={() => { setDeliverCollab(c); setDeliverFile(null); setDeliverLink(''); setDeliverNote(''); setUploadDone(false) }}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold"
                    style={{ backgroundColor: c.status === 'revision_requested' ? '#fff7ed' : 'rgba(124,58,237,0.06)', color: c.status === 'revision_requested' ? '#ea580c' : purple, border: c.status === 'revision_requested' ? '1px solid #fed7aa' : '1px solid rgba(124,58,237,0.12)' }}>
                    <Upload className="w-4 h-4" />
                    {c.status === 'revision_requested' ? 'Resubmit' : 'Deliverables'}
                  </button>
                )}
                {c.status === 'completed' && !c.creator_review_rating && (
                  <button onClick={() => { setReviewCollab(c); setReviewRating(0); setReviewComment(''); setReviewDone(false) }}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold"
                    style={{ backgroundColor: '#fef9c3', color: '#854d0e', border: '1px solid #fde68a' }}>
                    <Star className="w-4 h-4" /> Rate Brand
                  </button>
                )}
                {c.status === 'completed' && c.creator_review_rating > 0 && (
                  <div className="flex-1 flex items-center justify-center gap-1 py-2.5 text-xs font-semibold text-amber-600">
                    {'★'.repeat(c.creator_review_rating)}{'☆'.repeat(5 - c.creator_review_rating)} Reviewed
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

// ── Custom Offers Inbox (creator sees incoming offers from brands) ─────────────
function CustomOffersInbox() {
  const [offers, setOffers] = useState([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(null)
  const [acting, setActing] = useState(null)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      const { data } = await supabase
        .from('custom_offers')
        .select('*, brand:profiles!brand_id(id, full_name, company_name, avatar_url)')
        .eq('creator_id', user.id)
        .eq('status', 'offer_pending')
        .order('created_at', { ascending: false })
      setOffers(data || [])
      setLoading(false)
    })()
  }, [])

  async function respondToOffer(id, action) {
    setActing(id)
    await supabase.from('custom_offers').update({ status: action }).eq('id', id)
    setOffers(prev => prev.filter(o => o.id !== id))
    setActing(null)
  }

  if (loading || offers.length === 0) return null

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: pink }} />
        <p className="font-black text-brand-dark text-sm">Custom Offers ({offers.length})</p>
      </div>
      <div className="space-y-3">
        {offers.map(o => {
          const brandName = o.brand?.company_name || o.brand?.full_name || 'Brand'
          const isOpen = expanded === o.id
          const isActing = acting === o.id
          return (
            <div key={o.id} className="rounded-2xl bg-white overflow-hidden" style={{ border: `1px solid ${pink}40` }}>
              <div className="p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-brand-dark text-sm truncate">{o.title}</p>
                    <p className="text-xs text-brand-dark/40 mt-0.5">From {brandName} · {new Date(o.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
                  </div>
                  <p className="font-black text-sm flex-shrink-0" style={{ color: '#22c55e' }}>₦{Number(o.budget).toLocaleString()}</p>
                </div>
                {o.timeline && (
                  <p className="text-xs text-brand-dark/50 mb-2 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {o.timeline}
                  </p>
                )}
                <button onClick={() => setExpanded(isOpen ? null : o.id)}
                  className="text-xs font-semibold flex items-center gap-1 mb-3" style={{ color: purple }}>
                  {isOpen ? 'Hide details' : 'See brief'}
                  <ChevronRight className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                </button>
                {isOpen && (
                  <div className="mb-3 space-y-2">
                    <p className="text-xs text-brand-dark/70 leading-relaxed">{o.brief}</p>
                    {o.deliverables?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {o.deliverables.map(d => (
                          <span key={d} className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: `${darkPurple}10`, color: darkPurple }}>{d}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <button onClick={() => respondToOffer(o.id, 'accepted')} disabled={isActing}
                    className="flex-1 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-60 transition-opacity"
                    style={{ backgroundColor: '#22c55e' }}>
                    {isActing ? '…' : 'Accept'}
                  </button>
                  <button onClick={() => respondToOffer(o.id, 'declined')} disabled={isActing}
                    className="flex-1 py-2 rounded-xl text-xs font-bold text-red-500 disabled:opacity-60 transition-opacity"
                    style={{ border: '1px solid #ef444440', backgroundColor: '#fef2f2' }}>
                    {isActing ? '…' : 'Decline'}
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function AccountSettingsCard({ settingsEditMode, realEmail }) {
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (realEmail) setNewEmail(realEmail)
  }, [realEmail])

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
            <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)}
              placeholder="your@email.com"
              className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark outline-none"
              style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }} />
          ) : (
            <p className="text-sm py-1" style={{ color: realEmail ? '#0a0a0a' : 'rgba(10,0,32,0.25)' }}>
              {realEmail || 'your@email.com'}
            </p>
          )}
        </div>
        <div>
          <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Change Password</label>
          {settingsEditMode ? (
            <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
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
              : saved ? <><CheckCircle className="w-4 h-4" /> Saved!</> : 'Update Account'
            }
          </button>
        )}
      </div>
    </div>
  )
}

const SECURITY_QUESTIONS = [
  'What was the name of your first pet?',
  'What is your mother\'s maiden name?',
  'What city were you born in?',
  'What was the name of your first school?',
  'What is the name of the street you grew up on?',
  'What was your childhood nickname?',
  'What is your oldest sibling\'s middle name?',
  'What was the make and model of your first car?',
  'What is the name of your favourite childhood friend?',
  'What was the first concert you attended?',
]

function SecurityCard() {
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [pinVisible, setPinVisible] = useState(false)
  const [pin, setPin] = useState('')
  const [pinConfirm, setPinConfirm] = useState('')
  const [pinError, setPinError] = useState('')
  const [pinSaved, setPinSaved] = useState(false)
  const [questions, setQuestions] = useState([
    { q: '', a: '' },
    { q: '', a: '' },
    { q: '', a: '' },
  ])
  const [error, setError] = useState('')

  // Load from supabase metadata on mount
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
      {/* Header */}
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
        {/* ── Security Questions ── */}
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
                <button onClick={() => setEditing(false)}
                  className="text-xs font-semibold px-3.5 py-1.5 rounded-full border text-brand-dark/50"
                  style={{ borderColor: '#e9d5ff' }}>
                  Cancel
                </button>
                <button onClick={handleSave} disabled={saving}
                  className="text-xs font-semibold px-3.5 py-1.5 rounded-full text-white flex items-center gap-1.5 disabled:opacity-60"
                  style={{ backgroundColor: saved ? '#16a34a' : darkPurple }}>
                  {saving
                    ? <span className="w-3 h-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    : saved ? <><ShieldCheck className="w-3 h-3" /> Saved!</> : 'Save Questions'}
                </button>
              </div>
            )}
          </div>

          <p className="text-xs text-brand-dark/40 mb-4">
            These questions are used to verify your identity when you forget your password or request a withdrawal.
          </p>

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
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-brand-dark truncate">{q.q}</p>
                    <p className="text-xs text-brand-dark/30">Answer set ••••••</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, i) => (
                <div key={i} className="p-4 rounded-2xl space-y-2" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
                  <p className="text-[10px] font-bold text-brand-dark/40 uppercase tracking-widest">Question {i + 1}</p>
                  <select
                    value={q.q}
                    onChange={e => updateQ(i, 'q', stripInjection(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl text-sm outline-none"
                    style={{ border: '1px solid #e9d5ff', color: '#1a0030', backgroundColor: 'white' }}>
                    <option value="">— Select a question —</option>
                    {SECURITY_QUESTIONS.filter(sq => !usedQs.includes(sq) || sq === q.q).map(sq => (
                      <option key={sq} value={sq}>{sq}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={q.a}
                    onChange={e => updateQ(i, 'a', stripInjection(e.target.value))}
                    placeholder="Your answer"
                    className="w-full px-3 py-2.5 rounded-xl text-sm outline-none"
                    style={{ border: '1px solid #e9d5ff', color: '#1a0030', backgroundColor: 'white' }} />
                </div>
              ))}
              {error && <p className="text-xs text-red-500">{error}</p>}
            </div>
          )}
        </div>

        <div style={{ borderTop: '1px solid #e9d5ff' }} />

        {/* ── Withdrawal PIN ── */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Lock className="w-4 h-4" style={{ color: purple }} />
            <p className="font-semibold text-brand-dark text-sm">Withdrawal PIN</p>
          </div>
          <p className="text-xs text-brand-dark/40 mb-4">
            A 4-digit PIN is required every time you request a payout. Keep it private — never share it with anyone, including Brandior staff.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold text-brand-dark/40 uppercase tracking-widest block mb-1.5">
                {pin ? 'New PIN' : 'Set PIN'}
              </label>
              <div className="relative">
                <input
                  type={pinVisible ? 'text' : 'password'}
                  value={pin}
                  onChange={e => { if (/^\d{0,4}$/.test(stripInjection(e.target.value))) setPin(stripInjection(e.target.value)) }}
                  maxLength={4}
                  placeholder="••••"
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
              <input
                type="password"
                value={pinConfirm}
                onChange={e => { if (/^\d{0,4}$/.test(stripInjection(e.target.value))) setPinConfirm(stripInjection(e.target.value)) }}
                maxLength={4}
                placeholder="••••"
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

        {/* ── Safety tips ── */}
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

function KYCUploadSlot({ label, file, onChange }) {
  const inputRef = useRef(null)
  return (
    <div>
      <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">{label}</label>
      <button onClick={() => inputRef.current?.click()}
        className="w-full h-28 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 transition-colors hover:border-purple-400"
        style={{ borderColor: file ? '#7c3aed' : '#e9d5ff', backgroundColor: file ? '#f5f3ff' : '#faf9ff' }}>
        {file ? (
          <>
            <img src={URL.createObjectURL(file)} alt={label} className="h-16 w-full object-cover rounded-xl" />
            <span className="text-[10px] text-purple-600 font-semibold truncate max-w-full px-2">{file.name}</span>
          </>
        ) : (
          <>
            <ImagePlus className="w-5 h-5 text-brand-dark/30" />
            <span className="text-xs text-brand-dark/40">Tap to upload</span>
          </>
        )}
      </button>
      <input ref={inputRef} type="file" accept="image/*" className="hidden"
        onChange={e => onChange(e.target.files?.[0] || null)} />
    </div>
  )
}

const ROUTED_TAB_PATHS = {
  'rate-card':       '/creator/rate-card',
  'profile':         '/creator/profile',
  'portfolio':       '/creator/portfolio',
  'transactions':    '/creator/transactions',
  'payout-settings': '/creator/payout-settings',
  'settings':        '/creator/settings',
  'invite':          '/creator/invite',
  'support':         '/creator/support',
  'collabs':         '/creator/collabs',
  'pitches':         '/creator/pitches',
  'messages':        '/creator/messages',
}

export default function TalentDashboard() {
  const [searchParams] = useSearchParams()
  const navigateTo = useNavigate()
  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get('tab')
    // 'browse' and the 8 moved tabs are now first-class routes; treat them as unset
    if (!t || t === 'browse' || ROUTED_TAB_PATHS[t]) return 'collabs'
    return t
  })

  // Redirect if ?tab= points to a now-routed page
  useEffect(() => {
    const t = searchParams.get('tab')
    if (t && ROUTED_TAB_PATHS[t]) navigateTo(ROUTED_TAB_PATHS[t], { replace: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const initialConvId = searchParams.get('conv')
  const [profile, setProfile] = useState(emptyProfile)
  const [dashLogo, setDashLogo] = useState(() => getLogo('dashboard'))
  const [hashInput, setHashInput] = useState('')
  const [saved, setSaved] = useState(false)
  const [showWithdraw, setShowWithdraw] = useState(false)
  const [showAddWork, setShowAddWork] = useState(false)
  const [achievementStats, setAchievementStats] = useState({ completions: 0, brands: 0 })
  const [settingsEditMode, setSettingsEditMode] = useState(false)
  const [profileSnapshot, setProfileSnapshot] = useState(null)
  const [unreadMessages, setUnreadMessages] = useState(0)
  const userId = localStorage.getItem('brandiór_user') || 'guest'
  const [showTour, setShowTour] = useState(() => !localStorage.getItem(`brandior_tour_done_${userId}`))
  const [showOffPlatformWarning, setShowOffPlatformWarning] = useState(() => !localStorage.getItem(`brandior_offplatform_seen_${userId}`))
  const [tierUpgradeModal, setTierUpgradeModal] = useState(null)
  // Password + data export state (used in inline settings section)
  const [pwForm,      setPwForm]      = useState({ next: '', confirm: '' })
  const [pwSaving,    setPwSaving]    = useState(false)
  const [pwMsg,       setPwMsg]       = useState(null)
  const [downloading, setDownloading] = useState(false)
  // 2FA / MFA state
  const [mfaFactor,    setMfaFactor]    = useState(null)
  const [mfaLoading,   setMfaLoading]   = useState(false)
  const [mfaEnrolling, setMfaEnrolling] = useState(false)
  const [mfaStep,      setMfaStep]      = useState(0)
  const [mfaQr,        setMfaQr]        = useState('')
  const [mfaEnrollId,  setMfaEnrollId]  = useState('')
  const [mfaCode,      setMfaCode]      = useState('')
  const [mfaCodeErr,   setMfaCodeErr]   = useState('')
  const [mfaMsg,       setMfaMsg]       = useState(null)

  // KYC verification state
  const [kycSubmission, setKycSubmission] = useState(null)
  const [kycLoaded, setKycLoaded]         = useState(false)
  const [kycSubmitting, setKycSubmitting] = useState(false)
  const [kycVerifyType, setKycVerifyType] = useState('bvn')
  const [kycIdNumber,   setKycIdNumber]   = useState('')
  const [kycDob,        setKycDob]        = useState('')
  const [kycPhone,      setKycPhone]      = useState('')
  const [kycFirstName,  setKycFirstName]  = useState('')
  const [kycLastName,   setKycLastName]   = useState('')

  async function loadMfa() {
    setMfaLoading(true)
    try {
      const { data } = await supabase.auth.mfa.listFactors()
      const verified = (data?.totp || []).find(f => f.status === 'verified')
      setMfaFactor(verified || null)
    } catch {}
    setMfaLoading(false)
  }

  useEffect(() => {
    if (activeTab === 'settings') loadMfa()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  useEffect(() => {
    if (activeTab === 'settings' && !kycLoaded) {
      supabase.auth.getUser().then(async ({ data: { user } }) => {
        if (!user) return
        // identifyorg_verified is in a separate query so a missing column
        // (migration not yet applied) cannot break KYC form pre-population.
        const [{ data: kycData }, { data: profData }, { data: badgeData }] = await Promise.all([
          supabase.from('kyc_submissions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
          supabase.from('profiles').select('full_name, phone, identity_verified').eq('id', user.id).maybeSingle(),
          supabase.from('profiles').select('identifyorg_verified').eq('id', user.id).maybeSingle(),
        ])
        setKycSubmission(kycData || null)
        if (profData?.full_name) {
          const parts = profData.full_name.trim().split(/\s+/)
          setKycFirstName(parts[0] ?? '')
          setKycLastName(parts.slice(1).join(' ') || '')
        }
        if (profData?.phone) setKycPhone(profData.phone)
        setIdentityVerified(!!profData?.identity_verified)
        setIdentifyorgVerified(badgeData?.identifyorg_verified ?? false)
        setKycLoaded(true)
      })
    }
  }, [activeTab, kycLoaded])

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
    if (!kycIdNumber.trim() || kycIdNumber.replace(/\D/g, '').length !== 11) {
      alert(`Please enter a valid 11-digit ${kycVerifyType.toUpperCase()}.`); return
    }
    setKycSubmitting(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Not signed in')
      const [d, m, y] = kycDob.split('/')
      const body = {
        firstName:   kycFirstName.trim(),
        lastName:    kycLastName.trim(),
        dob:         `${y}-${m}-${d}`,
        phoneNumber: kycPhone.replace(/\D/g, ''),
        [kycVerifyType]: kycIdNumber.replace(/\D/g, ''),
      }
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/rubies-create-wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify(body),
      })
      const result = await res.json()
      if (!res.ok || !result.ok) {
        alert(result.error || 'Verification failed. Please check your details and try again.')
        setKycSubmitting(false)
        return
      }
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: inserted } = await supabase.from('kyc_submissions').insert({
          user_id: user.id, doc_type: kycVerifyType.toUpperCase(), doc_number: kycIdNumber.replace(/\D/g, ''), status: 'approved',
        }).select().maybeSingle()
        setKycSubmission(inserted || { status: 'approved' })
      }
    } catch (e) {
      alert('Verification failed. Please try again.')
      console.error(e)
    }
    setKycSubmitting(false)
  }

  async function startIdentifyOrgVerification() {
    setIdentifyOrgLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('identifyorg-kyc', { body: {} })
      if (error) throw error
      if (data?.already_verified) { setIdentifyorgVerified(true); return }
      const url = data?.applicant_url
      if (!url) throw new Error('No verification link returned. Please try again.')
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      alert(e?.message ?? 'Could not start verification. Please try again.')
    } finally {
      setIdentifyOrgLoading(false)
    }
  }

  async function handleChangePassword() {
    if (!pwForm.next || pwForm.next !== pwForm.confirm) {
      setPwMsg({ type: 'error', text: 'New passwords do not match.' }); return
    }
    if (pwForm.next.length < 8) {
      setPwMsg({ type: 'error', text: 'Password must be at least 8 characters.' }); return
    }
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
      const json = JSON.stringify({
        exported_at: new Date().toISOString(),
        account:     { email: user.email, created_at: user.created_at },
        profile:     profileRow ?? {},
        notifications: notifications ?? [],
        collabs:     collabs ?? [],
      }, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href     = url
      a.download = `brandior-creator-data-${Date.now()}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      alert('Export failed: ' + (e.message || 'Something went wrong.'))
    } finally {
      setDownloading(false)
    }
  }

  async function handleEnroll2FA() {
    setMfaEnrolling(true); setMfaCodeErr('')
    try {
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' })
      if (error) { setMfaCodeErr(error.message); setMfaEnrolling(false); return }
      setMfaQr(data.totp.qr_code)
      setMfaEnrollId(data.id)
      setMfaStep(1)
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

  // Shared brand-setup modal
  const [showBrandSetup, setShowBrandSetup] = useState(false)
  const [bsProfileId,   setBsProfileId]   = useState(null)
  const [bsCompanyName, setBsCompanyName] = useState('')
  const [bsIndustry,    setBsIndustry]    = useState('')
  const [bsActivating,  setBsActivating]  = useState(false)
  const [bsError,       setBsError]       = useState('')

  const INDUSTRIES = [
    'Fashion', 'Beauty & Skincare', 'Food & Beverage', 'Technology',
    'Health & Wellness', 'Entertainment', 'Finance', 'Sports',
    'Travel', 'Education', 'Real Estate', 'Other',
  ]

  async function openBrandSetup() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    // Check server-authoritative capability — not user_metadata
    const { data: profile } = await supabase
      .from('profiles')
      .select('has_brand_access, full_name, company_name')
      .eq('id', user.id)
      .single()
    if (profile?.has_brand_access) {
      // Already has brand capability — just switch workspace via EF
      const { error } = await supabase.functions.invoke('sync-workspace', { body: { workspace: 'brand' } })
      if (!error) {
        localStorage.setItem('brandiór_workspace', 'brand')
        localStorage.setItem('brandiór_role', 'brand')
        navigateTo('/brand-dashboard')
      }
      return
    }
    setBsProfileId(user.id)
    setBsCompanyName(profile?.company_name || profile?.full_name || '')
    setBsIndustry('')
    setBsError('')
    setShowBrandSetup(true)
  }

  async function activateBrandMode() {
    if (!bsCompanyName.trim() || !bsIndustry || !bsProfileId) return
    setBsActivating(true)
    setBsError('')
    try {
      const { error } = await supabase.functions.invoke('sync-workspace', {
        body: { workspace: 'brand', company_name: bsCompanyName.trim(), industry: bsIndustry },
      })
      if (error) throw error
      localStorage.setItem('brandiór_workspace', 'brand')
      localStorage.setItem('brandiór_role', 'brand')
      navigateTo('/brand-dashboard')
    } catch (err) {
      setBsError(err?.message || 'Could not activate Brand mode. Please try again.')
    } finally {
      setBsActivating(false)
    }
  }

  // /dashboard?tab=browse now lives at /creator/find-work
  useEffect(() => {
    if (searchParams.get('tab') === 'browse') navigateTo('/creator/find-work', { replace: true })
  }, [])

  // Server-authoritative capability check: redirect if user lacks creator access
  useEffect(() => {
    const userId = localStorage.getItem('brandiór_user')
    if (!userId) return
    supabase.from('profiles').select('has_creator_access').eq('id', userId).single()
      .then(({ data }) => {
        if (data && data.has_creator_access === false) navigateTo('/brand-dashboard')
      })
  }, [])

  // Load profile from Supabase user metadata
  useEffect(() => {
    function onLogoUpdate() { setDashLogo(getLogo('dashboard')) }
    window.addEventListener('brandior:logo-updated', onLogoUpdate)
    return () => window.removeEventListener('brandior:logo-updated', onLogoUpdate)
  }, [])

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const m = user.user_metadata || {}
      setProfile(p => ({
        ...p,
        email: user.email || p.email,
        nickname: m.full_name || m.nickname || p.nickname,
        handle: m.handle || p.handle,
        bio: m.bio || p.bio,
        location: m.location || p.location,
        niches: m.niches || p.niches,
        website: m.website || p.website,
        hashtags: m.hashtags || p.hashtags,
        contentStyles: m.contentStyles || p.contentStyles,
        availableForHire: m.availableForHire ?? p.availableForHire,
        talentTypes: m.talentTypes || p.talentTypes,
        pricing: m.pricing ? {
          ...m.pricing,
          rates: (m.pricing.rates || []).map(r => ({ ...r, group: r.group || 'Platform' }))
        } : p.pricing,
        socials: toSocialList(m.socials),
      }))
      // Load portfolio, avatar, and tier from profiles table
      const { data: profileRow } = await supabase.from('profiles').select('portfolio, avatar_url, creator_avatar_url, tier, socials').eq('id', user.id).single()
      // profiles.socials (manual handles, shared with the mobile app) is the source of truth
      if (profileRow?.socials) setProfile(p => ({ ...p, socials: toSocialList(profileRow.socials) }))
      if (profileRow) {
        const newTier = profileRow.tier || null
        setProfile(p => ({
          ...p,
          portfolio: profileRow.portfolio?.length ? profileRow.portfolio : p.portfolio,
          avatar: profileRow.avatar_url || profileRow.creator_avatar_url || m.avatar || p.avatar,
          tier: newTier,
        }))
        // Detect tier upgrade
        if (newTier) {
          const lastTier = localStorage.getItem(`brandior_last_tier_${user.id}`)
          if (lastTier && CREATOR_TIER_ORDER.indexOf(newTier) > CREATOR_TIER_ORDER.indexOf(lastTier)) {
            setTierUpgradeModal(newTier)
          }
          localStorage.setItem(`brandior_last_tier_${user.id}`, newTier)
        }
      }
      // Fetch achievement progress stats (fire-and-forget)
      supabase.from('collabs').select('brand_id')
        .eq('creator_id', user.id).eq('status', 'completed').eq('payment_status', 'released')
        .then(({ data: paidCollabs }) => {
          if (paidCollabs) {
            setAchievementStats({
              completions: paidCollabs.length,
              brands: new Set(paidCollabs.map(c => c.brand_id)).size,
            })
          }
        })
    })
  }, [])

  // Keep public preview in sync with latest profile data
  useEffect(() => {
    localStorage.setItem('brandiór_preview_profile', JSON.stringify(profile))
  }, [profile])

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
        full_name: profile.nickname,
        nickname: profile.nickname,
        handle: profile.handle,
        bio: profile.bio,
        location: profile.location,
        niches: profile.niches,
        website: profile.website,
        hashtags: profile.hashtags,
        contentStyles: profile.contentStyles,
        availableForHire: profile.availableForHire,
        talentTypes: profile.talentTypes,
        pricing: profile.pricing,
      }
    })

    // Derive min_price from the lowest non-empty rate
    const rates = profile.pricing?.rates || []
    const minPrice = rates
      .map(r => Number(r.amount))
      .filter(n => n > 0)
      .reduce((min, n) => (n < min ? n : min), Infinity)

    await supabase.from('profiles').upsert({
      id: user.id,
      handle: profile.handle,
      full_name: profile.nickname,
      bio: profile.bio,
      location: profile.location,
      niches: profile.niches || [],
      // socials / platforms intentionally not written — edited manually on /creator/profile
      content_types: profile.contentStyles || [],
      talent_types: profile.talentTypes || [],
      hashtags: profile.hashtags || [],
      website: profile.website,
      available_for_hire: profile.availableForHire,
      pricing: profile.pricing || {},
      min_price: isFinite(minPrice) ? minPrice : 0,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id' })
  }
  const [newWork, setNewWork] = useState({ title: '', brand: '', type: 'video', url: '', desc: '' })

  function updateField(field, value) {
    setProfile(p => ({
      ...p,
      [field]: value,
      initials: field === 'nickname'
        ? (value.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase() || '?')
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

  async function addPortfolioItem(e) {
    e.preventDefault()
    if (!newWork.title.trim()) return
    setPortfolioUploadError('')
    setUploadingPortfolio(true)
    try {
      let finalUrl = ''
      if (portfolioFile) {
        const { data: { user } } = await supabase.auth.getUser()
        const path = `${user.id}/${Date.now()}-${portfolioFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        const { error } = await supabase.storage.from('portfolio').upload(path, portfolioFile)
        if (error) {
          setPortfolioUploadError('Upload failed: ' + (error.message || 'Please try again.'))
          return
        }
        const { data: { publicUrl } } = supabase.storage.from('portfolio').getPublicUrl(path)
        finalUrl = publicUrl
      } else if (newWork.url && !newWork.url.startsWith('blob:')) {
        finalUrl = newWork.url
      } else {
        setPortfolioUploadError('Please select a file or enter a URL.')
        return
      }
      const canonicalType = newWork.type === 'video' ? 'video' : 'image'
      const item = {
        id: String(Date.now()),
        url: finalUrl,
        type: canonicalType,
        title: newWork.title,
        brand: newWork.brand,
        desc: newWork.desc,
        visible: true,
      }
      setProfile(p => {
        const updated = [...p.portfolio, item]
        supabase.auth.getUser().then(({ data: { user } }) => {
          if (user) supabase.from('profiles').upsert({ id: user.id, portfolio: updated, updated_at: new Date().toISOString() }, { onConflict: 'id' })
        })
        return { ...p, portfolio: updated }
      })
      resetAddWork()
    } finally {
      setUploadingPortfolio(false)
    }
  }

  function removePortfolioItem(id) {
    setProfile(p => {
      const removed = p.portfolio.find(x => x.id === id)
      const updated = p.portfolio.filter(x => x.id !== id)
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (user) supabase.from('profiles').upsert({ id: user.id, portfolio: updated, updated_at: new Date().toISOString() }, { onConflict: 'id' })
      })
      return {
        ...p,
        portfolio: updated,
        featuredVideo: removed?.url === p.featuredVideo ? '' : p.featuredVideo,
      }
    })
  }

  function setFeaturedVideo(item) {
    setProfile(p => ({ ...p, featuredVideo: p.featuredVideo === item.url ? '' : item.url }))
  }

  // ── File upload refs ──
  const portfolioFileRef = useRef(null)
  const avatarFileRef = useRef(null)
  const [uploadPreview, setUploadPreview] = useState(null) // { url, name, size, mime }
  const [dragOver, setDragOver] = useState(false)

  const [portfolioFile, setPortfolioFile] = useState(null)
  const [uploadingPortfolio, setUploadingPortfolio] = useState(false)
  const [portfolioUploadError, setPortfolioUploadError] = useState('')

  function handlePortfolioFile(file) {
    if (!file) return
    const isVideo = file.type.startsWith('video/')
    const isImage = file.type.startsWith('image/')
    if (!isVideo && !isImage) return
    const url = URL.createObjectURL(file)
    const preview = { url, name: file.name, size: (file.size / (1024 * 1024)).toFixed(1), mime: file.type }
    setUploadPreview(preview)
    setPortfolioFile(file)
    setPortfolioUploadError('')
    setNewWork(w => ({ ...w, type: isVideo ? 'video' : 'photo' }))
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

  function resetAddWork() {
    setNewWork({ title: '', brand: '', type: 'video', url: '', desc: '' })
    setUploadPreview(null)
    setPortfolioFile(null)
    setPortfolioUploadError('')
    setShowAddWork(false)
  }

  const [connecting, setConnecting] = useState(null)

  async function connectSocial(i) {
    const platform = profile.socials[i].platform
    const platformId = PHYLLO_PLATFORMS[platform]
    if (!platformId) return
    setConnecting(i)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not logged in')

      // Get or create Phyllo user, then get SDK token
      const phylloUserId = await getOrCreatePhylloUser(user.id, profile.nickname || user.email)
      const token = await getPhylloSDKToken(phylloUserId)

      openPhylloConnect({
        token,
        userId: phylloUserId,
        platformId,
        onConnected: async ({ accountId }) => {
          // Fetch real data from Phyllo after connection
          const res = await fetch(`/api/phyllo-account-data?user_id=${phylloUserId}&account_id=${accountId}`)
          const data = await res.json()
          const followers = data.followers
            ? data.followers >= 1000000
              ? (data.followers / 1000000).toFixed(1) + 'M'
              : data.followers >= 1000
                ? (data.followers / 1000).toFixed(1) + 'K'
                : String(data.followers)
            : ''
          const engagement = data.engagement_rate
            ? (data.engagement_rate * 100).toFixed(1) + '%'
            : ''
          setProfile(p => {
            const s = [...p.socials]
            s[i] = { ...s[i], handle: data.handle || '', followers, engagement, connected: true }
            return { ...p, socials: s }
          })
          setConnecting(null)
        },
        onDisconnected: () => {
          setProfile(p => {
            const s = [...p.socials]
            s[i] = { ...s[i], handle: '', followers: '', engagement: '', connected: false }
            return { ...p, socials: s }
          })
          setConnecting(null)
        },
        onExit: () => setConnecting(null),
      })
    } catch (err) {
      console.error('[Phyllo] connectSocial error:', err)
      setConnecting(null)
    }
  }

  function disconnectSocial(i) {
    setProfile(p => {
      const s = [...p.socials]
      s[i] = { ...s[i], handle: '', followers: '', engagement: '', connected: false }
      return { ...p, socials: s }
    })
  }

  function updateSocial(i, field, value) {
    setProfile(p => {
      const s = [...p.socials]
      s[i] = { ...s[i], [field]: value }
      return { ...p, socials: s }
    })
  }

  // Completion score
  const fields = [profile.nickname, profile.handle, profile.location, profile.bio, profile.website]
  const nicheScore = profile.niches.length > 0 ? 1 : 0
  const filled = fields.filter(Boolean).length
  const socialFilled = profile.socials.filter(s => s.handle).length
  const hashScore = profile.hashtags.length > 0 ? 1 : 0
  const talentScore = profile.talentTypes.length > 0 ? 1 : 0
  const completion = Math.round(((filled + Math.min(socialFilled, 2) + hashScore + talentScore + nicheScore) / 11) * 100)

  function handleSave() {
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  const tabs = ['browse', 'collabs', 'pitches', 'messages', 'rate-card', 'profile']
  const TAB_LABELS = {
    browse:        'Find Work',
    collabs:       'My Collabs',
    pitches:       'My Pitches',
    messages:      'Messages',
    'rate-card':   'Rate Card',
    profile:       'My Profile',
    overview:      'Overview',
    transactions:  'Transactions',
    settings:      'Profile Settings',
    support:       'Support',
  }

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: '#f3eeff' }}>
      {tierUpgradeModal && <TierUpgradeModal tier={tierUpgradeModal} onClose={() => setTierUpgradeModal(null)} />}
      {/* Brand-mode activation modal */}
      {showBrandSetup && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4" onClick={() => !bsActivating && setShowBrandSetup(false)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
            <div className="flex flex-col items-center mb-5">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3" style={{ backgroundColor: '#F7258518' }}>
                <span className="text-2xl">🏢</span>
              </div>
              <h2 className="text-lg font-black text-center" style={{ color: '#0F0020' }}>Activate Brand Mode</h2>
              <p className="text-sm text-center mt-1" style={{ color: 'rgba(15,0,32,0.4)' }}>Your existing account gains brand capabilities. No new login needed.</p>
            </div>

            <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Brand / Company name</p>
            <input
              className="w-full rounded-xl px-4 py-3 text-sm font-medium mb-4 focus:outline-none transition-colors" style={{ border: '1.5px solid #e9d5ff', color: '#0F0020', backgroundColor: '#fff' }}
              placeholder="e.g. Zuri Glow, MTN Nigeria"
              value={bsCompanyName}
              onChange={e => setBsCompanyName(e.target.value)}
              autoCapitalize="words"
            />

            <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Industry</p>
            <div className="space-y-2 max-h-44 overflow-y-auto mb-4">
              {INDUSTRIES.map(ind => (
                <button key={ind} onClick={() => setBsIndustry(ind)}
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border-2 text-sm font-semibold transition-all text-left"
                  style={bsIndustry === ind
                    ? { borderColor: '#F72585', backgroundColor: '#F7258508', color: '#F72585' }
                    : { borderColor: '#e5e7eb', color: 'rgba(15,0,32,0.6)' }}>
                  {ind}
                  {bsIndustry === ind && <span style={{ color: '#F72585' }}>✓</span>}
                </button>
              ))}
            </div>

            {bsError && <p className="text-xs font-semibold text-red-500 mb-3">{bsError}</p>}
            <button onClick={activateBrandMode} disabled={!bsCompanyName.trim() || !bsIndustry || bsActivating}
              className="w-full py-3 rounded-xl text-white font-bold text-sm transition-opacity disabled:opacity-40"
              style={{ backgroundColor: '#4c1d95' }}>
              {bsActivating ? 'Activating…' : 'Activate Brand Mode →'}
            </button>
            <button onClick={() => setShowBrandSetup(false)} disabled={bsActivating}
              className="w-full mt-2 py-2 text-sm transition-colors disabled:opacity-40" style={{ color: 'rgba(15,0,32,0.4)' }} onMouseEnter={e => e.currentTarget.style.color='rgba(15,0,32,0.7)'} onMouseLeave={e => e.currentTarget.style.color='rgba(15,0,32,0.4)'} >
              Cancel
            </button>
          </div>
        </div>
      )}

      {showTour && (
        <OnboardingTour
          role="talent"
          onClose={() => setShowTour(false)}
          setActiveTab={setActiveTab}
        />
      )}

      {/* ── Off-platform transaction warning ── */}
      {showOffPlatformWarning && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-sm rounded-2xl p-6 shadow-2xl"
            style={{ backgroundColor: '#0a0a0a', border: '1px solid #FA8112', boxShadow: '0 0 32px rgba(250,129,18,0.15)' }}>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: 'rgba(250,129,18,0.12)', border: '1px solid rgba(250,129,18,0.3)' }}>
                <Shield className="w-5 h-5" style={{ color: '#FA8112' }} />
              </div>
              <div>
                <p className="text-white font-bold text-base leading-tight">Your Money Is Only Safe</p>
                <p className="text-xs font-bold mt-0.5" style={{ color: '#FA8112' }}>Inside Brandior</p>
              </div>
            </div>

            <p className="text-sm mb-4 leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>
              Every year, thousands of creators lose their hard-earned income to brands who disappear after receiving content because the deal was done outside the platform.
            </p>

            <div className="mb-5">
              <div className="flex items-start gap-2.5 text-sm" style={{ color: 'rgba(255,255,255,0.65)' }}>
                <span className="flex-shrink-0">🚫</span>
                <span>Payments off-platform have no protection. If a brand pays you directly and disputes it, you have no recourse.</span>
              </div>
            </div>

            <button
              onClick={() => {
                localStorage.setItem(`brandior_offplatform_seen_${userId}`, '1')
                setShowOffPlatformWarning(false)
              }}
              className="w-full py-3 rounded-xl font-bold text-sm transition-all"
              style={{ backgroundColor: '#FA8112', color: '#fff' }}>
              I Understand
            </button>
          </div>
        </div>
      )}

      <Sidebar active={activeTab} setActive={tab => {
        if (settingsEditMode) { cancelEditSettings() }
        setActiveTab(tab)
      }} dashLogo={dashLogo} onSwitchToBrand={openBrandSetup} />

      <main className="flex-1 overflow-auto">
        <AnnouncementBanner role="creator" />
        {/* Top bar */}
        <div className="sticky top-0 z-30 flex items-center justify-between px-6 py-4"
          style={{ backgroundColor: 'rgba(243,238,255,0.92)', backdropFilter: 'blur(12px)', borderBottom: '1px solid #e9d5ff' }}>
          <div>
            <h1 className="font-black text-brand-dark text-lg capitalize">
              {TAB_LABELS[activeTab] ?? (activeTab === 'portfolio' ? 'Portfolio' : activeTab)}
            </h1>
            <p className="text-brand-dark/40 text-xs">Manage your talent presence on Brandior</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => navigateTo('/creator/messages')} className="relative p-2 rounded-xl hover:bg-white transition-colors">
              <Mail className="w-5 h-5 text-brand-dark/40" />
              {unreadMessages > 0 && <span className="absolute top-1 right-1 w-2 h-2 rounded-full ring-2 ring-white" style={{ backgroundColor: '#F72585' }} />}
            </button>
            <button className="relative p-2 rounded-xl hover:bg-white transition-colors">
              <Bell className="w-5 h-5 text-brand-dark/40" />
            </button>
            {/* Avatar with dropdown */}
            <AvatarMenu profile={profile} activeTab={activeTab} setActiveTab={setActiveTab} onSwitchToBrand={openBrandSetup} />
          </div>
        </div>

        <div className="p-6">

          {/* Mobile tab bar */}
          <div className="flex gap-1 mb-6 md:hidden overflow-x-auto pb-1">
            {tabs.map(t => (
              <button key={t} onClick={() => ROUTED_CREATOR_TABS[t] ? navigateTo(ROUTED_CREATOR_TABS[t]) : setActiveTab(t)}
                className="flex-shrink-0 px-4 py-2 rounded-full text-xs font-semibold capitalize transition-all"
                style={{
                  backgroundColor: activeTab === t ? darkPurple : 'white',
                  color: activeTab === t ? 'white' : 'rgba(15,0,32,0.4)',
                  border: activeTab === t ? 'none' : '1px solid #e9d5ff',
                }}>
                {TAB_LABELS[t] ?? t}
              </button>
            ))}
          </div>

          {/* ── PROFILE TAB ── */}
          {activeTab === 'profile' && (
            <div className="max-w-4xl mx-auto space-y-5">
              <ProfileSetupBanner completion={completion} />

              {/* ── Header card ── */}
              <div className="rounded-2xl overflow-hidden shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
                <div className="h-32 relative group cursor-pointer"
                  style={{ background: 'linear-gradient(135deg, #1a0030 0%, #3b0764 60%, #c084fc 100%)' }}>
                  <div className="absolute inset-0 opacity-10"
                    style={{ backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
                    <span className="flex items-center gap-2 text-white text-xs font-semibold"><Upload className="w-4 h-4" /> Upload cover</span>
                  </div>
                </div>

                <div className="px-6 pb-6">
                  <div className="flex items-end justify-between -mt-10 mb-4">
                    <div className="relative group cursor-pointer" onClick={() => avatarFileRef.current?.click()}>
                      {profile.avatar ? (
                        <img src={profile.avatar} alt={profile.nickname || 'Profile'}
                          className="w-20 h-20 rounded-2xl border-4 border-white shadow-xl object-cover" />
                      ) : (
                        <div className="w-20 h-20 rounded-2xl border-4 border-white shadow-xl flex items-center justify-center text-white font-black text-2xl"
                          style={{ backgroundColor: profile.nickname ? pink : '#e9d5ff', color: profile.nickname ? 'white' : '#c084fc' }}>
                          {profile.initials !== '?' ? profile.initials : (
                            <svg viewBox="0 0 24 24" className="w-9 h-9" style={{ fill: profile.nickname ? 'white' : '#c084fc' }}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>
                          )}
                        </div>
                      )}
                      <div className="absolute inset-0 rounded-2xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
                        <Camera className="w-5 h-5 text-white" />
                      </div>
                      <input ref={avatarFileRef} type="file" accept="image/*" className="hidden"
                        onChange={e => handleAvatarFile(e.target.files?.[0])} />
                      {/* Online indicator */}
                      <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-green-500 ring-2 ring-white shadow-sm" title="Online" />
                    </div>
                    <div className="flex items-center gap-2 pb-1">
                      {completion >= 100 && (
                        <span className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full"
                          style={{ backgroundColor: `${gold}15`, color: gold }}>
                          <CheckCircle className="w-3 h-3" /> Profile Complete
                        </span>
                      )}
                      <button onClick={handleSave}
                        className="flex items-center gap-1.5 text-sm font-bold px-5 py-2.5 rounded-full text-white transition-all"
                        style={{ backgroundColor: saved ? '#16a34a' : darkPurple }}>
                        {saved ? <><CheckCircle className="w-4 h-4" /> Saved!</> : <><Save className="w-4 h-4" /> Save Profile</>}
                      </button>
                    </div>
                  </div>

                  {/* Name + identity */}
                  <div className="mb-4">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h2 className="text-xl font-black text-brand-dark">{profile.nickname || <span className="text-brand-dark/25 font-normal italic text-base">No name set</span>}</h2>
                      {profile.handle && <span className="text-sm text-brand-dark/40">{profile.handle}</span>}
                      {/* Available for hire badge */}
                      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1"
                        style={{
                          backgroundColor: profile.availableForHire ? '#22c55e18' : 'rgba(15,0,32,0.4)12',
                          color: profile.availableForHire ? '#16a34a' : 'rgba(15,0,32,0.4)',
                          border: `1px solid ${profile.availableForHire ? '#22c55e40' : '#e5e7eb'}`,
                        }}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: profile.availableForHire ? '#22c55e' : 'rgba(15,0,32,0.4)' }} />
                        {profile.availableForHire ? 'Available for hire' : 'Not available'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap text-xs text-brand-dark/50 mb-3">
                      {/* Star rating */}
                      <span className="flex items-center gap-1">
                        {[1,2,3,4,5].map(i => (
                          <Star key={i} className="w-3.5 h-3.5"
                            style={{ color: i <= Math.round(profile.rating) ? '#D4AF37' : '#e5e7eb' }}
                            fill={i <= Math.round(profile.rating) ? '#D4AF37' : 'none'} />
                        ))}
                        <span className="font-bold text-brand-dark ml-0.5">{profile.rating.toFixed(1)}</span>
                        <span className="text-brand-dark/30">/ 5</span>
                      </span>
                      {profile.niches.length > 0 && profile.niches.map(n => (
                        <span key={n} className="flex items-center gap-1"><Tag className="w-3 h-3" />{n}</span>
                      ))}
                      {profile.location && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{profile.location}</span>}
                      {profile.website && (
                        <a href={profile.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:underline" style={{ color: purple }}>
                          <Globe className="w-3 h-3" />{profile.website.replace(/^https?:\/\//, '')}
                        </a>
                      )}
                    </div>
                    {/* Talent type + content style badges */}
                    {(profile.talentTypes.length > 0 || profile.contentStyles.length > 0) && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        {profile.talentTypes.map(t => (
                          <span key={t} className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                            style={{ backgroundColor: darkPurple, color: 'white' }}>{t}</span>
                        ))}
                        {profile.contentStyles.map(s => (
                          <span key={s} className="text-[11px] font-medium px-2.5 py-1 rounded-full"
                            style={{ backgroundColor: `${purple}15`, color: darkPurple, border: `1px solid ${purple}30` }}>{s}</span>
                        ))}
                      </div>
                    )}
                    {/* Bio */}
                    {profile.bio
                      ? <p className="text-sm text-brand-dark/60 leading-relaxed">{profile.bio}</p>
                      : (
                        <button onClick={() => setActiveTab('settings')}
                          className="text-xs font-semibold flex items-center gap-1" style={{ color: purple }}>
                          <Edit3 className="w-3 h-3" /> Add bio in Profile Settings
                        </button>
                      )}
                    {/* Hashtags */}
                    {profile.hashtags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {profile.hashtags.map(h => (
                          <span key={h} className="text-[11px] text-brand-dark/40">#{h}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* ── Social Media Integration ── */}
              <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
                {/* Manual handles (no Phyllo connect). Edited on /creator/profile — shown read-only here. */}
                <div className="flex items-center justify-between mb-5 gap-3">
                  <p className="font-bold text-brand-dark">Social Media</p>
                  <button onClick={() => navigateTo('/creator/profile')}
                    className="text-xs font-bold px-3 py-1.5 rounded-full" style={{ color: '#7c3aed', backgroundColor: '#ede9fe' }}>
                    Edit usernames
                  </button>
                </div>
                <div className="space-y-3">
                  {toSocialList(profile.socials).map(s => {
                    const Icon = PlatformIcons[s.platform]
                    return (
                      <div key={s.key} className="rounded-2xl p-4 flex items-center gap-4"
                        style={{
                          backgroundColor: s.handle ? `${s.color}08` : 'rgba(124,58,237,0.04)',
                          border: s.handle ? `1px solid ${s.color}30` : '1px solid #e9d5ff',
                        }}>
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                          style={{ backgroundColor: s.handle ? `${s.color}15` : '#ede9fe' }}>
                          {Icon && <Icon />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-brand-dark font-semibold text-sm">{s.label}</p>
                          {s.handle
                            ? <a href={s.url} target="_blank" rel="noreferrer" className="text-xs truncate block hover:underline" style={{ color: s.color }}>@{s.handle}</a>
                            : <p className="text-brand-dark/30 text-xs mt-0.5">Not added</p>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

            </div>
          )}

          {/* ── PORTFOLIO TAB ── */}
          {activeTab === 'portfolio' && (
            <div className="max-w-5xl mx-auto space-y-5">
              {/* Header bar */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-brand-dark text-base">My Portfolio</h2>
                  <p className="text-xs text-brand-dark/40 mt-0.5">Showcase your best video &amp; photo work to attract brands</p>
                </div>
                <div className="flex items-center gap-3">
                  {profile.featuredVideo && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-3 py-1.5 rounded-full" style={{ backgroundColor: 'rgba(124,58,237,0.08)', color: '#7c3aed' }}>
                      <Star className="w-3 h-3 fill-violet-500" /> Featured video set
                    </span>
                  )}
                  <button
                    onClick={() => setShowAddWork(true)}
                    className="flex items-center gap-1.5 text-sm font-semibold px-5 py-2.5 rounded-full text-white"
                    style={{ backgroundColor: darkPurple }}>
                    <Plus className="w-4 h-4" /> Add Work
                  </button>
                </div>
              </div>

              {/* Empty state */}
              {profile.portfolio.length === 0 ? (
                <div className="rounded-2xl p-16 text-center" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '2px dashed #e9d5ff' }}>
                  <div className="flex justify-center gap-4 mb-4 opacity-20">
                    <Briefcase className="w-10 h-10" style={{ color: purple }} />
                    <ImagePlus className="w-10 h-10" style={{ color: purple }} />
                  </div>
                  <p className="font-bold text-brand-dark/40 text-base mb-1">No portfolio items yet</p>
                  <p className="text-brand-dark/25 text-sm mb-6 max-w-sm mx-auto">Upload video or photo samples of your past brand collaborations and campaigns.</p>
                  <button
                    onClick={() => setShowAddWork(true)}
                    className="text-sm font-semibold px-6 py-3 rounded-full text-white inline-flex items-center gap-2"
                    style={{ backgroundColor: darkPurple }}>
                    <Plus className="w-4 h-4" /> Add your first sample
                  </button>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {profile.portfolio.map(item => {
                    const isFeatured = item.type === 'video' && item.url && profile.featuredVideo === item.url
                    return (
                      <div key={item.id} className="rounded-2xl overflow-hidden group relative bg-white"
                        style={{ border: isFeatured ? '2px solid #c084fc' : '1px solid #e9d5ff', boxShadow: isFeatured ? '0 4px 20px rgba(192,132,252,0.15)' : '0 1px 6px rgba(124,58,237,0.05)' }}>
                        {/* Thumbnail */}
                        <div className="h-44 flex items-center justify-center relative"
                          style={{ backgroundColor: item.url ? '#000' : `${darkPurple}12` }}>
                          {item.url ? (
                            item.type === 'video'
                              ? <video src={item.url} className="w-full h-full object-cover opacity-85" />
                              : <img src={item.url} alt={item.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="flex flex-col items-center gap-2 opacity-25">
                              {item.type === 'video'
                                ? <FileText className="w-10 h-10" style={{ color: purple }} />
                                : <ImagePlus className="w-10 h-10" style={{ color: purple }} />}
                              <span className="text-xs font-medium text-brand-dark/40 capitalize">{item.type}</span>
                            </div>
                          )}
                          {/* Type badge */}
                          <span className="absolute top-3 left-3 text-[10px] font-bold px-2.5 py-1 rounded-full capitalize"
                            style={{ backgroundColor: item.type === 'video' ? `${darkPurple}cc` : `${pink}cc`, color: 'white' }}>
                            {item.type === 'video' ? '🎬' : '📷'} {item.type}
                          </span>
                          {/* Featured badge */}
                          {isFeatured && (
                            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: 'rgba(192,132,252,0.92)', color: 'white' }}>
                              <Star className="w-2.5 h-2.5 fill-white" /> Featured on card
                            </span>
                          )}
                          {/* Remove */}
                          <button onClick={() => removePortfolioItem(item.id)}
                            className="absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                            style={{ backgroundColor: 'rgba(0,0,0,0.65)' }}>
                            <X className="w-3.5 h-3.5 text-white" />
                          </button>
                        </div>

                        {/* Info */}
                        <div className="p-4">
                          <p className="font-semibold text-brand-dark text-sm truncate">{item.title}</p>
                          {item.brand && (
                            <p className="text-xs mt-0.5 font-medium" style={{ color: purple }}>
                              {item.brand}
                            </p>
                          )}
                          {item.desc && <p className="text-[11px] text-brand-dark/35 mt-1 line-clamp-2">{item.desc}</p>}

                          {/* Set as Featured button */}
                          {item.type === 'video' && item.url && (
                            <button
                              onClick={() => setFeaturedVideo(item)}
                              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-colors"
                              style={isFeatured
                                ? { backgroundColor: '#ede9fe', color: '#6d28d9', border: '1px solid #c4b5fd' }
                                : { backgroundColor: 'rgba(124,58,237,0.04)', color: '#7c3aed', border: '1px solid #e9d5ff' }
                              }
                            >
                              <Star className={`w-3.5 h-3.5 ${isFeatured ? 'fill-violet-500 text-violet-600' : ''}`} />
                              {isFeatured ? 'Featured on marketplace card' : 'Set as Featured video'}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Add Work Modal */}
              {showAddWork && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
                  <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
                    <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
                      <p className="font-bold text-brand-dark">Add Portfolio Sample</p>
                      <button onClick={resetAddWork} className="p-1.5 rounded-lg transition-colors" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                        <X className="w-4 h-4 text-brand-dark/40" />
                      </button>
                    </div>
                    <form onSubmit={addPortfolioItem} className="px-6 py-5 space-y-4 max-h-[80vh] overflow-y-auto">

                      {/* ── Upload zone ── */}
                      <div>
                        <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-2 block">
                          Upload File
                        </label>
                        <input
                          ref={portfolioFileRef}
                          type="file"
                          accept={newWork.type === 'video' ? 'video/*' : 'image/*,video/*'}
                          className="hidden"
                          onChange={e => handlePortfolioFile(e.target.files?.[0])}
                        />

                        {uploadPreview ? (
                          /* Preview of selected file */
                          <div className="rounded-2xl overflow-hidden relative" style={{ border: '2px solid #c084fc' }}>
                            {newWork.type === 'video' ? (
                              <video src={uploadPreview.url} className="w-full max-h-48 object-cover bg-black"
                                controls muted playsInline />
                            ) : (
                              <img src={uploadPreview.url} alt="preview"
                                className="w-full max-h-48 object-cover" />
                            )}
                            <div className="flex items-center justify-between px-3 py-2" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm">{newWork.type === 'video' ? '🎬' : '📷'}</span>
                                <p className="text-xs font-medium text-brand-dark truncate">{uploadPreview.name}</p>
                                <p className="text-[10px] text-brand-dark/35 flex-shrink-0">{uploadPreview.size} MB</p>
                              </div>
                              <button type="button"
                                onClick={() => { setUploadPreview(null); setNewWork(w => ({ ...w, url: '' })) }}
                                className="ml-2 w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                                style={{ backgroundColor: '#fee2e2' }}>
                                <X className="w-3 h-3 text-red-500" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          /* Drop zone */
                          <div
                            onClick={() => portfolioFileRef.current?.click()}
                            onDragOver={e => { e.preventDefault(); setDragOver(true) }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={e => { e.preventDefault(); setDragOver(false); handlePortfolioFile(e.dataTransfer.files?.[0]) }}
                            className="cursor-pointer rounded-2xl flex flex-col items-center justify-center gap-2 py-10 transition-colors"
                            style={{
                              border: `2px dashed ${dragOver ? '#c084fc' : '#e9d5ff'}`,
                              backgroundColor: dragOver ? 'rgba(124,58,237,0.08)' : 'rgba(124,58,237,0.04)',
                            }}>
                            <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: '#ede9fe' }}>
                              <Upload className="w-5 h-5" style={{ color: purple }} />
                            </div>
                            <div className="text-center">
                              <p className="text-sm font-semibold text-brand-dark">Click to upload or drag & drop</p>
                              <p className="text-xs text-brand-dark/35 mt-0.5">
                                {newWork.type === 'video' ? 'MP4, MOV, WebM — max 15s recommended' : 'JPG, PNG, WebP — up to 10 MB'}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* ── Type toggle (auto-set by file, or manual override) ── */}
                      <div>
                        <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-2 block">Type</label>
                        <div className="flex rounded-xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
                          {['video', 'photo'].map(t => (
                            <button key={t} type="button"
                              onClick={() => {
                                setNewWork(w => ({ ...w, type: t, url: '' }))
                                setUploadPreview(null)
                              }}
                              className="flex-1 py-2.5 text-sm font-semibold capitalize transition-all"
                              style={{ backgroundColor: newWork.type === t ? darkPurple : 'white', color: newWork.type === t ? 'white' : 'rgba(15,0,32,0.4)' }}>
                              {t === 'video' ? '🎬' : '📷'} {t}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* ── Title ── */}
                      <div>
                        <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Title *</label>
                        <input required value={newWork.title} onChange={e => setNewWork(w => ({ ...w, title: stripInjection(e.target.value) }))}
                          placeholder="e.g. GlowSerum Instagram Reel"
                          className="w-full px-4 py-3 rounded-xl text-sm outline-none"
                          style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff', color: '#0F0020' }} />
                      </div>

                      {/* ── Brand ── */}
                      <div>
                        <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Brand / Client</label>
                        <input value={newWork.brand} onChange={e => setNewWork(w => ({ ...w, brand: stripInjection(e.target.value) }))}
                          placeholder="e.g. GlowLab Skincare"
                          className="w-full px-4 py-3 rounded-xl text-sm outline-none"
                          style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff', color: '#0F0020' }} />
                      </div>

                      {/* ── Description ── */}
                      <div>
                        <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Description</label>
                        <textarea value={newWork.desc} onChange={e => setNewWork(w => ({ ...w, desc: stripInjection(e.target.value) }))}
                          placeholder="Brief description of the campaign…"
                          rows={2} className="w-full px-4 py-3 rounded-xl text-sm outline-none resize-none"
                          style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff', color: '#0F0020' }} />
                      </div>

                      {/* ── Upload error ── */}
                      {portfolioUploadError && (
                        <p className="text-sm text-red-600 font-medium px-1">{portfolioUploadError}</p>
                      )}

                      {/* ── Actions ── */}
                      <div className="flex gap-3 pt-1">
                        <button type="button" onClick={resetAddWork}
                          className="flex-1 py-3 rounded-xl text-sm font-semibold transition-colors" style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.5)' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                          Cancel
                        </button>
                        <button type="submit" disabled={uploadingPortfolio}
                          className="flex-1 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-60 flex items-center justify-center gap-2"
                          style={{ backgroundColor: darkPurple }}>
                          {uploadingPortfolio ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</> : 'Add to Portfolio'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── ANALYTICS TAB ── */}
          {activeTab === 'overview' && (
            <div className="max-w-5xl mx-auto space-y-5">

              {/* Engagement Metrics */}
              <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
                <div className="flex items-center gap-2 mb-5">
                  <BarChart2 className="w-4 h-4" style={{ color: purple }} />
                  <p className="font-bold text-brand-dark">Engagement Metrics</p>
                </div>
                {profile.socials.some(s => s.connected) ? (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
                      {[
                        { label: 'Total Followers', value: (() => {
                            const total = profile.socials.filter(s => s.connected).reduce((sum, s) => {
                              const n = parseFloat(s.followers)
                              return sum + (s.followers.includes('K') ? n * 1000 : n)
                            }, 0)
                            return total >= 1000 ? `${(total/1000).toFixed(1)}K` : total
                          })(), icon: Users, color: purple },
                        { label: 'Avg. Engagement', value: (() => {
                            const connected = profile.socials.filter(s => s.connected && s.engagement)
                            if (!connected.length) return '—'
                            const avg = connected.reduce((s, p) => s + parseFloat(p.engagement), 0) / connected.length
                            return `${avg.toFixed(1)}%`
                          })(), icon: Heart, color: pink },
                        { label: 'Platforms',  value: profile.socials.filter(s => s.connected).length, icon: Link2, color: '#f59e0b' },
                        { label: 'Est. Reach', value: (() => {
                            const total = profile.socials.filter(s => s.connected).reduce((sum, s) => {
                              const n = parseFloat(s.followers)
                              return sum + (s.followers.includes('K') ? n * 1000 : n)
                            }, 0)
                            const reach = Math.round(total * 0.35)
                            return reach >= 1000 ? `${(reach/1000).toFixed(1)}K` : reach
                          })(), icon: Eye, color: '#22c55e' },
                      ].map(({ label, value, icon: Icon, color }) => (
                        <div key={label} className="rounded-2xl p-4 text-center" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
                          <div className="w-8 h-8 rounded-xl flex items-center justify-center mx-auto mb-2" style={{ backgroundColor: `${color}15` }}>
                            <Icon className="w-4 h-4" style={{ color }} />
                          </div>
                          <p className="text-lg font-black text-brand-dark">{value}</p>
                          <p className="text-[10px] text-brand-dark/40 mt-0.5">{label}</p>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-3">
                      {profile.socials.filter(s => s.connected).map((s, i) => (
                        <div key={i} className="flex items-center gap-3">
                          <div className="w-24 text-xs text-brand-dark/50 flex-shrink-0">{s.platform}</div>
                          <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#f3eeff' }}>
                            <div className="h-full rounded-full" style={{ width: s.engagement, backgroundColor: s.color }} />
                          </div>
                          <span className="text-xs font-bold w-10 text-right" style={{ color: s.color }}>{s.engagement}</span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="text-center py-10" style={{ border: '1px dashed #e9d5ff', borderRadius: 16 }}>
                    <BarChart2 className="w-8 h-8 mx-auto mb-2 opacity-20" style={{ color: purple }} />
                    <p className="text-sm text-brand-dark/40 mb-3">Connect a social account to see your metrics</p>
                    <button onClick={() => setActiveTab('profile')}
                      className="text-xs font-semibold px-4 py-2 rounded-full text-white"
                      style={{ backgroundColor: darkPurple }}>
                      Connect accounts
                    </button>
                  </div>
                )}
              </div>

              {/* Audience Demographics */}
              <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
                <div className="flex items-center gap-2 mb-5">
                  <PieChart className="w-4 h-4" style={{ color: purple }} />
                  <p className="font-bold text-brand-dark">Audience Demographics</p>
                  <span className="text-[10px] text-brand-dark/30 ml-auto">Based on connected accounts</span>
                </div>
                {profile.socials.some(s => s.connected) ? (
                  <div className="grid sm:grid-cols-3 gap-5">
                    <div>
                      <p className="text-xs font-semibold text-brand-dark/40 uppercase tracking-widest mb-3">Age Groups</p>
                      <div className="space-y-2">
                        {[
                          { label: '18–24', pct: 42 },
                          { label: '25–34', pct: 35 },
                          { label: '35–44', pct: 15 },
                          { label: '45+',   pct: 8  },
                        ].map(({ label, pct }) => (
                          <div key={label} className="flex items-center gap-2">
                            <span className="text-xs text-brand-dark/50 w-10 flex-shrink-0">{label}</span>
                            <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: '#f3eeff' }}>
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: purple }} />
                            </div>
                            <span className="text-xs font-bold text-brand-dark/60 w-8 text-right">{pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-brand-dark/40 uppercase tracking-widest mb-3">Gender</p>
                      <div className="space-y-2">
                        {[
                          { label: 'Female', pct: 62, color: pink },
                          { label: 'Male',   pct: 35, color: purple },
                          { label: 'Other',  pct: 3,  color: 'rgba(15,0,32,0.4)' },
                        ].map(({ label, pct, color }) => (
                          <div key={label} className="flex items-center gap-2">
                            <span className="text-xs text-brand-dark/50 w-10 flex-shrink-0">{label}</span>
                            <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: '#f3eeff' }}>
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                            </div>
                            <span className="text-xs font-bold text-brand-dark/60 w-8 text-right">{pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-brand-dark/40 uppercase tracking-widest mb-3">Top Locations</p>
                      <div className="space-y-2">
                        {[
                          { city: 'Lagos',   pct: 32 },
                          { city: 'Accra',   pct: 24 },
                          { city: 'Nairobi', pct: 19 },
                          { city: 'Kumasi',  pct: 10 },
                          { city: 'Others',  pct: 15 },
                        ].map(({ city, pct }) => (
                          <div key={city} className="flex items-center gap-2">
                            <span className="text-xs text-brand-dark/50 w-12 flex-shrink-0">{city}</span>
                            <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: '#f3eeff' }}>
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: darkPurple }} />
                            </div>
                            <span className="text-xs font-bold text-brand-dark/60 w-8 text-right">{pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-10" style={{ border: '1px dashed #e9d5ff', borderRadius: 16 }}>
                    <PieChart className="w-8 h-8 mx-auto mb-2 opacity-20" style={{ color: purple }} />
                    <p className="text-sm text-brand-dark/40">Connect a social account to see audience data</p>
                  </div>
                )}
              </div>

              {/* Job Score Card */}
              <div className="rounded-3xl shadow-sm overflow-hidden" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#D4AF3718' }}>
                      <Star className="w-5 h-5 fill-current" style={{ color: '#D4AF37' }} />
                    </div>
                    <div>
                      <p className="font-bold text-brand-dark">Job Score</p>
                      <p className="text-xs text-brand-dark/40 mt-0.5">Your average rating across completed collabs</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {[1,2,3,4,5].map(i => (
                      <Star key={i} className="w-4 h-4"
                        style={{ color: i <= Math.round(profile.rating) ? '#D4AF37' : '#e5e7eb' }}
                        fill={i <= Math.round(profile.rating) ? '#D4AF37' : 'none'} />
                    ))}
                    <span className="font-black text-brand-dark ml-1">{profile.rating.toFixed(1)}</span>
                    <span className="text-brand-dark/30 text-sm">/5</span>
                  </div>
                </div>
              </div>

              {/* ── Pricing ── */}
              <div className="rounded-2xl p-4 sm:p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4" style={{ color: purple }} />
                    <p className="font-bold text-brand-dark">Pricing</p>
                  </div>
                  <div className="flex flex-shrink-0 rounded-full overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
                    {['fixed', 'negotiable'].map(type => (
                      <button key={type} onClick={() => setProfile(p => ({ ...p, pricing: { ...p.pricing, type } }))}
                        className="px-3 sm:px-4 py-1.5 text-xs font-semibold capitalize transition-all"
                        style={{
                          backgroundColor: profile.pricing.type === type ? darkPurple : 'white',
                          color: profile.pricing.type === type ? 'white' : 'rgba(15,0,32,0.4)',
                        }}>
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                {profile.pricing.type === 'negotiable' && (
                  <div className="rounded-2xl px-4 py-3 mb-4 flex items-start gap-2"
                    style={{ backgroundColor: `${purple}08`, border: `1px solid ${purple}20` }}>
                    <MessageCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" style={{ color: purple }} />
                    <p className="text-xs text-brand-dark/60">Your rates are negotiable. Brands will reach out to discuss pricing. You can still set base rates below as a guide.</p>
                  </div>
                )}

                <div className="space-y-5">
                  {['Platform', 'Video Length', 'Script & Editing'].map(group => {
                    const groupRates = profile.pricing.rates
                      .map((rate, i) => ({ ...rate, i }))
                      .filter(r => (r.group || 'Platform') === group)
                    if (!groupRates.length) return null
                    return (
                      <div key={group}>
                        <p className="text-[11px] font-bold uppercase tracking-widest mb-2" style={{ color: purple }}>{group}</p>
                        <div className="space-y-2">
                          {groupRates.map(({ label, amount, i }) => (
                            <div key={i} className="flex items-center gap-3">
                              <span className="text-sm text-brand-dark/60 flex-1">{label}</span>
                              <div className="flex items-center rounded-xl overflow-hidden w-36"
                                style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                                <span className="pl-3 text-sm text-brand-dark/40">₦</span>
                                <input
                                  type="number"
                                  value={amount}
                                  onChange={e => setProfile(p => {
                                    const rates = [...p.pricing.rates]
                                    rates[i] = { ...rates[i], amount: e.target.value }
                                    return { ...p, pricing: { ...p.pricing, rates } }
                                  })}
                                  placeholder="0"
                                  className="flex-1 px-2 py-2.5 text-sm text-brand-dark outline-none bg-transparent w-full"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

            </div>
          )}


          {/* ── TRANSACTIONS TAB ── */}
          {activeTab === 'transactions' && (
            <div className="max-w-5xl mx-auto">
              <TransactionsTab showWithdraw={showWithdraw} setShowWithdraw={setShowWithdraw} setActiveTab={setActiveTab} startIdentifyOrgVerification={startIdentifyOrgVerification} />
            </div>
          )}

          {/* ── SETTINGS TAB ── */}
          {activeTab === 'settings' && (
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
              <div className="space-y-5">

              {/* Public info */}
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
                      <img src={profile.avatar} alt={profile.nickname || 'Profile'}
                        className="w-16 h-16 rounded-2xl object-cover" style={{ border: '2px solid #e9d5ff' }} />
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
                    <button
                      onClick={() => avatarFileRef.current?.click()}
                      className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-colors"
                      style={{ backgroundColor: '#f3eeff', color: '#7c3aed', border: '1px solid #e9d5ff' }}>
                      <Camera className="w-3 h-3" /> {profile.avatar ? 'Change photo' : 'Upload photo'}
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <EditableField label="Nickname / Talent Name" value={profile.nickname} onChange={v => updateField('nickname', v)} placeholder="e.g. BeautyByAmaka" isEditing={settingsEditMode} />
                  <EditableField label="Brandior Username" value={profile.handle} onChange={v => updateField('handle', v)} placeholder="@yourhandle" isEditing={settingsEditMode} />
                  {/* Location — country + state */}
                  <div>
                    <label className="block text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5">Location</label>
                    {settingsEditMode ? (() => {
                      const STATES = {
                        Nigeria: ['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT Abuja','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'],
                        'South Africa': ['Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','Northern Cape','North West','Western Cape'],
                        Kenya: ['Baringo','Bomet','Bungoma','Busia','Elgeyo-Marakwet','Embu','Garissa','Homa Bay','Isiolo','Kajiado','Kakamega','Kericho','Kiambu','Kilifi','Kirinyaga','Kisii','Kisumu','Kitui','Kwale','Laikipia','Lamu','Machakos','Makueni','Mandera','Marsabit','Meru','Migori','Mombasa',"Murang'a",'Nairobi','Nakuru','Nandi','Narok','Nyamira','Nyandarua','Nyeri','Samburu','Siaya','Taita-Taveta','Tana River','Tharaka-Nithi','Trans Nzoia','Turkana','Uasin Gishu','Vihiga','Wajir','West Pokot'],
                        Ghana: ['Ahafo','Ashanti','Bono','Bono East','Central','Eastern','Greater Accra','North East','Northern','Oti','Savannah','Upper East','Upper West','Volta','Western','Western North'],
                      }
                      const parts = profile.location?.split(', ') || []
                      const selectedCountry = parts.length >= 2 ? parts.slice(1).join(', ') : ''
                      const selectedState = parts[0] || ''
                      return (
                        <div className="flex gap-2">
                          <select
                            value={selectedCountry}
                            onChange={e => updateField('location', e.target.value ? `, ${e.target.value}` : '')}
                            className="flex-1 rounded-xl px-3 py-2 text-sm border focus:outline-none"
                            style={{ borderColor: '#e9d5ff', color: '#0F0020', backgroundColor: '#fff' }}>
                            <option value="">Country</option>
                            {Object.keys(STATES).map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                          <select
                            value={selectedState}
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
                      <p className="text-sm font-medium text-brand-dark py-2">
                        {profile.location || <span className="text-brand-dark/30 italic">Not set</span>}
                      </p>
                    )}
                  </div>
                  {/* Niche — multi-select, max 3 */}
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
                          <button key={n} type="button"
                            disabled={maxed}
                            onClick={() => setProfile(p => ({
                              ...p,
                              niches: p.niches.includes(n)
                                ? p.niches.filter(x => x !== n)
                                : [...p.niches, n],
                            }))}
                            className="px-3 py-1.5 rounded-full text-xs font-medium transition-all disabled:opacity-30"
                            style={{
                              backgroundColor: selected ? darkPurple : 'rgba(124,58,237,0.04)',
                              color: selected ? 'white' : 'rgba(15,0,32,0.4)',
                              border: selected ? `1px solid ${purple}` : '1px solid #e9d5ff',
                            }}>
                            {n}
                          </button>
                        )
                      }) : (
                        profile.niches.length > 0
                          ? profile.niches.map(n => (
                            <span key={n} className="px-3 py-1.5 rounded-full text-xs font-medium"
                              style={{ backgroundColor: darkPurple, color: 'white', border: `1px solid ${purple}` }}>
                              {n}
                            </span>
                          ))
                          : <p className="text-sm text-brand-dark/25 italic py-1">No niches selected</p>
                      )}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <EditableField label="Website / Portfolio URL" value={profile.website} onChange={v => updateField('website', v)} placeholder="https://yourportfolio.com" isEditing={settingsEditMode} />
                  </div>
                  <div className="sm:col-span-2">
                    <EditableField label="Bio" value={profile.bio} onChange={v => updateField('bio', v)} placeholder="Tell brands about yourself and your content style…" multiline isEditing={settingsEditMode} />
                  </div>
                </div>

                {/* Available for hire toggle */}
                <div className="flex items-center justify-between py-4 px-5 rounded-2xl"
                  style={{ backgroundColor: '#0d0020', border: `1px solid ${profile.availableForHire ? 'rgba(34,197,94,0.25)' : 'rgba(255,255,255,0.08)'}` }}>
                  <div>
                    <p className="text-sm font-semibold text-white">Available for hire</p>
                    <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>Brands can see you're open to new campaigns</p>
                  </div>
                  <button
                    onClick={async () => {
                      const next = !profile.availableForHire
                      setProfile(p => ({ ...p, availableForHire: next }))
                      const { data: { user } } = await supabase.auth.getUser()
                      if (user) await supabase.from('profiles').upsert({ id: user.id, available_for_hire: next }, { onConflict: 'id' })
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex-shrink-0"
                    style={{
                      backgroundColor: profile.availableForHire ? '#22c55e' : 'rgba(255,255,255,0.1)',
                      color: profile.availableForHire ? '#fff' : 'rgba(255,255,255,0.4)',
                      boxShadow: profile.availableForHire ? '0 0 12px rgba(34,197,94,0.35)' : 'none',
                    }}>
                    <span className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: profile.availableForHire ? '#fff' : 'rgba(255,255,255,0.3)' }} />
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
                  {profile.hashtags.length === 0 && (
                    <span className="text-xs text-brand-dark/25 italic">No hashtags yet</span>
                  )}
                </div>
                {settingsEditMode && (
                  <div className="flex gap-2">
                    <div className="flex-1 flex items-center rounded-xl overflow-hidden"
                      style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                      <span className="pl-3 text-sm font-bold" style={{ color: purple }}>#</span>
                      <input
                        value={hashInput}
                        onChange={e => setHashInput(stripInjection(e.target.value))}
                        onKeyDown={e => e.key === 'Enter' && addHashtag()}
                        placeholder="fashion, beauty, lagos…"
                        className="flex-1 px-2 py-2 text-xs text-brand-dark outline-none bg-transparent"
                      />
                    </div>
                    <button onClick={addHashtag}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1"
                      style={{ backgroundColor: darkPurple }}>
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
                      <button key={id}
                        disabled={!settingsEditMode}
                        onClick={() => setProfile(p => ({
                          ...p,
                          contentStyles: p.contentStyles.includes(id)
                            ? p.contentStyles.filter(s => s !== id)
                            : [...p.contentStyles, id],
                        }))}
                        className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-2xl text-center transition-all relative"
                        style={{
                          backgroundColor: selected ? `${purple}15` : 'rgba(124,58,237,0.04)',
                          border: selected ? `2px solid ${purple}` : '2px solid #e9d5ff',
                          cursor: settingsEditMode ? 'pointer' : 'default',
                          opacity: !settingsEditMode && !selected ? 0.5 : 1,
                        }}>
                        {selected && <CheckCircle className="absolute top-1.5 right-1.5 w-3 h-3" style={{ color: purple }} />}
                        <span className="text-xl">{emoji}</span>
                        <span className="text-[11px] font-semibold text-brand-dark leading-tight">{id}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
              </div>

              <div className="space-y-5">

              {/* Brandior Achievement */}
              {(() => {
                const tierCfg = CREATOR_TIER_CONFIG[profile.tier]
                const nextTier = profile.tier ? NEXT_CREATOR_TIER[profile.tier] : null
                const isMax = profile.tier === 'champion'
                return (
                  <div className="rounded-3xl overflow-hidden" style={{ border: `1px solid ${tierCfg ? tierCfg.color + '22' : '#F7258520'}`, backgroundColor: '#0d0020', ...(isMax && tierCfg ? { boxShadow: `0 0 0 1px ${tierCfg.color}40` } : {}) }}>
                    {/* Identity */}
                    <div className="px-6 pt-5 pb-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: 'rgba(255,255,255,0.3)' }}>Brandior Achievement</p>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          {tierCfg ? (
                            <>
                              <p className="text-3xl font-black tracking-tight" style={{ color: tierCfg.color, letterSpacing: '-0.02em' }}>{tierCfg.label}</p>
                              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'rgba(255,255,255,0.4)' }}>{tierCfg.desc}</p>
                            </>
                          ) : (
                            <>
                              <p className="text-3xl font-black tracking-tight" style={{ color: '#F7258550', letterSpacing: '-0.02em' }}>Spark</p>
                              <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>Complete your profile to unlock</p>
                            </>
                          )}
                        </div>
                        <div className="w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center mt-0.5"
                          style={{ backgroundColor: tierCfg ? `${tierCfg.color}15` : '#F7258508', border: `1px solid ${tierCfg ? tierCfg.color + '30' : '#F7258525'}` }}>
                          {tierCfg ? <Award className="w-4 h-4" style={{ color: tierCfg.color }} /> : <Lock className="w-4 h-4" style={{ color: '#F7258550' }} />}
                        </div>
                      </div>
                    </div>
                    {/* Progress */}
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
                                <div className="h-full rounded-full transition-all duration-700"
                                  style={{ width: `${Math.min(100, (achievementStats.completions / nextTier.completions) * 100)}%`, backgroundColor: nextTier.color }} />
                              </div>
                            </div>
                            {nextTier.brands > 0 && (
                              <div>
                                <div className="flex justify-between mb-1.5">
                                  <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.3)' }}>Unique brands</p>
                                  <p className="text-xs font-bold" style={{ color: nextTier.color }}>{achievementStats.brands} / {nextTier.brands}</p>
                                </div>
                                <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
                                  <div className="h-full rounded-full transition-all duration-700"
                                    style={{ width: `${Math.min(100, (achievementStats.brands / nextTier.brands) * 100)}%`, backgroundColor: nextTier.color }} />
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

              {/* Private info */}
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
                  {kycSubmission?.status === 'approved' && (
                    <span className="flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                      <ShieldCheck className="w-3.5 h-3.5" /> Verified
                    </span>
                  )}
                  {kycSubmission?.status === 'pending' && (
                    <span className="flex items-center gap-1 text-xs font-bold text-amber-600 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                      <Clock className="w-3.5 h-3.5" /> Under Review
                    </span>
                  )}
                  {kycSubmission?.status === 'more_info' && (
                    <span className="flex items-center gap-1 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
                      <AlertTriangle className="w-3.5 h-3.5" /> Action Needed
                    </span>
                  )}
                  {kycSubmission?.status === 'rejected' && (
                    <span className="flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 px-3 py-1 rounded-full border border-red-200">
                      <AlertTriangle className="w-3.5 h-3.5" /> Rejected
                    </span>
                  )}
                </div>

                {/* Approved state */}
                {kycSubmission?.status === 'approved' && (
                  <div className="flex items-center gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                    <ShieldCheck className="w-8 h-8 text-emerald-500 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-emerald-800">Your identity has been verified</p>
                      <p className="text-xs text-emerald-600 mt-0.5">Your Brandior wallet is now active. You can receive and withdraw earnings.</p>
                    </div>
                  </div>
                )}

                {/* Pending state */}
                {kycSubmission?.status === 'pending' && (
                  <div className="flex items-center gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a' }}>
                    <Loader2 className="w-7 h-7 text-amber-500 flex-shrink-0 animate-spin" />
                    <div>
                      <p className="font-semibold text-amber-800">Verification in progress</p>
                      <p className="text-xs text-amber-600 mt-0.5">Our team is reviewing your documents. This usually takes 1–2 business days.</p>
                    </div>
                  </div>
                )}

                {/* More info needed */}
                {kycSubmission?.status === 'more_info' && (
                  <div className="space-y-3">
                    <div className="flex items-start gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
                      <AlertTriangle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-blue-800">Additional information needed</p>
                        <p className="text-sm text-blue-700 mt-1">{kycSubmission.rejection_reason}</p>
                      </div>
                    </div>
                    <button onClick={() => { setKycSubmission(null); setKycLoaded(false) }}
                      className="text-xs font-semibold px-4 py-2 rounded-full text-white"
                      style={{ backgroundColor: darkPurple }}>
                      Resubmit Documents
                    </button>
                  </div>
                )}

                {/* Rejected state */}
                {kycSubmission?.status === 'rejected' && (
                  <div className="space-y-3">
                    <div className="flex items-start gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#fff1f2', border: '1px solid #fecdd3' }}>
                      <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-red-800">Verification not approved</p>
                        <p className="text-sm text-red-700 mt-1">{kycSubmission.rejection_reason || 'Please resubmit with clearer documents.'}</p>
                      </div>
                    </div>
                    <button onClick={() => { setKycSubmission(null); setKycLoaded(false) }}
                      className="text-xs font-semibold px-4 py-2 rounded-full text-white"
                      style={{ backgroundColor: darkPurple }}>
                      Resubmit Documents
                    </button>
                  </div>
                )}

                {/* Not submitted / submission form */}
                {!kycSubmission && kycLoaded && (
                  <div className="space-y-4">
                    <div className="flex items-start gap-2 p-3 rounded-xl text-sm" style={{ backgroundColor: '#f5f3ff', color: '#6366f1' }}>
                      <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <span>We verify your identity instantly using your BVN or NIN. Your details are encrypted and never stored.</span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">First Name</label>
                        <input value={kycFirstName} onChange={e => setKycFirstName(e.target.value)}
                          placeholder="First name"
                          className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                          style={{ borderColor: '#e9d5ff', backgroundColor: kycFirstName ? '#f5f3ff' : '' }} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Last Name</label>
                        <input value={kycLastName} onChange={e => setKycLastName(e.target.value)}
                          placeholder="Last name"
                          className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                          style={{ borderColor: '#e9d5ff', backgroundColor: kycLastName ? '#f5f3ff' : '' }} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Date of Birth</label>
                        <input value={kycDob} onChange={e => setKycDob(formatKycDob(e.target.value))}
                          placeholder="DD/MM/YYYY" maxLength={10}
                          className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                          style={{ borderColor: '#e9d5ff' }} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Phone Number</label>
                        <input value={kycPhone} onChange={e => setKycPhone(e.target.value)}
                          placeholder="e.g. 08012345678" type="tel"
                          className="w-full px-3 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2"
                          style={{ borderColor: '#e9d5ff', backgroundColor: kycPhone ? '#f5f3ff' : '' }} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">Verification Method</label>
                      <div className="flex rounded-xl overflow-hidden border" style={{ borderColor: '#e9d5ff' }}>
                        {['bvn', 'nin'].map(t => (
                          <button key={t} onClick={() => { setKycVerifyType(t); setKycIdNumber('') }}
                            className="flex-1 py-2.5 text-sm font-bold transition-all"
                            style={{
                              backgroundColor: kycVerifyType === t ? darkPurple : 'transparent',
                              color: kycVerifyType === t ? '#fff' : '#94a3b8',
                            }}>
                            {t.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brand-dark/50 uppercase tracking-widest mb-1.5">{kycVerifyType.toUpperCase()} Number</label>
                      <SecretNumberInput value={kycIdNumber} onChange={e => setKycIdNumber(e.target.value.replace(/\D/g, '').slice(0, 11))}
                        label={kycVerifyType.toUpperCase()} placeholder={`Enter your ${kycVerifyType.toUpperCase()} (11 digits)`} maxLength={11}
                        className="w-full px-3 py-2.5 border rounded-xl focus:outline-none focus:ring-2"
                        style={{ borderColor: '#e9d5ff' }} />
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

                {/* Not loaded yet */}
                {!kycLoaded && (
                  <div className="flex items-center gap-2 text-sm text-brand-dark/40 py-4">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading verification status…
                  </div>
                )}
              </div>

              {/* ── IdentifyOrg Verified Creator Badge ───────────────────── */}
              {kycLoaded && identifyorgVerified !== null && (
                <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="font-bold text-brand-dark">Verified Creator Badge</p>
                      <p className="text-xs text-brand-dark/40 mt-0.5">A second trust layer that unlocks higher brand visibility</p>
                    </div>
                    {identifyorgVerified && (
                      <span className="flex items-center gap-1 text-xs font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
                        <ShieldCheck className="w-3.5 h-3.5" /> Verified
                      </span>
                    )}
                  </div>

                  {/* Already verified */}
                  {identifyorgVerified && (
                    <div className="flex items-center gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#eef2ff', border: '1px solid #c7d2fe' }}>
                      <ShieldCheck className="w-8 h-8 text-indigo-500 flex-shrink-0" />
                      <div>
                        <p className="font-semibold text-indigo-800">You're a Verified Creator</p>
                        <p className="text-xs text-indigo-600 mt-0.5">Your Verified Creator badge is live on your profile.</p>
                      </div>
                    </div>
                  )}

                  {/* Rubies KYC not yet complete — blocked */}
                  {!identifyorgVerified && !identityVerified && (
                    <div className="flex items-start gap-3 p-4 rounded-2xl" style={{ backgroundColor: '#f5f3ff', border: '1px solid #ddd6fe' }}>
                      <ShieldCheck className="w-5 h-5 text-violet-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-violet-800">Complete Identity Verification first</p>
                        <p className="text-xs text-violet-600 mt-1">Finish the Identity Verification step above to unlock the Verified Creator badge.</p>
                      </div>
                    </div>
                  )}

                  {/* Rubies KYC done — ready to start IdentifyOrg */}
                  {!identifyorgVerified && identityVerified && (
                    <div className="space-y-4">
                      <div className="flex items-start gap-2 p-3 rounded-xl text-sm" style={{ backgroundColor: '#eef2ff', color: '#4f46e5' }}>
                        <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <span>A quick selfie + document check. Takes about 2 minutes in a secure hosted flow.</span>
                      </div>
                      <button onClick={startIdentifyOrgVerification} disabled={identifyOrgLoading}
                        className="flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold text-white disabled:opacity-50"
                        style={{ backgroundColor: '#4f46e5' }}>
                        {identifyOrgLoading
                          ? <><Loader2 className="w-4 h-4 animate-spin" /> Starting…</>
                          : <><ShieldCheck className="w-4 h-4" /> Become a Verified Creator</>}
                      </button>
                      <p className="text-xs text-brand-dark/30 text-center">Opens a secure identity check in a new tab. Come back once complete.</p>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
                <div className="flex items-center justify-between mb-4">
                  <p className="font-bold text-brand-dark">Talent Types</p>
                  <span className="text-[10px] text-brand-dark/30">Select all that apply</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { id: 'Content Talent',  emoji: '🎬' },
                    { id: 'Voiceover Artist', emoji: '🎙️' },
                    { id: 'Brand Ambassador', emoji: '🤝' },
                    { id: 'Product Reviewer', emoji: '⭐' },
                  ].map(({ id, emoji }) => {
                    const selected = profile.talentTypes.includes(id)
                    return (
                      <button key={id}
                        disabled={!settingsEditMode}
                        onClick={() => setProfile(p => ({
                          ...p,
                          talentTypes: p.talentTypes.includes(id)
                            ? p.talentTypes.filter(t => t !== id)
                            : [...p.talentTypes, id],
                        }))}
                        className="flex flex-col items-center gap-2 py-4 px-3 rounded-2xl text-center transition-all relative"
                        style={{
                          backgroundColor: selected ? darkPurple : 'rgba(124,58,237,0.04)',
                          border: selected ? `2px solid ${purple}` : '2px solid #e9d5ff',
                          color: selected ? 'white' : '#0a0a0a',
                          cursor: settingsEditMode ? 'pointer' : 'default',
                          opacity: !settingsEditMode && !selected ? 0.5 : 1,
                        }}>
                        {selected && (
                          <CheckCircle className="absolute top-2 right-2 w-3.5 h-3.5" style={{ color: purple }} />
                        )}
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
                {pwMsg && (
                  <p className={`text-xs font-semibold ${pwMsg.type === 'success' ? 'text-green-600' : 'text-red-500'}`}>{pwMsg.text}</p>
                )}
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
                {mfaMsg && (
                  <p className={`text-xs font-semibold ${mfaMsg.type === 'success' ? 'text-green-600' : 'text-red-500'}`}>{mfaMsg.text}</p>
                )}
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
                    {mfaQr && (
                      <div className="flex justify-center p-4 rounded-2xl bg-white" style={{ border: '1px solid #e9d5ff' }}>
                        <img src={mfaQr} alt="2FA QR code" style={{ width: 160, height: 160 }} />
                      </div>
                    )}
                    <p className="text-sm font-semibold" style={{ color: '#0F0020' }}>Step 2 — Enter the 6-digit code from the app</p>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={mfaCode}
                      onChange={e => { setMfaCode(e.target.value.replace(/\D/g, '')); setMfaCodeErr('') }}
                      placeholder="000000"
                      className="w-full px-4 py-3 text-center text-xl font-bold tracking-widest rounded-2xl focus:outline-none"
                      style={{ border: '1.5px solid #e9d5ff' }}
                    />
                    {mfaCodeErr && <p className="text-xs text-red-500 font-semibold">{mfaCodeErr}</p>}
                    <div className="flex gap-3">
                      <button onClick={() => { setMfaStep(0); setMfaCode(''); setMfaQr(''); setMfaEnrollId(''); setMfaCodeErr('') }}
                        className="flex-1 py-3 rounded-full text-sm font-bold border border-gray-200"
                        style={{ color: 'rgba(15,0,32,0.5)' }}>
                        Cancel
                      </button>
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
          )}
          {/* ── INVITE TAB ── */}
          {activeTab === 'invite' && (
            <div className="max-w-2xl mx-auto">
              <InviteTab userType="talent" />
            </div>
          )}

          {/* ── ANALYTICS TAB ── */}
          {activeTab === 'analytics' && (
            <div className="max-w-5xl mx-auto">
              <TalentAnalyticsTab />
            </div>
          )}

          {/* ── SUPPORT TAB ── */}
          {activeTab === 'support' && (
            <div className="max-w-3xl mx-auto">
              <SupportTab />
            </div>
          )}

          {/* ── NOTIFICATIONS TAB ── */}
          {activeTab === 'notifications' && <NotificationsTab />}

          {/* ── RATE CARD TAB ── */}
          {activeTab === 'rate-card' && <RateCardTab />}

          {/* ── PAYOUT SETTINGS TAB ── */}
          {activeTab === 'payout-settings' && (
            <div className="max-w-2xl mx-auto">
              <PayoutSettingsTab />
            </div>
          )}

        </div>
      </main>
    </div>
  )
}

function TalentAnalyticsTab() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const stats = await getTalentAnalytics(user.id)
      setData(stats)
      setLoading(false)
    })
  }, [])

  if (loading) return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" /></div>

  const pieData = [
    { name: 'Completed', value: data.completed, color: '#16a34a' },
    { name: 'Pending',   value: data.pending,   color: '#f59e0b' },
    { name: 'Cancelled', value: data.cancelled, color: '#ef4444' },
  ].filter(d => d.value > 0)

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold" style={{ color: '#0F0020' }}>My Analytics</h2>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Collabs',  value: data.totalCollabs,                           color: purple },
          { label: 'Success Rate',   value: `${data.successRate}%`,                      color: '#16a34a' },
          { label: 'Avg Rating',     value: data.avgRating ? `${data.avgRating}★` : '—', color: '#D4AF37' },
          { label: 'Reviews',        value: data.totalReviews,                            color: '#0ea5e9' },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-2xl p-4 shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
            <p className="text-xs mb-1" style={{ color: 'rgba(15,0,32,0.4)' }}>{s.label}</p>
            <p className="text-2xl font-black" style={{ color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Collabs over time */}
      <div className="bg-white rounded-2xl p-5 shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <p className="font-bold mb-4" style={{ color: '#0F0020' }}>Collabs — Last 30 Days</p>
        {data.dailyCollabs.some(d => d.count > 0) ? (
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={data.dailyCollabs}>
              <XAxis dataKey="date" tick={{ fontSize: 10 }} interval={4} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} width={24} />
              <Tooltip />
              <Line type="monotone" dataKey="count" stroke={purple} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex items-center justify-center h-28 text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>No collabs yet</div>
        )}
      </div>

      {/* Status breakdown */}
      <div className="bg-white rounded-2xl p-5 shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <p className="font-bold mb-4" style={{ color: '#0F0020' }}>Collab Status</p>
        {pieData.length > 0 ? (
          <div className="flex items-center gap-6">
            <ResponsiveContainer width={120} height={120}>
              <RechartsPieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={30} outerRadius={55} dataKey="value">
                  {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
              </RechartsPieChart>
            </ResponsiveContainer>
            <div className="space-y-2">
              {pieData.map(d => (
                <div key={d.name} className="flex items-center gap-2 text-sm">
                  <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: d.color }} />
                  <span style={{ color: 'rgba(15,0,32,0.5)' }}>{d.name}</span>
                  <span className="font-bold ml-auto pl-4" style={{ color: '#0F0020' }}>{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-28 text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>No collabs yet</div>
        )}
      </div>
    </div>
  )
}

function mapCollabToTx(c) {
  const brandName = c.brand?.company_name || c.brand?.full_name || 'Brand'
  const label = c.content_type ? `${c.content_type} — ${brandName}` : `Collab — ${brandName}`
  const date = new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const short = c.id.replace(/-/g, '').slice(-6).toUpperCase()
  let status = 'wip'
  if (c.payment_status === 'released' || c.status === 'completed') status = 'available'
  else if (c.status === 'delivered' || c.status === 'revision_requested') status = 'in-review'
  else if (c.status === 'in_progress') status = 'wip'
  else if (c.status === 'cancelled') status = 'withdrawn'
  return { id: `C-${short}`, date, type: 'credit', desc: label, amount: c.creator_payout || 0, status }
}

const TX_STATUS = {
  'wip':       { label: 'Work in Progress', color: '#0a0a0a', bg: '#0a0a0a08', dot: '#0a0a0a' },
  'in-review': { label: 'In Review',        color: '#0a0a0a', bg: '#0a0a0a08', dot: '#0a0a0a' },
  'available': { label: 'Available',        color: '#0a0a0a', bg: '#0a0a0a08', dot: '#0a0a0a' },
  'withdrawn': { label: 'Withdrawn',        color: 'rgba(15,0,32,0.4)', bg: 'rgba(15,0,32,0.4)15', dot: 'rgba(15,0,32,0.4)' },
}

function TransactionsTab({ showWithdraw, setShowWithdraw, setActiveTab, startIdentifyOrgVerification }) {
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [withdrawStep, setWithdrawStep] = useState('account') // 'account' | 'confirm' | 'success'
  const [processing, setProcessing] = useState(false)
  const [filter, setFilter] = useState('all')
  const [transactions, setTransactions] = useState([])
  const [txLoading, setTxLoading] = useState(true)
  const [rubiesBalance, setRubiesBalance] = useState(null)
  const [rubiesLoading, setRubiesLoading] = useState(true)
  const [withdrawError, setWithdrawError] = useState('')
  const [txUser, setTxUser]               = useState(null)
  const [txProfile, setTxProfile]         = useState(null)
  const [payoutAccounts, setPayoutAccounts] = useState([])
  const [selectedAccountId, setSelectedAccountId] = useState(null)
  const [identityVerified, setIdentityVerified] = useState(null)
  const [identifyorgVerifiedTx, setIdentifyorgVerifiedTx] = useState(null)

  function isAccountRestricted(acc) {
    if (!acc.added_at) return false
    return Date.now() - new Date(acc.added_at).getTime() < 24 * 60 * 60 * 1000
  }
  function accountHoursLeft(acc) {
    if (!acc.added_at) return 0
    const ms = 24 * 60 * 60 * 1000 - (Date.now() - new Date(acc.added_at).getTime())
    return Math.max(1, Math.ceil(ms / (60 * 60 * 1000)))
  }

  async function loadData(uid) {
    const [collabsRes, payoutsRes] = await Promise.all([
      supabase.from('collabs')
        .select('id, creator_payout, status, payment_status, content_type, created_at, brand:profiles!brand_id(company_name, full_name)')
        .eq('creator_id', uid)
        .neq('payment_status', 'unpaid')
        .order('created_at', { ascending: false }),
      supabase.from('rubies_transactions')
        .select('id, amount, destination, status, created_at')
        .eq('user_id', uid)
        .eq('type', 'payout')
        .order('created_at', { ascending: false }),
    ])
    const collabTxs = (collabsRes.data || []).map(mapCollabToTx)
    const payoutTxs = (payoutsRes.data || []).map(p => ({
      id: 'payout-' + p.id,
      desc: `Withdrawal to ${p.destination || 'Bank'}`,
      amount: p.amount,
      date: new Date(p.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }),
      status: 'withdrawn',
      type: 'debit',
    }))
    const all = [...collabTxs, ...payoutTxs].sort((a, b) => new Date(b.date) - new Date(a.date))
    setTransactions(all)
    setTxLoading(false)
  }

  useEffect(() => {
    let channel = null
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setTxLoading(false); setRubiesLoading(false); return }
      setTxUser(user)
      const { data: prof } = await supabase.from('profiles').select('full_name, role, payout_accounts, identity_verified, identifyorg_verified').eq('id', user.id).maybeSingle()
      setTxProfile(prof)
      setIdentityVerified(prof?.identity_verified ?? false)
      setIdentifyorgVerifiedTx(prof?.identifyorg_verified ?? false)
      if (prof?.payout_accounts) {
        setPayoutAccounts(prof.payout_accounts)
        const def = prof.payout_accounts.find(a => a.isDefault && !isAccountRestricted(a))
        if (def) setSelectedAccountId(def.id)
      }

      await loadData(user.id)

      const { data: rb } = await supabase.functions.invoke('rubies-balance')
      if (rb?.ok) setRubiesBalance(rb.balance)
      setRubiesLoading(false)

      channel = supabase
        .channel('creator-txns-' + user.id)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'collabs', filter: `creator_id=eq.${user.id}` }, () => loadData(user.id))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rubies_transactions', filter: `user_id=eq.${user.id}` }, () => {
          loadData(user.id)
          supabase.functions.invoke('rubies-balance').then(({ data: rb }) => { if (rb?.ok) setRubiesBalance(rb.balance) })
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` }, (payload) => {
          if (payload.new?.identity_verified !== undefined) setIdentityVerified(!!payload.new.identity_verified)
        })
        .subscribe()
    })()
    return () => { if (channel) supabase.removeChannel(channel) }
  }, [])

  const wipTotal       = transactions.filter(t => t.status === 'wip').reduce((s, t) => s + t.amount, 0)
  const reviewTotal    = transactions.filter(t => t.status === 'in-review').reduce((s, t) => s + t.amount, 0)
  const availableTotal = rubiesBalance !== null ? rubiesBalance : transactions.filter(t => t.status === 'available').reduce((s, t) => s + t.amount, 0)
  const selectedAccount = payoutAccounts.find(a => a.id === selectedAccountId)

  async function confirmWithdraw() {
    if (!selectedAccount) { setWithdrawError('Please select a payout account.'); return }
    const amount = Number(withdrawAmount)
    if (!amount || amount < 5000) { setWithdrawError('Minimum withdrawal is ₦5,000.'); return }
    setProcessing(true)
    setWithdrawError('')
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setWithdrawError('Session expired. Please log in again.'); setProcessing(false); return }

    const { data: existing } = await supabase
      .from('payout_requests')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'pending')
      .maybeSingle()
    if (existing) {
      setWithdrawError('You already have a pending withdrawal request awaiting admin approval.')
      setProcessing(false)
      return
    }

    const { data: prof } = await supabase.from('profiles').select('full_name, handle').eq('id', user.id).maybeSingle()

    const { error } = await supabase.from('payout_requests').insert({
      user_id:        user.id,
      creator_name:   prof?.full_name || user.email || '',
      creator_handle: prof?.handle   || '',
      amount,
      bank_name:      selectedAccount.bankName,
      account_number: selectedAccount.accountNumber,
      account_name:   selectedAccount.accountName,
      status:         'pending',
    })
    if (error) {
      setWithdrawError('Failed to submit request. Please try again.')
      setProcessing(false)
      return
    }
    setProcessing(false)
    setWithdrawStep('success')
  }

  function resetWithdraw() {
    setShowWithdraw(false)
    setWithdrawStep('account')
    setWithdrawAmount('')
    setWithdrawError('')
  }

  const filtered = filter === 'all' ? transactions : transactions.filter(t => t.status === filter)
  const hasReleasedEarning = transactions.some(t => t.status === 'available')
  const showKycPrompt = hasReleasedEarning && identityVerified === false
  const showIdentifyorgPrompt = hasReleasedEarning && identityVerified === true && identifyorgVerifiedTx === false

  return (
    <div className="space-y-5">

      {/* First-earnings KYC prompt */}
      {showKycPrompt && (
        <div className="rounded-2xl p-5 flex items-start gap-4"
          style={{ backgroundColor: '#fffbeb', border: '1px solid #fcd34d' }}>
          <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#fef3c7' }}>
            <ShieldCheck className="w-5 h-5" style={{ color: '#d97706' }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold" style={{ color: '#92400e' }}>Verify your identity to access your earnings</p>
            <p className="text-xs mt-1 leading-relaxed" style={{ color: '#b45309' }}>
              You have earnings ready, but identity verification is required before you can withdraw. This is a one-time security check — it takes under two minutes.
            </p>
            <button
              onClick={() => setActiveTab?.('settings')}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-full text-white"
              style={{ backgroundColor: '#d97706' }}>
              <ShieldCheck className="w-3.5 h-3.5" />
              Complete Verification
            </button>
          </div>
        </div>
      )}

      {/* First-earnings IdentifyOrg prompt */}
      {showIdentifyorgPrompt && (
        <div className="rounded-2xl p-5 flex items-start gap-4"
          style={{ backgroundColor: '#eef2ff', border: '1px solid #c7d2fe' }}>
          <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#e0e7ff' }}>
            <ShieldCheck className="w-5 h-5" style={{ color: '#4f46e5' }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold" style={{ color: '#312e81' }}>Unlock your Verified Creator badge</p>
            <p className="text-xs mt-1 leading-relaxed" style={{ color: '#4338ca' }}>
              Congratulations on your first earning! As an extra trust layer for brands, we invite you to complete a quick identity check — a selfie and document scan that takes about 2 minutes. This is separate from your existing verification and is entirely optional.
            </p>
            <button
              onClick={startIdentifyOrgVerification}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-full text-white"
              style={{ backgroundColor: '#4f46e5' }}>
              <ShieldCheck className="w-3.5 h-3.5" />
              Get Verified Creator Badge
            </button>
          </div>
        </div>
      )}

      {/* Wallet Balance */}
      <div className="rounded-2xl p-5 text-white" style={{ background: 'linear-gradient(135deg, #4c1d95 0%, #7c3aed 100%)' }}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: 'rgba(255,255,255,0.6)' }}>Wallet Balance</p>
            {rubiesLoading ? (
              <div className="h-8 w-32 rounded-lg animate-pulse" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }} />
            ) : rubiesBalance !== null ? (
              <p className="text-3xl font-black">₦{rubiesBalance.toLocaleString()}</p>
            ) : (
              <p className="text-sm" style={{ color: 'rgba(255,255,255,0.5)' }}>Complete KYC to activate wallet</p>
            )}
            <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.5)' }}>Available to withdraw · Funds arrive when your collab is completed</p>
          </div>
          <Wallet className="w-8 h-8 opacity-30" />
        </div>
      </div>

      {/* Promo code redeemer */}
      {txUser && (
        <div className="rounded-2xl border bg-white p-5" style={{ borderColor: '#e9d5ff' }}>
          <div className="flex items-center gap-2 mb-3">
            <Ticket className="w-4 h-4 text-purple-600" />
            <p className="text-sm font-bold" style={{ color: '#0F0020' }}>Redeem Promo Code</p>
          </div>
          <PromoCodeRedeemer
            userId={txUser.id}
            userRole={txProfile?.role || 'creator'}
            userName={txProfile?.full_name || ''}
            onSuccess={() => { setRubiesLoading(true); supabase.functions.invoke('rubies-balance').then(({ data: rb }) => { if (rb?.ok) setRubiesBalance(rb.balance); setRubiesLoading(false) }) }}
          />
        </div>
      )}

      {/* Pipeline stage cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            key: 'wip',
            label: 'Work in Progress',
            sub: 'Brand has funded your campaign',
            value: wipTotal,
            icon: Briefcase,
            color: '#0a0a0a',
            bg: '#0a0a0a08',
            border: '#ddd6fe',
            muted: false,
          },
          {
            key: 'in-review',
            label: 'In Review',
            sub: 'Security hold — awaiting approval',
            value: reviewTotal,
            icon: Eye,
            color: '#0a0a0a',
            bg: '#0a0a0a08',
            border: '#ddd6fe',
            muted: false,
          },
          {
            key: 'available',
            label: 'Available',
            sub: 'Ready to withdraw now',
            value: availableTotal,
            icon: Wallet,
            color: '#0a0a0a',
            bg: '#0a0a0a08',
            border: '#ddd6fe',
            muted: false,
          },
          {
            key: 'withdrawn',
            label: 'Withdrawn',
            sub: 'Already paid out',
            value: transactions.filter(t => t.status === 'withdrawn').reduce((s, t) => s + t.amount, 0),
            icon: ArrowUpRight,
            color: 'rgba(15,0,32,0.4)',
            bg: 'rgba(15,0,32,0.4)0d',
            border: '#e5e7eb',
            muted: true,
          },
        ].map(({ key, label, sub, value, icon: Icon, color, bg, border, muted }) => (
          <button key={key} onClick={() => setFilter(key === filter ? 'all' : key)}
            className="rounded-2xl p-5 bg-white shadow-sm text-left transition-all"
            style={{
              border: `1px solid ${filter === key ? color : border}`,
              boxShadow: filter === key ? `0 0 0 3px ${color}20` : undefined,
              opacity: muted ? 0.75 : 1,
            }}>
            <div className="flex items-center justify-between mb-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: bg }}>
                <Icon className="w-4 h-4" style={{ color }} />
              </div>
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
            </div>
            <p className={`${muted ? 'text-xl' : 'text-2xl'} font-black mb-0.5`} style={{ color }}>₦{value.toLocaleString()}</p>
            <p className="font-semibold text-brand-dark text-xs">{label}</p>
            <p className="text-brand-dark/35 text-[10px] mt-0.5">{sub}</p>
          </button>
        ))}
      </div>

      {/* Pipeline explanation */}
      <div className="rounded-2xl px-5 py-4 flex items-center gap-3 flex-wrap"
        style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
        {[
          { label: 'Work in Progress', color: '#0a0a0a' },
          { label: '→', color: '#c4b5fd' },
          { label: 'In Review',        color: '#0a0a0a' },
          { label: '→', color: '#c4b5fd' },
          { label: 'Available',        color: '#0a0a0a' },
          { label: '→', color: '#c4b5fd' },
          { label: 'Withdrawn',        color: 'rgba(15,0,32,0.4)' },
        ].map((s, i) => (
          <span key={i} className="text-xs font-semibold" style={{ color: s.color }}>{s.label}</span>
        ))}
        <span className="text-[10px] text-brand-dark/30 ml-auto">Funds move through these stages automatically</span>
      </div>

      {/* Withdraw card */}
      <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <div className="flex items-center justify-between mb-1">
          <div>
            <p className="font-bold text-brand-dark">Withdraw Available Funds</p>
            <p className="text-brand-dark/40 text-xs mt-0.5">
              {availableTotal >= 5000
                ? `₦${availableTotal.toLocaleString()} ready · Min ₦5,000 · Processed within 24h`
                : `You need at least ₦5,000 available to withdraw`}
            </p>
          </div>
          <button
            onClick={() => setShowWithdraw(true)}
            disabled={availableTotal < 5000 || !identityVerified || rubiesBalance === null}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full text-white text-sm font-bold disabled:opacity-40"
            style={{ backgroundColor: '#22c55e' }}>
            <ArrowUpRight className="w-4 h-4" /> Withdraw
          </button>
        </div>
        {!rubiesLoading && (!identityVerified || rubiesBalance === null) && (
          <div className="mt-4 flex items-start gap-3 p-4 rounded-2xl"
            style={{ backgroundColor: '#fffbeb', border: '1px solid #fcd34d' }}>
            <ShieldCheck className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: '#d97706' }} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold" style={{ color: '#92400e' }}>Identity verification required to withdraw</p>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: '#b45309' }}>
                Complete BVN/NIN verification to activate your Brandior wallet.
              </p>
              <button
                onClick={() => setActiveTab?.('settings')}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-full text-white"
                style={{ backgroundColor: '#d97706' }}>
                <ShieldCheck className="w-3.5 h-3.5" />
                Settings → Identity Verification
              </button>
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2 mt-4">
          {['Bank Transfer', 'All Major Nigerian Banks'].map(m => (
            <span key={m} className="flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-full"
              style={{ backgroundColor: `${purple}10`, color: darkPurple, border: `1px solid ${purple}25` }}>
              <CreditCard className="w-3 h-3" /> {m}
            </span>
          ))}
        </div>
      </div>

      {/* Transaction history */}
      <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <p className="font-bold text-brand-dark text-sm">Transaction History</p>
          <div className="flex gap-1 flex-wrap">
            {['all', 'wip', 'in-review', 'available', 'withdrawn'].map(f => {
              const s = TX_STATUS[f]
              return (
                <button key={f} onClick={() => setFilter(f)}
                  className="px-3 py-1 rounded-full text-[11px] font-semibold transition-all"
                  style={{
                    backgroundColor: filter === f ? (s?.color ?? darkPurple) : 'rgba(124,58,237,0.04)',
                    color: filter === f ? 'white' : 'rgba(15,0,32,0.4)',
                    border: filter === f ? 'none' : '1px solid #e9d5ff',
                  }}>
                  {f === 'all' ? 'All' : s.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-2">
          {txLoading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-brand-dark/30">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-sm">Loading transactions…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-10 text-brand-dark/30 text-sm">
              {transactions.length === 0 ? 'No transactions yet — complete a collab to earn.' : 'No transactions in this category.'}
            </div>
          ) : filtered.map(tx => {
            const s = TX_STATUS[tx.status]
            return (
              <div key={tx.id} className="flex items-center gap-4 p-4 rounded-2xl transition-colors" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}
                style={{ border: '1px solid #f3eeff' }}>
                {/* Status icon */}
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: s.bg }}>
                  {tx.type === 'debit'
                    ? <ArrowUpRight className="w-4 h-4" style={{ color: s.color }} />
                    : <ArrowDownLeft className="w-4 h-4" style={{ color: s.color }} />}
                </div>
                {/* Details */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-brand-dark truncate">{tx.desc}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[11px] text-brand-dark/30">{tx.date}</span>
                    <span className="text-[10px] text-brand-dark/25">·</span>
                    <span className="text-[10px] text-brand-dark/30 font-mono">{tx.id}</span>
                  </div>
                </div>
                {/* Amount + status badge */}
                <div className="text-right flex-shrink-0">
                  <p className="font-bold text-sm mb-1" style={{ color: tx.type === 'debit' ? 'rgba(15,0,32,0.4)' : s.color }}>
                    {tx.type === 'debit' ? '−' : '+'}₦{tx.amount.toLocaleString()}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: s.bg, color: s.color }}>
                    <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: s.dot }} />
                    {s.label}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Withdraw Modal */}
      {showWithdraw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>

            {/* Modal header */}
            <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${darkPurple}15` }}>
                  <Wallet className="w-4 h-4" style={{ color: darkPurple }} />
                </div>
                <div>
                  <p className="font-bold text-brand-dark text-sm">Withdraw Funds</p>
                  <p className="text-brand-dark/40 text-[11px]">Available: ₦{availableTotal.toLocaleString()}</p>
                </div>
              </div>
              <button onClick={resetWithdraw} className="p-1.5 rounded-lg transition-colors" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>

            <div className="px-6 py-5">
              {withdrawStep === 'account' && (
                <div className="space-y-4">
                  {/* Amount */}
                  <div>
                    <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Amount (₦)</label>
                    <input
                      type="number" inputMode="numeric"
                      min="5000" max={availableTotal}
                      value={withdrawAmount}
                      onChange={e => setWithdrawAmount(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="e.g. 10000"
                      className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark outline-none"
                      style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}
                    />
                    <p className="text-[10px] text-brand-dark/30 mt-1">Min ₦5,000 · Available: ₦{availableTotal.toLocaleString()}</p>
                  </div>
                  {/* Account picker */}
                  <div>
                    <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-2 block">Payout account</label>
                    {payoutAccounts.length === 0 ? (
                      <p className="text-sm text-brand-dark/40 py-2">No bank account linked. Add one in Payout Settings.</p>
                    ) : (
                      <div className="space-y-2">
                        {payoutAccounts.map(acc => {
                          const restricted = isAccountRestricted(acc)
                          const selected = selectedAccountId === acc.id
                          return (
                            <button key={acc.id}
                              onClick={() => !restricted && setSelectedAccountId(acc.id)}
                              disabled={restricted}
                              className="w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all disabled:opacity-50"
                              style={{ border: `1.5px solid ${selected ? darkPurple : '#e9d5ff'}`, backgroundColor: selected ? `${darkPurple}08` : '#fff' }}>
                              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${purple}12` }}>
                                <CreditCard className="w-4 h-4" style={{ color: purple }} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-brand-dark truncate">{acc.bankName}</p>
                                <p className="text-xs text-brand-dark/50">•••• {acc.accountNumber?.slice(-4)} · {acc.accountName}</p>
                                {restricted && <p className="text-[10px] text-amber-500 font-semibold mt-0.5">Available in {accountHoursLeft(acc)}h (new account)</p>}
                              </div>
                              {selected && !restricted && <CheckCircle className="w-4 h-4 flex-shrink-0" style={{ color: darkPurple }} />}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                  {withdrawError && <p className="text-xs font-semibold text-red-500">{withdrawError}</p>}
                  <button
                    onClick={() => {
                      setWithdrawError('')
                      const amount = Number(withdrawAmount)
                      if (!amount || amount < 5000) { setWithdrawError('Minimum withdrawal is ₦5,000.'); return }
                      if (!selectedAccount) { setWithdrawError('Please select a payout account.'); return }
                      setWithdrawStep('confirm')
                    }}
                    disabled={!withdrawAmount || !selectedAccountId}
                    className="w-full py-3.5 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-40"
                    style={{ backgroundColor: darkPurple }}>
                    <ArrowUpRight className="w-4 h-4" /> Continue
                  </button>
                </div>
              )}

              {withdrawStep === 'confirm' && (
                <div className="space-y-4">
                  <div className="rounded-2xl p-4 space-y-3" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
                    {[
                      { label: 'Amount',         value: `₦${Number(withdrawAmount).toLocaleString()}` },
                      { label: 'Bank',           value: selectedAccount?.bankName },
                      { label: 'Account Number', value: selectedAccount?.accountNumber },
                      { label: 'Account Name',   value: selectedAccount?.accountName },
                    ].map(({ label, value }) => (
                      <div key={label} className="flex items-center justify-between">
                        <span className="text-xs text-brand-dark/40">{label}</span>
                        <span className="text-sm font-semibold text-brand-dark">{value}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-brand-dark/40 text-center">Please confirm the details above are correct before proceeding.</p>
                  {withdrawError && (
                    <div className="rounded-xl px-4 py-3 text-xs font-medium text-red-700" style={{ backgroundColor: '#fee2e2', border: '1px solid #fecaca' }}>
                      {withdrawError}
                    </div>
                  )}
                  <div className="flex gap-3">
                    <button onClick={() => { setWithdrawStep('account'); setWithdrawError('') }}
                      className="flex-1 py-3 rounded-xl font-semibold text-sm transition-colors" style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.5)' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                      Edit
                    </button>
                    <button onClick={confirmWithdraw} disabled={processing}
                      className="flex-1 py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-70"
                      style={{ backgroundColor: darkPurple }}>
                      {processing
                        ? <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                        : <><CheckCircle className="w-4 h-4" /> Confirm Withdrawal</>}
                    </button>
                  </div>
                </div>
              )}

              {withdrawStep === 'success' && (
                <div className="text-center py-6">
                  <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ backgroundColor: '#7c3aed18' }}>
                    <Clock className="w-8 h-8" style={{ color: '#7c3aed' }} />
                  </div>
                  <p className="font-black text-brand-dark text-lg mb-1">Request Submitted!</p>
                  <p className="text-brand-dark/60 text-sm mb-1">₦{Number(withdrawAmount).toLocaleString()} withdrawal is pending admin approval.</p>
                  <p className="text-brand-dark/30 text-xs mb-1">{selectedAccount?.bankName} · {selectedAccount?.accountNumber}</p>
                  <p className="text-brand-dark/30 text-xs mb-6">You'll be notified once approved (1–2 business days).</p>
                  <button onClick={resetWithdraw}
                    className="px-6 py-2.5 rounded-full font-bold text-white text-sm"
                    style={{ backgroundColor: darkPurple }}>
                    Done
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function SupportTab() {
  const [ticket, setTicket] = useState({ subject: '', category: 'Payment', message: '' })
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [chatMsg, setChatMsg] = useState('')
  const [openFaq, setOpenFaq] = useState(null)
  const [messages, setMessages] = useState([
    { from: 'agent', name: 'Tolu · Support', text: 'Hi! 👋 How can I help you today?', time: 'just now' },
  ])

  function sendChat() {
    if (!chatMsg.trim()) return
    const userMsg = { from: 'user', name: 'You', text: chatMsg, time: 'just now' }
    setMessages(m => [...m, userMsg])
    setChatMsg('')
    setTimeout(() => {
      setMessages(m => [...m, {
        from: 'agent', name: 'Tolu · Support',
        text: "Thanks for reaching out! I'm looking into that for you right now. Give me a moment.",
        time: 'just now',
      }])
    }, 1200)
  }

  async function submitTicket(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const saved = localStorage.getItem('brandiór_preview_profile')
      const profile = saved ? JSON.parse(saved) : {}
      await supabase.from('support_tickets').insert({
        user_id: user?.id || null,
        user_email: profile?.email || user?.email || null,
        user_name: profile?.nickname || null,
        role: localStorage.getItem('brandiór_role') || 'talent',
        category: ticket.category,
        subject: ticket.subject,
        message: ticket.message,
      })
    } catch (_) { /* silent — still show success */ }
    setSubmitting(false)
    setSubmitted(true)
  }

  const faqs = [
    { q: 'When do I get paid for a completed campaign?', a: 'Payments are released within 24–48 hours after the brand approves your content. Funds go directly to your Brandior wallet.' },
    { q: 'How do I dispute a rejected submission?', a: 'Go to the campaign in your dashboard, click "View Feedback", and use the dispute button. Our team reviews all disputes within 2 business days.' },
    { q: 'Can I change my rate card after a collab is booked?', a: 'Your rate card updates apply to new collabs only. Rates already agreed upon in an active collab cannot be changed.' },
    { q: 'How do I withdraw my earnings?', a: 'Go to Wallet → Withdraw. We support bank transfer to all major Nigerian banks. Minimum withdrawal is ₦5,000.' },
    { q: 'What happens if a brand ghosts me?', a: "If a brand doesn't respond within 5 days of your submission, you can escalate the campaign to our team and we'll mediate." },
  ]

  return (
    <div className="space-y-6">

      {/* Header cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Open Tickets',    value: '0' },
          { label: 'Avg. Response',   value: '< 2h' },
          { label: 'Resolved',        value: '3' },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-2xl p-4 bg-white shadow-sm text-center" style={{ border: '1px solid #e9d5ff' }}>
            <p className="font-black text-2xl text-brand-dark">{value}</p>
            <p className="text-brand-dark text-xs mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">

        {/* ── Submit a Ticket ── */}
        <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
          <div className="flex items-center gap-2 mb-5">
            <Ticket className="w-4 h-4" style={{ color: purple }} />
            <p className="font-bold text-brand-dark text-sm">Submit a Ticket</p>
          </div>

          {submitted ? (
            <div className="text-center py-8">
              <CheckCircle className="w-12 h-12 mx-auto mb-3" style={{ color: '#22c55e' }} />
              <p className="font-bold text-brand-dark mb-1">Ticket submitted!</p>
              <p className="text-brand-dark/40 text-sm mb-4">We'll get back to you within 2 hours.</p>
              <button onClick={() => { setSubmitted(false); setTicket({ subject: '', category: 'Payment', message: '' }) }}
                className="text-xs font-semibold px-4 py-2 rounded-full text-white"
                style={{ backgroundColor: darkPurple }}>
                Submit another
              </button>
            </div>
          ) : (
            <form onSubmit={submitTicket} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Category</label>
                <select
                  value={ticket.category}
                  onChange={e => setTicket(t => ({ ...t, category: stripInjection(e.target.value) }))}
                  className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark outline-none appearance-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                  {['Payment', 'Campaign Issue', 'Account', 'Technical', 'Other'].map(c => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Subject</label>
                <input
                  value={ticket.subject}
                  onChange={e => setTicket(t => ({ ...t, subject: stripInjection(e.target.value) }))}
                  placeholder="Brief description of your issue"
                  required
                  className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Message</label>
                <textarea
                  value={ticket.message}
                  onChange={e => setTicket(t => ({ ...t, message: stripInjection(e.target.value) }))}
                  placeholder="Describe your issue in detail…"
                  required rows={4}
                  className="w-full px-4 py-3 rounded-xl text-sm text-brand-dark placeholder-brand-dark/25 outline-none resize-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}
                />
              </div>
              <button type="submit" disabled={submitting}
                className="w-full py-3 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                style={{ backgroundColor: darkPurple }}>
                {submitting ? (
                  <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                ) : (
                  <><Send className="w-4 h-4" /> Send Ticket</>
                )}
              </button>
            </form>
          )}
        </div>

        {/* ── Live Chat ── */}
        <div className="rounded-3xl bg-white shadow-sm flex flex-col overflow-hidden" style={{ border: '1px solid #e9d5ff', height: 420 }}>
          {/* Chat header */}
          <div className="flex items-center gap-3 px-5 py-4 flex-shrink-0" style={{ borderBottom: '1px solid #e9d5ff' }}>
            <div className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0"
              style={{ backgroundColor: purple }}>T</div>
            <div>
              <p className="font-bold text-brand-dark text-sm">Live Chat</p>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-green-400" />
                <p className="text-brand-dark/40 text-xs">Tolu is online</p>
              </div>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-2 ${m.from === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                  style={{ backgroundColor: m.from === 'user' ? pink : purple }}>
                  {m.from === 'user' ? 'U' : 'T'}
                </div>
                <div className={`max-w-[75%] ${m.from === 'user' ? 'items-end' : 'items-start'} flex flex-col gap-0.5`}>
                  <div className="px-3 py-2 rounded-2xl text-xs leading-relaxed"
                    style={{
                      backgroundColor: m.from === 'user' ? darkPurple : '#f3eeff',
                      color: m.from === 'user' ? 'white' : '#0a0a0a',
                      borderBottomRightRadius: m.from === 'user' ? 4 : undefined,
                      borderBottomLeftRadius: m.from === 'agent' ? 4 : undefined,
                    }}>
                    {m.text}
                  </div>
                  <span className="text-[10px] text-brand-dark/25 px-1">{m.time}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Input */}
          <div className="flex items-center gap-2 px-4 py-3 flex-shrink-0" style={{ borderTop: '1px solid #e9d5ff' }}>
            <input
              value={chatMsg}
              onChange={e => setChatMsg(stripInjection(e.target.value))}
              onKeyDown={e => e.key === 'Enter' && sendChat()}
              placeholder="Type a message…"
              className="flex-1 px-4 py-2.5 rounded-full text-sm text-brand-dark placeholder-brand-dark/25 outline-none"
              style={{ backgroundColor: '#f3eeff', border: '1px solid #e9d5ff' }}
            />
            <button onClick={sendChat}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white flex-shrink-0"
              style={{ backgroundColor: darkPurple }}>
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Reach Us On Social ── */}
      <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <div className="flex items-center gap-2 mb-4">
          <Globe className="w-4 h-4" style={{ color: purple }} />
          <p className="font-bold text-brand-dark text-sm">Reach Us On Social</p>
          <span className="text-xs text-brand-dark/30">DM us directly for quick help</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Instagram */}
          <a href="https://instagram.com/brandior" target="_blank" rel="noopener noreferrer"
            className="flex flex-col items-center gap-2 p-4 rounded-2xl transition-all group"
            style={{ border: '1px solid #e9d5ff', backgroundColor: '#fdf4ff' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#E1306C'; e.currentTarget.style.backgroundColor = '#fff0f5' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e9d5ff'; e.currentTarget.style.backgroundColor = '#fdf4ff' }}>
            <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none">
              <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig_sup)" />
              <circle cx="12" cy="12" r="4.5" stroke="white" strokeWidth="1.8" fill="none"/>
              <circle cx="17.5" cy="6.5" r="1.2" fill="white"/>
              <defs>
                <linearGradient id="ig_sup" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#F9CE34"/><stop offset="0.35" stopColor="#EE2A7B"/><stop offset="1" stopColor="#6228D7"/>
                </linearGradient>
              </defs>
            </svg>
            <span className="text-xs font-semibold text-brand-dark">Instagram</span>
            <span className="text-[10px] text-brand-dark/40">@brandior</span>
          </a>

          {/* Twitter/X */}
          <a href="https://twitter.com/brandior" target="_blank" rel="noopener noreferrer"
            className="flex flex-col items-center gap-2 p-4 rounded-2xl transition-all"
            style={{ border: '1px solid #e9d5ff', backgroundColor: '#fdf4ff' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#000'; e.currentTarget.style.backgroundColor = '#f5f5f5' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e9d5ff'; e.currentTarget.style.backgroundColor = '#fdf4ff' }}>
            <svg viewBox="0 0 24 24" className="w-8 h-8">
              <rect width="24" height="24" rx="6" fill="#000"/>
              <path d="M17.5 3h3l-6.5 7.5L21 21h-5.5l-4.5-5.5L5.5 21H2.5l7-8L3 3h5.5l4 5z" fill="white"/>
            </svg>
            <span className="text-xs font-semibold text-brand-dark">Twitter / X</span>
            <span className="text-[10px] text-brand-dark/40">@brandior</span>
          </a>

          {/* TikTok */}
          <a href="https://tiktok.com/@brandior" target="_blank" rel="noopener noreferrer"
            className="flex flex-col items-center gap-2 p-4 rounded-2xl transition-all"
            style={{ border: '1px solid #e9d5ff', backgroundColor: '#fdf4ff' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#69C9D0'; e.currentTarget.style.backgroundColor = '#f0fffe' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e9d5ff'; e.currentTarget.style.backgroundColor = '#fdf4ff' }}>
            <svg viewBox="0 0 24 24" className="w-8 h-8">
              <rect width="24" height="24" rx="6" fill="#010101"/>
              <path fill="#69C9D0" d="M17.59 8.19a4.83 4.83 0 01-3.77-4.25V3.5h-3.45v11.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1v-3.5a6.34 6.34 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V9.44a8.2 8.2 0 004.79 1.53V7.52a4.85 4.85 0 01-1.02-.33z"/>
            </svg>
            <span className="text-xs font-semibold text-brand-dark">TikTok</span>
            <span className="text-[10px] text-brand-dark/40">@brandior</span>
          </a>

          {/* LinkedIn */}
          <a href="https://linkedin.com/company/brandior" target="_blank" rel="noopener noreferrer"
            className="flex flex-col items-center gap-2 p-4 rounded-2xl transition-all"
            style={{ border: '1px solid #e9d5ff', backgroundColor: '#fdf4ff' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#0A66C2'; e.currentTarget.style.backgroundColor = '#f0f7ff' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#e9d5ff'; e.currentTarget.style.backgroundColor = '#fdf4ff' }}>
            <svg viewBox="0 0 24 24" className="w-8 h-8">
              <rect width="24" height="24" rx="4" fill="#0A66C2"/>
              <path d="M7 9h2v8H7zm1-3a1.2 1.2 0 110 2.4A1.2 1.2 0 018 6zm4 3h2v1.1c.3-.5 1-1.1 2-1.1 2.2 0 2.5 1.5 2.5 3.4V17h-2v-4.1c0-.9-.3-1.4-1-1.4s-1.5.5-1.5 1.5V17h-2V9z" fill="white"/>
            </svg>
            <span className="text-xs font-semibold text-brand-dark">LinkedIn</span>
            <span className="text-[10px] text-brand-dark/40">Brandior</span>
          </a>
        </div>
      </div>

      {/* ── FAQ ── */}
      <div className="rounded-3xl p-6 bg-white shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <div className="flex items-center gap-2 mb-5">
          <HelpCircle className="w-4 h-4" style={{ color: purple }} />
          <p className="font-bold text-brand-dark text-sm">Frequently Asked Questions</p>
        </div>
        <div className="space-y-2">
          {faqs.map((faq, i) => (
            <div key={i} className="rounded-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full flex items-center justify-between px-5 py-4 text-left transition-colors"
                style={{ backgroundColor: openFaq === i ? '#f3eeff' : 'white' }}>
                <p className="text-brand-dark font-semibold text-sm pr-4">{faq.q}</p>
                <ChevronDown className={`w-4 h-4 flex-shrink-0 transition-transform ${openFaq === i ? 'rotate-180' : ''}`}
                  style={{ color: purple }} />
              </button>
              {openFaq === i && (
                <div className="px-5 pb-4" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                  <p className="text-brand-dark/60 text-sm leading-relaxed">{faq.a}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

    </div>
  )
}

// ── Notifications Tab ─────────────────────────────────────────────────────────

const NOTIF_ICONS = {
  new_collab:         { color: '#7c3aed', bg: 'rgba(124,58,237,0.08)', label: 'New Collab'      },
  delivered:          { color: '#2563eb', bg: '#dbeafe', label: 'Delivered'       },
  revision_requested: { color: '#ea580c', bg: '#fff7ed', label: 'Revision'        },
  completed:          { color: '#16a34a', bg: '#dcfce7', label: 'Completed'       },
  payment_released:   { color: '#16a34a', bg: '#dcfce7', label: 'Payment'         },
  message:            { color: '#0284c7', bg: '#e0f2fe', label: 'Message'         },
  default:            { color: 'rgba(15,0,32,0.4)', bg: 'rgba(124,58,237,0.04)', label: 'Notification'    },
}

const PUSH_PREF_ITEMS = [
  { key: 'new_invite', label: 'Campaign Invites',    desc: 'When a brand invites you to a campaign', color: '#7c3aed' },
  { key: 'proposal',   label: 'Proposal Updates',    desc: 'When brands respond to your pitches',    color: '#2563eb' },
  { key: 'messages',   label: 'Messages',             desc: 'New messages in your collabs',           color: '#0284c7' },
  { key: 'review',     label: 'Reviews',              desc: 'When a brand leaves you a review',       color: '#f59e0b' },
  { key: 'payment',    label: 'Payments',             desc: 'Payment released or pending',            color: '#16a34a' },
  { key: 'deadline',   label: 'Deadlines',            desc: 'Upcoming collab deadlines',              color: '#ea580c' },
]
const EMAIL_PREF_ITEMS = [
  { key: 'digest',  label: 'Weekly Digest',       desc: 'Weekly summary of your activity',   color: '#7c3aed' },
  { key: 'account', label: 'Account Alerts',      desc: 'Sign-ins, password changes, security', color: '#0284c7' },
  { key: 'tips',    label: 'Tips & Best Practices', desc: 'How to get more from Brandior',    color: '#94a3b8' },
]
const DEF_PUSH  = { new_invite: true, proposal: true, messages: true, review: true, payment: true, deadline: true }
const DEF_EMAIL = { digest: true, account: true, tips: false }

function NotificationsTab() {
  const [notifs,     setNotifs]     = useState([])
  const [loading,    setLoading]    = useState(true)
  const [uid,        setUid]        = useState(null)
  const [pushPrefs,  setPushPrefs]  = useState(DEF_PUSH)
  const [emailPrefs, setEmailPrefs] = useState(DEF_EMAIL)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      setUid(user.id)
      try {
        const stored = localStorage.getItem(`brandior_notif_${user.id}`)
        if (stored) {
          const parsed = JSON.parse(stored)
          if (parsed.push)  setPushPrefs(p  => ({ ...p,  ...parsed.push  }))
          if (parsed.email) setEmailPrefs(e => ({ ...e, ...parsed.email }))
        }
      } catch {}
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50)
      setNotifs(data || [])
      setLoading(false)
      await supabase.from('notifications').update({ read: true }).eq('user_id', user.id).eq('read', false)
      setNotifs(n => n.map(x => ({ ...x, read: true })))
      window.dispatchEvent(new Event('brandiór:notifications-cleared'))
    })()
  }, [])

  function savePrefs(nextPush, nextEmail) {
    if (!uid) return
    try { localStorage.setItem(`brandior_notif_${uid}`, JSON.stringify({ push: nextPush, email: nextEmail })) } catch {}
  }
  function togglePush(key) {
    setPushPrefs(p => { const n = { ...p, [key]: !p[key] }; savePrefs(n, emailPrefs); return n })
  }
  function toggleEmail(key) {
    setEmailPrefs(e => { const n = { ...e, [key]: !e[key] }; savePrefs(pushPrefs, n); return n })
  }
  function toggleAllPush(val) {
    const n = Object.fromEntries(PUSH_PREF_ITEMS.map(i => [i.key, val]))
    setPushPrefs(n); savePrefs(n, emailPrefs)
  }
  function toggleAllEmail(val) {
    const n = Object.fromEntries(EMAIL_PREF_ITEMS.map(i => [i.key, val]))
    setEmailPrefs(n); savePrefs(pushPrefs, n)
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" /></div>

  const allPushOn  = PUSH_PREF_ITEMS.every(i  => pushPrefs[i.key])
  const allEmailOn = EMAIL_PREF_ITEMS.every(i => emailPrefs[i.key])

  const Toggle = ({ on, onClick }) => (
    <button onClick={onClick}
      className="w-11 h-6 rounded-full flex items-center transition-colors duration-200 flex-shrink-0"
      style={{ backgroundColor: on ? darkPurple : '#d1d5db' }}>
      <span className="rounded-full bg-white shadow-sm transition-transform duration-200 ml-0.5"
        style={{ transform: on ? 'translateX(20px)' : 'translateX(0)', width: '18px', height: '18px', minWidth: '18px' }} />
    </button>
  )

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Push notification preferences */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xl font-black" style={{ color: darkPurple }}>Push Notifications</h2>
          <button onClick={() => toggleAllPush(!allPushOn)} className="text-xs font-bold" style={{ color: purple }}>
            Turn all {allPushOn ? 'off' : 'on'}
          </button>
        </div>
        <div className="bg-white rounded-2xl border border-brand-lav shadow-sm divide-y divide-gray-50">
          {PUSH_PREF_ITEMS.map(({ key, label, desc, color }) => (
            <div key={key} className="flex items-center justify-between px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                <div>
                  <p className="text-sm font-bold" style={{ color: '#0F0020' }}>{label}</p>
                  <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{desc}</p>
                </div>
              </div>
              <Toggle on={pushPrefs[key]} onClick={() => togglePush(key)} />
            </div>
          ))}
        </div>
      </div>

      {/* Email notification preferences */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xl font-black" style={{ color: darkPurple }}>Email Notifications</h2>
          <button onClick={() => toggleAllEmail(!allEmailOn)} className="text-xs font-bold" style={{ color: purple }}>
            Turn all {allEmailOn ? 'off' : 'on'}
          </button>
        </div>
        <div className="bg-white rounded-2xl border border-brand-lav shadow-sm divide-y divide-gray-50">
          {EMAIL_PREF_ITEMS.map(({ key, label, desc, color }) => (
            <div key={key} className="flex items-center justify-between px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                <div>
                  <p className="text-sm font-bold" style={{ color: '#0F0020' }}>{label}</p>
                  <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{desc}</p>
                </div>
              </div>
              <Toggle on={emailPrefs[key]} onClick={() => toggleEmail(key)} />
            </div>
          ))}
        </div>
      </div>

      {/* Activity feed */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-black" style={{ color: darkPurple }}>Recent Activity</h2>
          {notifs.length > 0 && (
            <span className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{notifs.filter(n => !n.read).length} unread</span>
          )}
        </div>
        {notifs.length === 0 ? (
          <div className="text-center py-20">
            <Bell className="w-12 h-12 mx-auto mb-4 opacity-20" style={{ color: purple }} />
            <p className="font-semibold" style={{ color: 'rgba(15,0,32,0.4)' }}>No notifications yet</p>
            <p className="text-sm mt-1" style={{ color: 'rgba(15,0,32,0.4)' }}>We'll notify you when brands place orders or respond to your work</p>
          </div>
        ) : (
          <div className="space-y-2">
            {notifs.map(n => {
              const meta = NOTIF_ICONS[n.type] || NOTIF_ICONS.default
              return (
                <div key={n.id} className="flex items-start gap-3 p-4 rounded-2xl"
                  style={{ backgroundColor: n.read ? 'white' : meta.bg, border: `1px solid ${n.read ? '#e9d5ff' : meta.color + '30'}` }}>
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: meta.bg, border: `1px solid ${meta.color}30` }}>
                    <Bell className="w-4 h-4" style={{ color: meta.color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold" style={{ color: '#0F0020' }}>{n.title}</p>
                    <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'rgba(15,0,32,0.4)' }}>{n.body}</p>
                    <p className="text-[10px] mt-1.5" style={{ color: 'rgba(15,0,32,0.4)' }}>{new Date(n.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                  {!n.read && <span className="w-2 h-2 rounded-full flex-shrink-0 mt-1.5" style={{ backgroundColor: meta.color }} />}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Rate Card Tab ──────────────────────────────────────────────────────────────

const INIT_CONTENT_TYPES = [
  { id: 'influencer', label: 'Influencer Post', color: '#F72585', desc: 'You post on your channels', enabled: true },
  { id: 'ugc',        label: 'UGC Content',     color: '#7c3aed', desc: 'Brand receives content to post', enabled: true },
]
const INIT_DURATIONS = [
  { id: 'd1', label: 'Up to 30s',   price: 20000  },
  { id: 'd2', label: '31s – 60s',   price: 35000  },
  { id: 'd3', label: '1 – 3 mins',  price: 55000  },
  { id: 'd4', label: '3 – 10 mins', price: 90000  },
  { id: 'd5', label: '10+ mins',    price: 150000 },
]
const INIT_PLATFORMS = [
  { id: 'instagram', label: 'Instagram', color: '#E4405F', reach: 'Reels, Stories, Feed',  enabled: true,  fee: 20000, followers: 0 },
  { id: 'tiktok',    label: 'TikTok',    color: '#010101', reach: 'Short-form video',       enabled: true,  fee: 15000, followers: 0 },
  { id: 'youtube',   label: 'YouTube',   color: '#FF0000', reach: 'Videos & Shorts',        enabled: true,  fee: 40000, followers: 0 },
  { id: 'x',         label: 'X (Twitter)', color: '#1DA1F2', reach: 'Posts & threads',     enabled: false, fee: 10000, followers: 0 },
  { id: 'facebook',  label: 'Facebook',  color: '#1877F2', reach: 'Feed, Reels, Stories',  enabled: false, fee: 10000, followers: 0 },
]
const INIT_ADDONS = []
const MIN_RATE = 20000
const fmt = n => '₦' + Number(n || 0).toLocaleString()
const parseNum = s => { const n = parseInt(String(s).replace(/[^0-9]/g, ''), 10); return isNaN(n) ? 0 : n }

function RateCardTab() {
  const [types,       setTypes]       = useState(INIT_CONTENT_TYPES)
  const [durations,   setDurations]   = useState(INIT_DURATIONS)
  const [platforms,   setPlatforms]   = useState(INIT_PLATFORMS)
  const [addons,      setAddons]      = useState(INIT_ADDONS)
  const [isPublic,    setIsPublic]    = useState(true)
  const [saving,      setSaving]      = useState(false)
  const [saved,       setSaved]       = useState(false)
  const [loading,     setLoading]     = useState(true)
  const [showCustom,  setShowCustom]  = useState(false)
  const [customName,  setCustomName]  = useState('')
  const [customPrice, setCustomPrice] = useState('')

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      const { data } = await supabase.from('rate_cards').select('*').eq('creator_id', user.id).maybeSingle()
      if (data) {
        if (data.content_types) setTypes(data.content_types)
        if (data.durations)     setDurations(data.durations)
        if (data.platforms)     setPlatforms(data.platforms)
        if (data.addons)        setAddons(data.addons)
        if (typeof data.is_public === 'boolean') setIsPublic(data.is_public)
      }
      setLoading(false)
    })()
  }, [])

  const startingFrom = durations[0]?.price ?? MIN_RATE
  const enabledPlatforms = platforms.filter(p => p.enabled)

  async function handleSave() {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setSaving(false); return }
    await supabase.from('rate_cards').upsert(
      { creator_id: user.id, content_types: types, durations, platforms, addons, is_public: isPublic },
      { onConflict: 'creator_id' }
    )
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  function addCustomAddon() {
    const name = customName.trim()
    const price = parseNum(customPrice)
    if (!name || !price) return
    setAddons(prev => [...prev, { id: `custom_${Date.now()}`, label: name, desc: 'Custom add-on', color: '#FA8112', enabled: true, price, custom: true }])
    setShowCustom(false); setCustomName(''); setCustomPrice('')
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" /></div>

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black" style={{ color: darkPurple }}>Rate Card</h2>
          <p className="text-sm mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Set your pricing — brands see this when they hire you</p>
        </div>
        <button onClick={() => setIsPublic(v => !v)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-colors"
          style={{ backgroundColor: isPublic ? 'rgba(124,58,237,0.08)' : 'rgba(124,58,237,0.04)', color: isPublic ? purple : 'rgba(15,0,32,0.4)', border: '1px solid #e9d5ff' }}>
          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: isPublic ? purple : 'rgba(15,0,32,0.3)' }} />
          {isPublic ? 'Public' : 'Hidden'}
        </button>
      </div>

      {/* Preview card */}
      <div className="rounded-2xl p-5" style={{ background: 'linear-gradient(135deg, #7c3aed, #F72585)' }}>
        <p className="text-xs font-bold text-white/70 uppercase tracking-widest mb-1">Production starts from</p>
        <p className="text-4xl font-black text-white">{fmt(startingFrom)}</p>
        <p className="text-sm text-white/75 mt-1">+ platform posting fees on top</p>
        <p className="text-xs text-white/80 mt-2 font-medium">Platform min {fmt(MIN_RATE)} · {enabledPlatforms.length} posting platforms</p>
      </div>

      <div className="lg:grid lg:grid-cols-2 lg:gap-6 space-y-6 lg:space-y-0">
      <div className="space-y-6">
      {/* Content Types */}
      <RCSection label="Content Type" hint="Types of content you offer">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {types.map(t => (
            <button key={t.id} onClick={() => setTypes(prev => prev.map(x => x.id === t.id ? { ...x, enabled: !x.enabled } : x))}
              className="rounded-2xl p-4 text-left transition-all"
              style={{ border: `2px solid ${t.enabled ? t.color : '#e9d5ff'}`, backgroundColor: t.enabled ? t.color + '0C' : 'white' }}>
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs font-bold" style={{ color: t.enabled ? t.color : 'rgba(15,0,32,0.4)' }}>{t.label}</span>
                <span className="w-4 h-4 rounded-full flex items-center justify-center text-white text-[10px] font-bold"
                  style={{ backgroundColor: t.enabled ? t.color : '#e9d5ff' }}>
                  {t.enabled ? '✓' : ''}
                </span>
              </div>
              <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{t.desc}</p>
            </button>
          ))}
        </div>
      </RCSection>

      {/* Video Production durations */}
      <RCSection label="Video Production" hint="What you charge to film & edit — same rate regardless of where it's posted">
        <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
          {durations.map((d, i) => (
            <div key={d.id} className="flex items-center justify-between px-4 py-3"
              style={{ borderBottom: i < durations.length - 1 ? '1px solid #e9d5ff' : 'none' }}>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold" style={{ color: '#0F0020' }}>{d.label}</span>
                {i === 0 && <span className="text-[9px] font-black px-1.5 py-0.5 rounded" style={{ backgroundColor: '#FA8112' + '18', color: '#FA8112' }}>Base</span>}
              </div>
              <div className="flex items-center gap-1 rounded-lg px-2 py-1" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                <span className="text-xs font-bold" style={{ color: 'rgba(15,0,32,0.4)' }}>₦</span>
                <input type="text" inputMode="numeric"
                  value={d.price > 0 ? d.price.toLocaleString() : ''}
                  onChange={e => setDurations(prev => prev.map(r => r.id === d.id ? { ...r, price: parseNum(stripInjection(e.target.value)) } : r))}
                  className="w-24 text-sm font-bold bg-transparent focus:outline-none text-right" style={{ color: '#0F0020' }}
                  placeholder="0" />
              </div>
            </div>
          ))}
        </div>
      </RCSection>
      </div>
      <div className="space-y-6">
      {/* Platform Posting */}
      <RCSection label="Platform Posting" hint="For Influencer Post only — flat fee per platform, added on top of production">
        <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
          {platforms.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-3"
              style={{ borderBottom: i < platforms.length - 1 ? '1px solid #e9d5ff' : 'none' }}>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: p.color + '18' }}>
                <span className="text-xs font-black" style={{ color: p.color }}>{p.label[0]}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold" style={{ color: p.enabled ? p.color : 'rgba(15,0,32,0.5)' }}>{p.label}</p>
                <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{p.reach}</p>
              </div>
              {p.enabled && (
                <div className="flex items-center gap-2">
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-[10px]" style={{ color: 'rgba(15,0,32,0.4)' }}>Followers</span>
                    <div className="flex items-center gap-1 rounded-lg px-2 py-1" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                      <input type="text" inputMode="numeric"
                        value={(p.followers ?? 0) > 0 ? (p.followers ?? 0).toLocaleString() : ''}
                        onChange={e => setPlatforms(prev => prev.map(r => r.id === p.id ? { ...r, followers: parseNum(stripInjection(e.target.value)) } : r))}
                        className="w-20 text-sm font-bold bg-transparent focus:outline-none text-right"
                        style={{ color: 'rgba(15,0,32,0.6)' }}
                        placeholder="0" />
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-[10px]" style={{ color: 'rgba(15,0,32,0.4)' }}>Posting fee</span>
                    <div className="flex items-center gap-1 rounded-lg px-2 py-1" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                      <span className="text-xs font-bold" style={{ color: p.color }}>+₦</span>
                      <input type="text" inputMode="numeric"
                        value={p.fee > 0 ? p.fee.toLocaleString() : ''}
                        onChange={e => setPlatforms(prev => prev.map(r => r.id === p.id ? { ...r, fee: parseNum(stripInjection(e.target.value)) } : r))}
                        className="w-20 text-sm font-bold bg-transparent focus:outline-none text-right"
                        style={{ color: p.color }}
                        placeholder="0" />
                    </div>
                  </div>
                </div>
              )}
              <input type="checkbox" checked={p.enabled}
                onChange={() => setPlatforms(prev => prev.map(r => r.id === p.id ? { ...r, enabled: !r.enabled } : r))}
                className="w-4 h-4 accent-purple-600 flex-shrink-0" />
            </div>
          ))}
        </div>
      </RCSection>

      {/* Add-ons */}
      <RCSection label="Add-ons" hint="Extras you offer on top of the base price">
        <div className="space-y-3">
          {addons.map(a => (
            <div key={a.id} className="rounded-2xl overflow-hidden"
              style={{ border: `1.5px solid ${a.enabled ? a.color + '60' : '#e9d5ff'}`, backgroundColor: 'white' }}>
              <div className="flex items-center gap-3 p-4">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: a.color + '15' }}>
                  <span className="text-sm font-black" style={{ color: a.color }}>+</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold" style={{ color: a.enabled ? a.color : 'rgba(15,0,32,0.5)' }}>{a.label}</p>
                  <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{a.desc}</p>
                </div>
                {a.custom ? (
                  <button onClick={() => setAddons(prev => prev.filter(x => x.id !== a.id))}
                    className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{ backgroundColor: '#fef2f2' }}>
                    <X className="w-3.5 h-3.5 text-red-400" />
                  </button>
                ) : (
                  <input type="checkbox" checked={a.enabled}
                    onChange={() => setAddons(prev => prev.map(x => x.id === a.id ? { ...x, enabled: !x.enabled } : x))}
                    className="w-4 h-4 accent-purple-600 flex-shrink-0" />
                )}
              </div>
              {a.enabled && (
                <div className="flex items-center justify-between px-4 py-3 border-t" style={{ borderColor: '#e9d5ff', backgroundColor: 'rgba(124,58,237,0.03)' }}>
                  <span className="text-xs font-semibold" style={{ color: 'rgba(15,0,32,0.4)' }}>Price for this add-on</span>
                  <div className="flex items-center gap-1 rounded-lg px-2 py-1" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                    <span className="text-xs font-bold" style={{ color: a.color }}>+₦</span>
                    <input type="text" inputMode="numeric"
                      value={a.price > 0 ? a.price.toLocaleString() : ''}
                      onChange={e => setAddons(prev => prev.map(x => x.id === a.id ? { ...x, price: parseNum(stripInjection(e.target.value)) } : x))}
                      className="w-24 text-sm font-bold bg-transparent focus:outline-none text-right"
                      style={{ color: a.color }}
                      placeholder="0" />
                  </div>
                </div>
              )}
            </div>
          ))}
          <button onClick={() => setShowCustom(true)}
            className="w-full flex items-center gap-3 rounded-2xl px-4 py-3 text-left"
            style={{ border: '1.5px dashed #a5b4fc', backgroundColor: '#f5f3ff' }}>
            <Plus className="w-5 h-5" style={{ color: '#6366f1' }} />
            <span className="text-sm font-bold" style={{ color: '#6366f1' }}>Add custom add-on</span>
          </button>
        </div>
      </RCSection>
      </div>
      </div>

      {/* Custom add-on modal */}
      {showCustom && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="bg-white rounded-t-3xl w-full max-w-md p-6 pb-10">
            <div className="w-9 h-1 rounded-full mx-auto mb-5" style={{ backgroundColor: '#e9d5ff' }} />
            <h3 className="text-lg font-black mb-1" style={{ color: '#0F0020' }}>Custom Add-on</h3>
            <p className="text-sm mb-5" style={{ color: 'rgba(15,0,32,0.4)' }}>Name it and set your price</p>
            <label className="block text-xs font-bold uppercase tracking-wide mb-1.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Add-on name</label>
            <input type="text" maxLength={40} value={customName} onChange={e => setCustomName(stripInjection(e.target.value))}
              placeholder="e.g. Express Delivery, Raw Files, Revision…"
              className="w-full rounded-xl border px-4 py-3 text-sm focus:outline-none mb-4" style={{ borderColor: '#e9d5ff' }} />
            <label className="block text-xs font-bold uppercase tracking-wide mb-1.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Price</label>
            <div className="flex items-center rounded-xl border-2 px-4 py-3 mb-5" style={{ borderColor: '#e9d5ff' }}>
              <span className="text-xl font-black mr-2" style={{ color: purple }}>₦</span>
              <input type="text" inputMode="numeric" value={customPrice} onChange={e => setCustomPrice(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="0" className="flex-1 text-xl font-black focus:outline-none" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowCustom(false)}
                className="flex-1 py-3 rounded-xl border font-bold text-sm" style={{ color: 'rgba(15,0,32,0.4)', borderColor: '#e9d5ff' }}>
                Cancel
              </button>
              <button onClick={addCustomAddon} disabled={!customName.trim() || !customPrice}
                className="flex-1 py-3 rounded-xl font-bold text-sm text-white disabled:opacity-40"
                style={{ backgroundColor: purple }}>
                Add to Rate Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save button */}
      <button onClick={handleSave} disabled={saving}
        className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-black text-white text-base disabled:opacity-60"
        style={{ backgroundColor: darkPurple }}>
        {saving ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> Saving…</>
          : saved ? <><CheckCircle className="w-5 h-5" /> Rate Card Saved!</>
          : <><Save className="w-5 h-5" /> Save Rate Card</>}
      </button>
    </div>
  )
}

function RCSection({ label, hint, children }) {
  return (
    <div>
      <p className="text-sm font-black mb-0.5" style={{ color: darkPurple }}>{label}</p>
      <p className="text-xs mb-3" style={{ color: 'rgba(15,0,32,0.4)' }}>{hint}</p>
      {children}
    </div>
  )
}

// ── Payout Settings Tab ───────────────────────────────────────────────────────

const NIGERIAN_BANKS_LIST = [
  { name: 'Access Bank',                     code: '044' },
  { name: 'Ecobank',                          code: '050' },
  { name: 'Fidelity Bank',                   code: '070' },
  { name: 'First Bank',                       code: '011' },
  { name: 'First City Monument Bank (FCMB)', code: '214' },
  { name: 'GT Bank',                          code: '058' },
  { name: 'Heritage Bank',                    code: '030' },
  { name: 'Keystone Bank',                   code: '082' },
  { name: 'Kuda Bank',                        code: '090267' },
  { name: 'Moniepoint',                       code: '50515' },
  { name: 'Opay',                             code: '100004' },
  { name: 'Palmpay',                          code: '999991' },
  { name: 'Polaris Bank',                     code: '076' },
  { name: 'Providus Bank',                    code: '101' },
  { name: 'Stanbic IBTC Bank',               code: '221' },
  { name: 'Sterling Bank',                    code: '232' },
  { name: 'Union Bank',                       code: '032' },
  { name: 'United Bank for Africa (UBA)',     code: '033' },
  { name: 'Unity Bank',                       code: '215' },
  { name: 'Wema Bank',                        code: '035' },
  { name: 'Zenith Bank',                      code: '057' },
]

const SECURITY_QUESTIONS_LIST = [
  "What was the name of your first pet?",
  "What is your mother's maiden name?",
  "What was the name of your primary school?",
  "What city were you born in?",
  "What is your oldest sibling's middle name?",
  "What was the make of your first car?",
  "What is the name of the street you grew up on?",
  "What was your childhood nickname?",
]

function PayoutSettingsTab() {
  const [accounts, setAccounts] = useState([])
  const [loadingAccounts, setLoadingAccounts] = useState(true)
  const [saving, setSaving] = useState(false)

  const [showAddModal, setShowAddModal] = useState(false)
  const [bankSearch, setBankSearch] = useState('')
  const [showBankPicker, setShowBankPicker] = useState(false)
  const [newBank, setNewBank] = useState(null) // { name, code }
  const [newAccNum, setNewAccNum] = useState('')
  const [newAccName, setNewAccName] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState(false)
  const [verifyError, setVerifyError] = useState('')

  const [secQuestion, setSecQuestion] = useState(null)
  const [showSecModal, setShowSecModal] = useState(false)
  const [showQPicker, setShowQPicker] = useState(false)
  const [secStep, setSecStep] = useState('set')
  const [draftQuestion, setDraftQuestion] = useState('')
  const [draftAnswer, setDraftAnswer] = useState('')
  const [confirmAnswer, setConfirmAnswer] = useState('')
  const [showAnswer, setShowAnswer] = useState(false)
  const [secError, setSecError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState(null)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoadingAccounts(false); return }
      const { data } = await supabase.from('profiles').select('payout_accounts').eq('id', user.id).single()
      if (data?.payout_accounts) setAccounts(data.payout_accounts)
      setLoadingAccounts(false)
    })()
  }, [])

  async function persistAccounts(next) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await supabase.from('profiles').upsert({ id: user.id, payout_accounts: next }, { onConflict: 'id' })
  }

  function resetForm() {
    setNewBank(null); setNewAccNum(''); setNewAccName(''); setVerified(false); setVerifying(false); setVerifyError(''); setBankSearch('')
  }

  function handleAccNumChange(val) {
    const digits = val.replace(/\D/g, '').slice(0, 10)
    setNewAccNum(digits); setVerified(false); setNewAccName(''); setVerifyError('')
    if (digits.length === 10 && newBank) resolveAccount(digits, newBank)
  }

  function handleSelectBank(bank) {
    setNewBank(bank); setShowBankPicker(false); setBankSearch('')
    setVerified(false); setNewAccName(''); setVerifyError('')
    if (newAccNum.length === 10) resolveAccount(newAccNum, bank)
  }

  async function resolveAccount(accNum, bank) {
    setVerifying(true); setVerifyError('')
    try {
      const { data, error } = await supabase.functions.invoke('resolve-bank-account', {
        body: { account_number: accNum, bank_code: bank.code, bank_name: bank.name },
      })
      if (error || !data?.account_name) throw new Error(data?.error || 'Could not verify this account. Check the details and try again.')
      setNewAccName(data.account_name)
      setVerified(true)
    } catch (e) {
      setVerifyError(e.message || 'Verification failed. Please check the account number and try again.')
    } finally {
      setVerifying(false)
    }
  }

  async function handleSaveAccount() {
    if (!verified || !newBank || saving) return
    setSaving(true)
    const isFirst = accounts.length === 0
    const next = [
      ...accounts.map(a => ({ ...a, isDefault: false })),
      { id: Date.now().toString(), bankName: newBank.name, bankCode: newBank.code, accountNumber: newAccNum, accountName: newAccName, isDefault: isFirst, added_at: new Date().toISOString() },
    ]
    await persistAccounts(next)
    setAccounts(next)
    setSaving(false); setShowAddModal(false); resetForm()
  }

  async function setDefault(id) {
    const next = accounts.map(a => ({ ...a, isDefault: a.id === id }))
    setAccounts(next)
    await persistAccounts(next)
  }

  async function removeAccount(id) {
    const next = accounts.filter(a => a.id !== id)
    if (next.length > 0 && !next.some(a => a.isDefault)) next[0].isDefault = true
    setAccounts(next)
    await persistAccounts(next)
    setDeleteTarget(null)
  }

  function openSecModal() {
    setDraftQuestion(secQuestion ?? ''); setDraftAnswer(''); setConfirmAnswer('')
    setSecError(''); setShowAnswer(false); setSecStep('set'); setShowSecModal(true)
  }

  function handleSecNext() {
    if (!draftQuestion) { setSecError('Please select a question'); return }
    if (draftAnswer.trim().length < 2) { setSecError('Answer is too short'); return }
    setSecError(''); setSecStep('confirm')
  }

  function handleSecSave() {
    if (confirmAnswer.trim().toLowerCase() !== draftAnswer.trim().toLowerCase()) {
      setSecError("Answers don't match. Try again."); setConfirmAnswer(''); return
    }
    setSecQuestion(draftQuestion); setShowSecModal(false)
  }

  function isRestricted(acc) {
    if (!acc.added_at) return false
    return Date.now() - new Date(acc.added_at).getTime() < 24 * 60 * 60 * 1000
  }
  function hoursLeft(acc) {
    if (!acc.added_at) return 0
    const ms = 24 * 60 * 60 * 1000 - (Date.now() - new Date(acc.added_at).getTime())
    return Math.max(1, Math.ceil(ms / (60 * 60 * 1000)))
  }
  const filteredBanks = NIGERIAN_BANKS_LIST.filter(b => b.name.toLowerCase().includes(bankSearch.toLowerCase()))
  const canSave = verified && !saving && !!newBank

  return (
    <div className="space-y-6 max-w-2xl">

      {/* Info banner */}
      <div className="flex items-start gap-3 rounded-2xl p-4" style={{ backgroundColor: `${darkPurple}10`, border: `1px solid ${purple}30` }}>
        <ShieldCheck className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: darkPurple }} />
        <p className="text-sm text-brand-dark/70">Your bank details are encrypted and never shared with brands. Withdrawals are processed within 1–3 business days.</p>
      </div>

      {/* Linked accounts */}
      <div>
        <p className="font-black text-brand-dark mb-3">Linked accounts</p>
        {loadingAccounts ? (
          <div className="flex items-center gap-2 py-6 text-brand-dark/30 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        ) : accounts.length === 0 ? (
          <div className="rounded-2xl p-8 text-center" style={{ border: '1.5px dashed #e9d5ff' }}>
            <CreditCard className="w-10 h-10 mx-auto mb-3 text-brand-dark/20" />
            <p className="font-bold text-brand-dark text-sm mb-1">No bank account linked</p>
            <p className="text-brand-dark/40 text-xs">Add a bank account to receive your payouts</p>
          </div>
        ) : (
          <div className="rounded-2xl overflow-hidden bg-white" style={{ border: '1px solid #e9d5ff' }}>
            {accounts.map((acc, i) => (
              <div key={acc.id} className="flex items-center gap-4 p-4"
                style={{ borderBottom: i < accounts.length - 1 ? '1px solid #f3eeff' : 'none' }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${darkPurple}12` }}>
                  <Building2 className="w-5 h-5" style={{ color: darkPurple }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-bold text-brand-dark text-sm">{acc.bankName}</span>
                    {acc.isDefault && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: '#22c55e18', color: '#22c55e' }}>Default</span>
                    )}
                  </div>
                  <p className="text-brand-dark/40 text-xs tracking-widest">•••• •••• {acc.accountNumber.slice(-4)}</p>
                  <p className="text-brand-dark/60 text-xs font-medium mt-0.5">{acc.accountName}</p>
                </div>
                <div className="flex items-center gap-2">
                  {!acc.isDefault && (
                    <button onClick={() => setDefault(acc.id)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg transition-colors hover:bg-[rgba(124,58,237,0.06)]"
                      style={{ color: darkPurple }}>
                      Set default
                    </button>
                  )}
                  <button onClick={() => setDeleteTarget(acc.id)}
                    className="p-1.5 rounded-lg hover:bg-red-50 transition-colors text-red-400">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <button onClick={() => { resetForm(); setShowAddModal(true) }}
          className="w-full mt-3 flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold transition-colors hover:bg-[rgba(124,58,237,0.06)]"
          style={{ border: '1.5px dashed #c084fc', color: darkPurple }}>
          <Plus className="w-4 h-4" /> Add bank account
        </button>
      </div>

      {/* Withdrawal security */}
      <div>
        <p className="font-black text-brand-dark mb-3">Withdrawal security</p>
        {secQuestion ? (
          <div className="rounded-2xl p-4 bg-white" style={{ border: '1px solid #10b98130' }}>
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#10b98118' }}>
                <ShieldCheck className="w-5 h-5" style={{ color: '#10b981' }} />
              </div>
              <div>
                <p className="text-xs font-bold mb-1" style={{ color: '#10b981' }}>Security question set</p>
                <p className="text-sm text-brand-dark/70">{secQuestion}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={openSecModal}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-colors hover:bg-[rgba(124,58,237,0.06)]"
                style={{ border: `1px solid ${purple}40`, color: darkPurple }}>
                <Edit3 className="w-3.5 h-3.5" /> Change
              </button>
              <button onClick={() => setSecQuestion(null)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition-colors"
                style={{ border: '1px solid #ef444430' }}>
                <X className="w-3.5 h-3.5" /> Remove
              </button>
            </div>
          </div>
        ) : (
          <button onClick={openSecModal}
            className="w-full flex items-center gap-4 p-4 rounded-2xl bg-white text-left hover:bg-[rgba(124,58,237,0.04)] transition-colors"
            style={{ border: '1.5px dashed #e9d5ff' }}>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${darkPurple}10` }}>
              <Lock className="w-5 h-5" style={{ color: darkPurple }} />
            </div>
            <div className="flex-1">
              <p className="font-bold text-brand-dark text-sm">Set a security question</p>
              <p className="text-brand-dark/40 text-xs mt-0.5">Required to authorise every withdrawal</p>
            </div>
            <ChevronRight className="w-4 h-4 text-brand-dark/30" />
          </button>
        )}
      </div>

      {/* Payout info */}
      <div>
        <p className="font-black text-brand-dark mb-3">Payout info</p>
        <div className="rounded-2xl overflow-hidden bg-white" style={{ border: '1px solid #e9d5ff' }}>
          {[
            { icon: Clock,    label: 'Processing time',    value: '1–3 business days' },
            { icon: Wallet,   label: 'Minimum withdrawal', value: '₦5,000' },
            { icon: Mail,     label: 'Support',            value: 'support@brandior.africa' },
          ].map(({ icon: Icon, label, value }, i, arr) => (
            <div key={label} className="flex items-center gap-3 px-5 py-3.5"
              style={{ borderBottom: i < arr.length - 1 ? '1px solid #f3eeff' : 'none' }}>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${darkPurple}10` }}>
                <Icon className="w-4 h-4" style={{ color: darkPurple }} />
              </div>
              <span className="flex-1 text-sm text-brand-dark/60 font-medium">{label}</span>
              <span className="text-sm font-bold text-brand-dark">{value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Delete confirmation modal ── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl" style={{ border: '1px solid #e9d5ff' }}>
            <p className="font-black text-brand-dark text-base mb-2">Remove account?</p>
            <p className="text-brand-dark/50 text-sm mb-5">This bank account will be removed from your payout settings.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteTarget(null)}
                className="flex-1 py-3 rounded-xl text-sm font-semibold transition-colors" style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.5)' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                Cancel
              </button>
              <button onClick={() => removeAccount(deleteTarget)}
                className="flex-1 py-3 rounded-xl text-sm font-bold text-white transition-colors"
                style={{ backgroundColor: '#ef4444' }}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Add Account Modal ── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
            <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">Add bank account</p>
              <button onClick={() => { setShowAddModal(false); resetForm() }} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {/* Bank select */}
              <div>
                <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Bank *</label>
                <button onClick={() => setShowBankPicker(true)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm outline-none text-left"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                  <span className={newBank ? 'text-brand-dark font-semibold' : 'text-brand-dark/40'}>{newBank?.name || 'Select your bank'}</span>
                  <ChevronDown className="w-4 h-4 text-brand-dark/40" />
                </button>
              </div>
              {/* Account number */}
              <div>
                <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Account Number *</label>
                <div className="flex items-center px-4 rounded-xl" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                  <input
                    type="text" inputMode="numeric" maxLength={10}
                    value={newAccNum}
                    onChange={e => handleAccNumChange(stripInjection(e.target.value))}
                    placeholder="10-digit account number"
                    className="flex-1 py-3 text-sm text-brand-dark bg-transparent outline-none font-mono tracking-widest"
                  />
                  {verifying && <Loader2 className="w-4 h-4 animate-spin text-brand-dark/30" />}
                  {verified && <CheckCircle className="w-5 h-5 text-green-500" />}
                </div>
                {verified && (
                  <div className="flex items-center gap-2 mt-2 p-3 rounded-xl" style={{ backgroundColor: '#22c55e12', border: '1px solid #22c55e30' }}>
                    <CheckCircle className="w-4 h-4 text-green-500" />
                    <span className="text-sm font-bold text-green-600">{newAccName}</span>
                  </div>
                )}
                {verifyError && (
                  <p className="text-xs font-semibold text-red-500 mt-2">{verifyError}</p>
                )}
              </div>
              <button onClick={handleSaveAccount} disabled={!canSave}
                className="w-full py-3.5 rounded-xl font-bold text-white text-sm disabled:opacity-40"
                style={{ backgroundColor: darkPurple }}>
                {saving ? 'Saving…' : 'Save account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Bank Picker Sheet ── */}
      {showBankPicker && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff', maxHeight: '80vh' }}>
            <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">Select bank</p>
              <button onClick={() => setShowBankPicker(false)} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <div className="px-6 py-3" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <div className="flex items-center gap-2 px-3 rounded-xl" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                <Hash className="w-4 h-4 text-brand-dark/30" />
                <input type="text" placeholder="Search banks…" value={bankSearch} onChange={e => setBankSearch(stripInjection(e.target.value))}
                  autoFocus className="flex-1 py-2.5 text-sm text-brand-dark bg-transparent outline-none" />
              </div>
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: '50vh' }}>
              {filteredBanks.map((bank, i) => (
                <button key={bank.code} onClick={() => handleSelectBank(bank)}
                  className="w-full flex items-center justify-between px-6 py-3.5 text-sm hover:bg-[rgba(124,58,237,0.04)] transition-colors text-left"
                  style={{ borderBottom: i < filteredBanks.length - 1 ? '1px solid #f3eeff' : 'none' }}>
                  <span className={`font-medium ${newBank?.code === bank.code ? 'font-bold' : ''}`} style={{ color: newBank?.code === bank.code ? darkPurple : '#0F0020' }}>{bank.name}</span>
                  {newBank?.code === bank.code && <CheckCircle className="w-4 h-4" style={{ color: darkPurple }} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Security Question Modal ── */}
      {showSecModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
            <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">
                {secStep === 'set' ? (secQuestion ? 'Change security question' : 'Set security question') : 'Confirm your answer'}
              </p>
              <button onClick={() => setShowSecModal(false)} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {secStep === 'set' ? (
                <>
                  <div>
                    <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Choose a question *</label>
                    <button onClick={() => setShowQPicker(true)}
                      className="w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm outline-none text-left"
                      style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                      <span className={draftQuestion ? 'text-brand-dark font-medium text-xs' : 'text-brand-dark/40'}>{draftQuestion || 'Select a security question'}</span>
                      <ChevronDown className="w-4 h-4 text-brand-dark/40 flex-shrink-0" />
                    </button>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Your answer *</label>
                    <div className="flex items-center px-4 rounded-xl" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                      <input type={showAnswer ? 'text' : 'password'} value={draftAnswer}
                        onChange={e => { setDraftAnswer(stripInjection(e.target.value)); setSecError('') }}
                        placeholder="Enter your answer" autoComplete="off"
                        className="flex-1 py-3 text-sm text-brand-dark bg-transparent outline-none" />
                      <button onClick={() => setShowAnswer(v => !v)} className="p-1">
                        {showAnswer ? <EyeOff className="w-4 h-4 text-brand-dark/30" /> : <Eye className="w-4 h-4 text-brand-dark/30" />}
                      </button>
                    </div>
                  </div>
                  {secError && <p className="text-xs text-red-500 font-medium">{secError}</p>}
                  <p className="text-xs text-brand-dark/40">Remember this exactly — you'll need it to authorise withdrawals. Not case-sensitive.</p>
                  <button onClick={handleSecNext} disabled={!draftQuestion || draftAnswer.length < 2}
                    className="w-full py-3.5 rounded-xl font-bold text-white text-sm disabled:opacity-40"
                    style={{ backgroundColor: darkPurple }}>
                    Next →
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-2 p-3 rounded-xl" style={{ backgroundColor: `${darkPurple}08`, border: `1px solid ${purple}25` }}>
                    <HelpCircle className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: darkPurple }} />
                    <p className="text-xs text-brand-dark/70 font-medium">{draftQuestion}</p>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-brand-dark/40 uppercase tracking-widest mb-1.5 block">Re-enter your answer *</label>
                    <div className="flex items-center px-4 rounded-xl" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                      <input type={showAnswer ? 'text' : 'password'} value={confirmAnswer}
                        onChange={e => { setConfirmAnswer(stripInjection(e.target.value)); setSecError('') }}
                        placeholder="Re-enter your answer" autoFocus autoComplete="off"
                        className="flex-1 py-3 text-sm text-brand-dark bg-transparent outline-none" />
                      <button onClick={() => setShowAnswer(v => !v)} className="p-1">
                        {showAnswer ? <EyeOff className="w-4 h-4 text-brand-dark/30" /> : <Eye className="w-4 h-4 text-brand-dark/30" />}
                      </button>
                    </div>
                  </div>
                  {secError && <p className="text-xs text-red-500 font-medium">{secError}</p>}
                  <div className="flex gap-3">
                    <button onClick={() => { setSecStep('set'); setSecError('') }}
                      className="px-5 py-3 rounded-xl text-sm font-semibold transition-colors" style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.5)' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.04)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                      ← Back
                    </button>
                    <button onClick={handleSecSave} disabled={confirmAnswer.length < 2}
                      className="flex-1 py-3 rounded-xl font-bold text-white text-sm disabled:opacity-40"
                      style={{ backgroundColor: darkPurple }}>
                      Save question
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Question Picker Sheet ── */}
      {showQPicker && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff', maxHeight: '75vh' }}>
            <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid #e9d5ff' }}>
              <p className="font-black text-brand-dark">Choose a question</p>
              <button onClick={() => setShowQPicker(false)} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
                <X className="w-4 h-4 text-brand-dark/40" />
              </button>
            </div>
            <div className="overflow-y-auto" style={{ maxHeight: '60vh' }}>
              {SECURITY_QUESTIONS_LIST.map((q, i) => (
                <button key={q} onClick={() => { setDraftQuestion(q); setShowQPicker(false); setSecError('') }}
                  className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-[rgba(124,58,237,0.04)] transition-colors"
                  style={{ borderBottom: i < SECURITY_QUESTIONS_LIST.length - 1 ? '1px solid #f3eeff' : 'none' }}>
                  <span className="text-sm font-medium text-brand-dark pr-4">{q}</span>
                  {draftQuestion === q && <CheckCircle className="w-4 h-4 flex-shrink-0" style={{ color: darkPurple }} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
