import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'

const IS_APP = ['app.brandior.africa', 'localhost', '127.0.0.1'].includes(window.location.hostname)
import { Menu, X, Zap, LayoutDashboard, ImagePlus, TrendingUp, Wallet, Mail, Settings, UserPlus, HelpCircle, Eye, LogOut, Briefcase, Bell, ChevronDown, ArrowLeftRight, CreditCard, Send } from 'lucide-react'
import { getLogo } from '../lib/brandSettings'
import { getSetting, useFeatureEnabled } from '../lib/siteSettings'
import { logout } from '../lib/logout'
import { supabase } from '../lib/supabase'
import { creatorPath } from '../utils/creatorPath'
import { notificationLink } from '../utils/notificationLink'

const TALENT_DROPDOWN = [
  { type: 'section', label: 'ACCOUNT' },
  { label: 'My Profile',       icon: LayoutDashboard, href: '/creator/profile' },
  { label: 'My Pitches',       icon: Send,            href: '/creator/pitches' },
  { label: 'Portfolio',        icon: ImagePlus,       href: '/creator/portfolio' },
  { label: 'Rate Card',        icon: CreditCard,      href: '/creator/rate-card' },
  { type: 'divider' },
  { type: 'section', label: 'FINANCIAL' },
  { label: 'Transactions',     icon: Wallet,          href: '/creator/transactions' },
  { label: 'Payout Settings',  icon: Briefcase,       href: '/creator/payout-settings' },
  { type: 'divider' },
  { type: 'section', label: 'SETTINGS' },
  { label: 'Profile Settings', icon: Settings,        href: '/creator/settings' },
  { label: 'Invite Brands',    icon: UserPlus,        href: '/creator/invite' },
  { type: 'divider' },
  { type: 'section', label: 'OTHER' },
  { label: 'Support',          icon: HelpCircle,      href: '/creator/support' },
]

const BRAND_DROPDOWN = [
  { label: 'Dashboard',     icon: LayoutDashboard, href: '/brand-dashboard' },
  { label: 'Analytics',     icon: TrendingUp,      href: '/brand-dashboard?tab=overview' },
  { label: 'Wallet',        icon: Wallet,          href: '/brand-dashboard?tab=wallet' },
  { label: 'Transactions',  icon: CreditCard,      href: '/brand-dashboard?tab=payments' },
  { label: 'Notifications', icon: Bell,            href: '/brand-dashboard?tab=notifications' },
  { label: 'Settings',      icon: Settings,        href: '/brand-dashboard?tab=settings' },
]

const TALENT_NAV = [
  { label: 'Find Work',   href: '/creator/find-work' },
  { label: 'My Collabs',  href: '/creator/collabs' },
  { label: 'Messages',    href: '/creator/messages', notifKey: 'messages' },
]

const BRAND_NAV = [
  { label: 'Find Creators',   href: '/brand/find-creators' },
  { label: 'My Campaigns',    href: '/brand/my-campaigns' },
  { label: 'Collabs',         href: '/brand-dashboard?tab=collabs',  notifKey: 'collabs' },
  { label: 'Messages',        href: '/brand-dashboard?tab=messages', notifKey: 'messages' },
  { label: 'Saved Talents',   href: '/brand-dashboard?tab=favorites' },
  { label: 'Post Campaign',   href: '/brand-dashboard?tab=post-campaign', isCta: true },
]

function UserAvatar({ profile, size = 'md' }) {
  const sz = size === 'sm' ? 'w-8 h-8 text-xs' : 'w-9 h-9 text-sm'
  if (profile?.avatar) {
    return <img src={profile.avatar} alt={profile.nickname || 'Profile'} className={`${sz} rounded-full object-cover ring-2 ring-white/40`} />
  }
  const initials = profile?.nickname ? profile.nickname.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : '?'
  return (
    <div className={`${sz} rounded-full flex items-center justify-center text-white font-bold flex-shrink-0`} style={{ backgroundColor: '#7c3aed' }}>
      {initials !== '?' ? initials : (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white/80"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>
      )}
    </div>
  )
}

export default function Navbar({ forceRole } = {}) {
  const navigate = useNavigate()
  const referralsOn = useFeatureEnabled('featureReferrals')
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)
  const [bellOpen, setBellOpen] = useState(false)
  const [profile, setProfile] = useState(null)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [userRole, setUserRole] = useState('talent')
  const role = forceRole || userRole
  const [notifs, setNotifs] = useState({})
  const [inAppNotifs, setInAppNotifs] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [hasCreatorAccess, setHasCreatorAccess] = useState(false)
  const [hasBrandAccess,   setHasBrandAccess]   = useState(false)
  const [switchingWorkspace, setSwitchingWorkspace] = useState(false)
  const [switchError, setSwitchError] = useState('')
  const [showCreatorSetup, setShowCreatorSetup] = useState(false)
  const [creatorHandle, setCreatorHandle] = useState('')
  const [creatorSetupError, setCreatorSetupError] = useState('')
  const [activatingCreator, setActivatingCreator] = useState(false)
  const [accessLoaded, setAccessLoaded] = useState(false)
  // Only a real brand-only account (loaded from profiles) may add creator access.
  const canAddCreator = accessLoaded && hasBrandAccess && !hasCreatorAccess

  // Close the mobile menu whenever the route changes
  useEffect(() => { setMobileOpen(false) }, [location.pathname, location.search])

  // Lock page scroll while the mobile menu is open. position:fixed on body is
  // needed for iOS Safari, which ignores overflow:hidden on body for touch scroll.
  useEffect(() => {
    if (!mobileOpen) return
    const scrollY = window.scrollY
    const body = document.body
    const prev = { position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right, overflow: body.style.overflow }
    Object.assign(body.style, { position: 'fixed', top: `-${scrollY}px`, left: '0', right: '0', overflow: 'hidden' })
    return () => {
      Object.assign(body.style, prev)
      window.scrollTo(0, scrollY)
    }
  }, [mobileOpen])

  const joinRef = useRef(null)
  const userRef = useRef(null)
  const bellRef = useRef(null)
  const [headerLogo, setHeaderLogo] = useState(() => getLogo('header'))
  const [platformName, setPlatformName] = useState(() => getSetting('platformName'))

  function loadNotifs() {
    try {
      const stored = localStorage.getItem('brandiór_notifs')
      setNotifs(stored ? JSON.parse(stored) : {})
    } catch { setNotifs({}) }
  }

  async function fetchInAppNotifs(userId) {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20)
    if (data) {
      setInAppNotifs(data)
      setUnreadCount(data.filter(n => !n.read).length)
    }
  }

  // Click on a notification: mark it read, close the dropdown, open what it's about (if anything)
  async function openNotification(n) {
    const workspace = localStorage.getItem('brandiór_workspace') || (localStorage.getItem('brandiór_role') === 'brand' ? 'brand' : 'creator')
    const to = notificationLink(n, workspace)
    if (!n.read) {
      setInAppNotifs(prev => prev.map(x => x.id === n.id ? { ...x, read: true } : x))
      setUnreadCount(c => Math.max(0, c - 1))
      supabase.from('notifications').update({ read: true }).eq('id', n.id).then(() => {}, () => {})
    }
    if (to) { setBellOpen(false); navigate(to) }
  }

  async function markAllRead(userId) {
    await supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('read', false)
    setInAppNotifs(prev => prev.map(n => ({ ...n, read: true })))
    setUnreadCount(0)
  }

  useEffect(() => {
    let realtimeSub = null

    async function load() {
      const loggedIn = !!localStorage.getItem('brandiór_user')
      setIsLoggedIn(loggedIn)
      if (loggedIn) {
        setUserRole(localStorage.getItem('brandiór_role') || 'talent')
        try {
          const saved = localStorage.getItem('brandiór_preview_profile')
          if (saved) setProfile(JSON.parse(saved))
        } catch { /* ignore */ }
        loadNotifs()

        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          realtimeSub = supabase
            .channel(`notifications_${user.id}`)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
              payload => {
                setInAppNotifs(prev =>
                  prev.some(x => x.id === payload.new.id) ? prev : [payload.new, ...prev]
                )
                setUnreadCount(c => c + 1)
              }
            )
            .subscribe()
          const [, { data: profileRow }] = await Promise.all([
            fetchInAppNotifs(user.id),
            supabase.from('profiles').select('has_creator_access, has_brand_access').eq('id', user.id).single(),
          ])
          if (profileRow) {
            setHasCreatorAccess(!!profileRow.has_creator_access)
            setHasBrandAccess(!!profileRow.has_brand_access)
            setAccessLoaded(true)
          }
        }
      }
    }
    load()
    function onLogoUpdate() { setHeaderLogo(getLogo('header')) }
    function onSettingsUpdate(e) { if (e.detail?.key === 'platformName') setPlatformName(e.detail.value) }
    function onNotifsClear() {
      setInAppNotifs(prev => prev.map(n => ({ ...n, read: true })))
      setUnreadCount(0)
    }
    window.addEventListener('brandiór:notification', loadNotifs)
    window.addEventListener('brandiór:notifications-cleared', onNotifsClear)
    window.addEventListener('brandior:logo-updated', onLogoUpdate)
    window.addEventListener('brandior:settings-updated', onSettingsUpdate)
    return () => {
      window.removeEventListener('brandiór:notification', loadNotifs)
      window.removeEventListener('brandiór:notifications-cleared', onNotifsClear)
      window.removeEventListener('brandior:logo-updated', onLogoUpdate)
      window.removeEventListener('brandior:settings-updated', onSettingsUpdate)
      if (realtimeSub) supabase.removeChannel(realtimeSub)
    }
  }, [])

  useEffect(() => {
    function handleClickOutside(e) {
      if (joinRef.current && !joinRef.current.contains(e.target)) setJoinOpen(false)
      if (userRef.current && !userRef.current.contains(e.target)) setUserOpen(false)
      if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  async function switchWorkspace(workspace) {
    if (switchingWorkspace) return
    setSwitchingWorkspace(true)
    setSwitchError('')
    try {
      const { error } = await supabase.functions.invoke('sync-workspace', { body: { workspace } })
      if (error) throw error
      localStorage.setItem('brandiór_workspace', workspace)
      localStorage.setItem('brandiór_role', workspace === 'brand' ? 'brand' : 'talent')
      navigate(workspace === 'brand' ? '/brand-dashboard' : '/creator/find-work', { replace: true })
    } catch {
      setSwitchError('Could not switch workspace. Please try again.')
      setSwitchingWorkspace(false)
      setTimeout(() => setSwitchError(''), 3000)
    }
  }

  // Brand-only account adds creator access to the SAME account (same as mobile).
  function openCreatorSetup() {
    setCreatorHandle('')
    setCreatorSetupError('')
    setShowCreatorSetup(true)
  }

  async function activateCreatorProfile(e) {
    e?.preventDefault()
    const handle = creatorHandle.trim().replace(/^@/, '').toLowerCase()
    if (!/^[a-z0-9_]{3,24}$/.test(handle)) {
      setCreatorSetupError('Use 3–24 letters, numbers or underscores.')
      return
    }
    setActivatingCreator(true)
    setCreatorSetupError('')
    const { data, error } = await supabase.functions.invoke('sync-workspace', { body: { workspace: 'creator', username: handle } })
    if (error) {
      let code = ''
      try { code = (await error.context?.json())?.error ?? '' } catch { /* not JSON */ }
      setCreatorSetupError(code === 'username_taken'
        ? 'That username is taken. Please try another.'
        : 'Could not add your creator profile. Please try again.')
      setActivatingCreator(false)
      return
    }
    await supabase.auth.refreshSession()
    setHasCreatorAccess(!!data?.has_creator_access)
    localStorage.setItem('brandiór_workspace', 'creator')
    localStorage.setItem('brandiór_role', 'talent')
    setActivatingCreator(false)
    setShowCreatorSetup(false)
    navigate('/creator/settings', { replace: true })
  }

  async function handleLogout() {
    setIsLoggedIn(false)
    setProfile(null)
    setUserOpen(false)
    await logout()
    navigate('/')
  }

  return (
    <nav className="fixed top-0 left-0 right-0 z-50">
      <div
        className="flex items-center justify-between gap-8 overflow-visible w-full px-8 py-3"
        style={{ backgroundColor: '#4C1D95', borderBottom: '1px solid rgba(255,255,255,0.12)' }}
      >

        {/* Logo */}
        <Link
          to={isLoggedIn ? (role === 'brand' ? '/brand/find-creators' : '/creator/find-work') : '/'}
          onClick={e => {
            if (!isLoggedIn) return
            e.preventDefault()
            const home = role === 'brand' ? '/brand/find-creators' : '/creator/find-work'
            if (window.location.pathname === home) {
              window.location.reload()
            } else {
              navigate(home)
            }
          }}
          className="flex items-center gap-2 flex-shrink-0">
          {headerLogo
            ? <img src={headerLogo} alt="Brandior" className="rounded-lg object-contain" style={{ height: '160px', width: '160px', objectFit: 'contain', margin: '-60px 0' }} />
            : <div className="w-8 h-8 rounded-lg border border-white/20 flex items-center justify-center" style={{ backgroundColor: '#4c1d95' }}>
                <Zap className="w-4 h-4 text-brand-orange" />
              </div>
          }
        </Link>

        {/* Desktop nav */}
        <ul className="hidden md:flex items-center gap-1 flex-1 justify-center">
          {(isLoggedIn ? (role === 'brand' ? BRAND_NAV : TALENT_NAV) : [
            { label: 'Work with Brands', href: '#pricing', isAnchor: true },
            { label: 'Hire Talents', href: '#talents',      isAnchor: true },
            { label: 'How it Works', href: '#how-it-works', isAnchor: true },
          ]).map(({ label, href, isAnchor, notifKey, isCta }) => (
            <li key={label}>
              {isAnchor
                ? <a href={href}
                    className="text-sm font-medium px-4 py-2 rounded-xl transition-all duration-200 block"
                    style={{ color: 'rgba(255,255,255,0.8)' }}
                    onMouseEnter={e => { e.currentTarget.style.backgroundColor = '#7c3aed'; e.currentTarget.style.color = 'white' }}
                    onMouseLeave={e => { e.currentTarget.style.backgroundColor = ''; e.currentTarget.style.color = 'rgba(255,255,255,0.8)' }}>
                    {label}
                  </a>
                : isCta
                  ? <Link to={href}
                      className="inline-flex items-center gap-1.5 text-sm font-bold px-4 py-2 rounded-full transition-all duration-200"
                      style={{ backgroundColor: 'var(--b-cta)', color: '#fff', boxShadow: '0 2px 12px rgba(250,129,18,0.4)' }}
                      onMouseEnter={e => e.currentTarget.style.backgroundColor = '#e07010'}
                      onMouseLeave={e => e.currentTarget.style.backgroundColor = 'var(--b-cta)'}>
                      + {label}
                    </Link>
                  : (() => {
                      const full = location.pathname + location.search
                      const active = href.includes('?') ? full === href : location.pathname === href
                      return (
                        <Link to={href}
                          className="relative inline-flex items-center gap-1.5 text-sm px-4 py-2 rounded-full transition-all duration-200"
                          style={{
                            color: active ? '#4C1D95' : 'rgba(255,255,255,0.9)',
                            backgroundColor: active ? 'rgba(255,255,255,0.95)' : 'transparent',
                            fontWeight: active ? 700 : 500,
                          }}
                          onMouseEnter={e => { if (!active) { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = 'white' } }}
                          onMouseLeave={e => { if (!active) { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.9)' } }}>
                          {label}
                          {notifKey && notifs[notifKey] > 0 && (
                            <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold text-white"
                              style={{ backgroundColor: '#7c3aed' }}>
                              {notifs[notifKey] > 9 ? '9+' : notifs[notifKey]}
                            </span>
                          )}
                        </Link>
                      )
                    })()
              }
            </li>
          ))}
        </ul>

        {/* Desktop CTAs */}
        <div className="hidden md:flex items-center gap-3 flex-shrink-0">
          {isLoggedIn ? (
            <>
            {/* ── Bell icon ── */}
            <div className="relative" ref={bellRef}>
              <button
                onClick={async () => {
                  setBellOpen(o => !o)
                  if (!bellOpen && unreadCount > 0) {
                    const { data: { user } } = await supabase.auth.getUser()
                    if (user) markAllRead(user.id)
                  }
                }}
                className="relative p-2 rounded-xl transition-colors focus:outline-none"
                style={{ color: 'rgba(255,255,255,0.8)' }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500" />
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 top-12 w-80 rounded-2xl shadow-2xl overflow-hidden z-50"
                  style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
                  <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: '#f3eeff' }}>
                    <p className="font-bold text-sm text-brand-dark">Notifications</p>
                    {inAppNotifs.length > 0 && (
                      <button className="text-xs font-medium" style={{ color: '#7c3aed' }}
                        onClick={async () => {
                          const { data: { user } } = await supabase.auth.getUser()
                          if (user) markAllRead(user.id)
                        }}>
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {inAppNotifs.length === 0 ? (
                      <div className="py-10 text-center">
                        <Bell className="w-8 h-8 mx-auto mb-2" style={{ color: 'rgba(15,0,32,0.15)' }} />
                        <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>No notifications yet</p>
                      </div>
                    ) : inAppNotifs.map(n => (
                      <div key={n.id} role="button" tabIndex={0}
                        onClick={() => openNotification(n)}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNotification(n) } }}
                        className="flex items-start gap-3 px-4 py-3 border-b last:border-0 transition-colors cursor-pointer hover:bg-purple-50 focus:outline-none focus-visible:bg-purple-50"
                        style={{ borderColor: '#e9d5ff', backgroundColor: n.read ? undefined : 'rgba(124,58,237,0.04)' }}>
                        <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                          style={{ backgroundColor: n.type === 'application_accepted' ? '#d1fae5' : n.type === 'application_rejected' ? '#fee2e2' : '#ede9fe' }}>
                          <span className="text-sm">
                            {n.type === 'application_accepted' ? '✓' : n.type === 'application_rejected' ? '✕' : n.type === 'safety_tip' ? '🔐' : n.type === 'profile_reminder' ? '✏️' : n.type === 'brand_first_campaign' ? '📣' : '📩'}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-brand-dark leading-snug">{n.title}</p>
                          <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'rgba(15,0,32,0.4)' }}>{n.body}</p>
                          <p className="text-[11px] mt-1" style={{ color: 'rgba(15,0,32,0.4)' }}>{new Date(n.created_at).toLocaleDateString()}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Separator */}
            <div style={{ width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.2)', flexShrink: 0 }} />

            {/* ── Avatar dropdown ── */}
            <div className="relative" ref={userRef}>
              <button onClick={() => setUserOpen(o => !o)} className="relative focus:outline-none flex items-center gap-1.5">
                <div className="relative">
                  <UserAvatar profile={profile} />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-green-400" style={{ boxShadow: '0 0 0 2px #4C1D95' }} />
                </div>
                <ChevronDown className="w-3.5 h-3.5" style={{ color: 'rgba(255,255,255,0.6)' }} />
              </button>

              {userOpen && (
                <div className="absolute right-0 top-12 w-56 rounded-2xl shadow-2xl overflow-hidden z-50"
                  style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
                  {/* Profile header */}
                  <div className="flex items-center gap-3 px-4 py-3 border-b" style={{ borderColor: '#f3eeff' }}>
                    <UserAvatar profile={profile} size="sm" />
                    <div className="min-w-0">
                      <p className="text-brand-dark font-bold text-sm truncate">{profile?.nickname || 'Your Profile'}</p>
                      {profile?.email && <p className="text-brand-dark/40 text-xs truncate">{profile.email}</p>}
                    </div>
                  </div>

                  {/* Nav items */}
                  <div className="py-1">
                    {(role === 'brand' ? BRAND_DROPDOWN : TALENT_DROPDOWN).filter(item => referralsOn || item.href !== '/creator/invite').map((item, i) => {
                      if (item.type === 'section') return (
                        <p key={i} className="px-4 pt-3 pb-0.5 text-[10px] font-bold tracking-widest uppercase" style={{ color: '#a78bfa' }}>{item.label}</p>
                      )
                      if (item.type === 'divider') return (
                        <div key={i} className="border-t mx-3 my-1" style={{ borderColor: '#f3eeff' }} />
                      )
                      const Icon = item.icon
                      return (
                        <Link key={item.label} to={item.href} onClick={() => setUserOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-sm text-brand-dark/70 font-medium w-full transition-colors"
                          onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.06)'}
                          onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                          <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#a78bfa' }} />
                          {item.label}
                        </Link>
                      )
                    })}
                    {role === 'brand' && hasCreatorAccess && (
                      <button
                        onClick={() => switchWorkspace('creator')}
                        disabled={switchingWorkspace}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-brand-dark/70 font-medium w-full transition-colors text-left disabled:opacity-60"
                        onMouseEnter={e => { if (!switchingWorkspace) e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.06)' }}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                        <ArrowLeftRight className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#a78bfa' }} />
                        {switchingWorkspace ? 'Switching…' : 'Switch to Creator Account'}
                      </button>
                    )}
                    {role === 'brand' && canAddCreator && (
                      <button
                        onClick={() => { setUserOpen(false); openCreatorSetup() }}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-brand-dark/70 font-medium w-full transition-colors text-left"
                        onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.06)' }}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                        <UserPlus className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#a78bfa' }} />
                        Add Creator Profile
                      </button>
                    )}
                    {role !== 'brand' && hasBrandAccess && (
                      <button
                        onClick={() => switchWorkspace('brand')}
                        disabled={switchingWorkspace}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-brand-dark/70 font-medium w-full transition-colors text-left disabled:opacity-60"
                        onMouseEnter={e => { if (!switchingWorkspace) e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.06)' }}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                        <ArrowLeftRight className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#a78bfa' }} />
                        {switchingWorkspace ? 'Switching…' : 'Switch to Brand Account'}
                      </button>
                    )}
                    {switchError && (
                      <p className="px-4 pb-2 text-xs" style={{ color: '#dc2626' }}>{switchError}</p>
                    )}
                  </div>

                  <div className="border-t" style={{ borderColor: '#f3eeff' }} />

                  {/* View public profile — hidden for brand role */}
                  {role !== 'brand' && (
                    <Link to={creatorPath({ handle: profile?.handle, id: profile?.id || localStorage.getItem('brandiór_user') })} target="_blank" rel="noopener noreferrer"
                      onClick={() => setUserOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full transition-colors"
                      style={{ color: '#7c3aed' }}
                      onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.06)'}
                      onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                      <Eye className="w-3.5 h-3.5" /> View Public Profile
                    </Link>
                  )}

                  {/* Log out */}
                  <button onClick={handleLogout}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full transition-colors"
                    style={{ color: '#F72585' }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = '#fff5f8'}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                    <LogOut className="w-3.5 h-3.5" /> Log Out
                  </button>
                </div>
              )}
            </div>
            </>
          ) : (
            /* ── Logged-out: login + join dropdown ── */
            <>
              <Link to="/login"
                className="text-sm text-white/80 hover:text-white font-medium px-4 py-2 rounded-xl transition-all duration-200"
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.15)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                Log in
              </Link>

              {/* Get Started / join dropdown — hidden on www (pre-launch) */}
              <div className="relative" ref={joinRef} style={IS_APP ? undefined : { display: 'none' }}>
                <button
                  onClick={() => setJoinOpen(o => !o)}
                  className="flex items-center gap-2 text-sm font-semibold px-5 py-2.5 rounded-full text-white transition-colors"
                  style={{ backgroundColor: 'var(--b-dark)' }}
                  onMouseEnter={e => e.currentTarget.style.backgroundColor = '#7c3aed'}
                  onMouseLeave={e => e.currentTarget.style.backgroundColor = 'var(--b-dark)'}>
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
                  </svg>
                  Get Started
                  <svg viewBox="0 0 24 24" className={`w-3.5 h-3.5 transition-transform ${joinOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </button>

                {joinOpen && (
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl overflow-hidden shadow-2xl z-50"
                    style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
                    <div className="p-2 space-y-1">
                      <Link to="/signup?role=talent" onClick={() => setJoinOpen(false)}
                        className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all"
                        onMouseEnter={e => e.currentTarget.style.backgroundColor = '#7c3aed'}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#F7258518' }}>
                          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="#F72585" strokeWidth="2">
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                          </svg>
                        </div>
                        <div>
                          <p className="font-bold text-sm text-brand-dark">Join as Talent</p>
                          <p className="text-xs text-brand-dark/40">Monetise your audience</p>
                        </div>
                      </Link>

                      <Link to="/signup?role=brand" onClick={() => setJoinOpen(false)}
                        className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all"
                        onMouseEnter={e => e.currentTarget.style.backgroundColor = '#7c3aed'}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: '#c084fc18' }}>
                          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="#c084fc" strokeWidth="2">
                            <path d="M3 3h18v4H3z"/><path d="M3 7v14h18V7"/><path d="M12 7v14"/>
                          </svg>
                        </div>
                        <div>
                          <p className="font-bold text-sm text-brand-dark">Join as Brand</p>
                          <p className="text-xs text-brand-dark/40">Find talents & launch campaigns</p>
                        </div>
                      </Link>
                    </div>
                    <div className="border-t mx-4" style={{ borderColor: '#f3eeff' }} />
                    <p className="text-center text-xs text-brand-dark/30 py-3">
                      Already have an account?{' '}
                      <Link to="/login" onClick={() => setJoinOpen(false)} className="font-semibold" style={{ color: '#c084fc' }}>Log in</Link>
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Mobile toggle */}
        <div className="md:hidden flex items-center flex-shrink-0">
          <button className="p-1" style={{ color: 'rgba(255,255,255,0.9)' }} onClick={() => setMobileOpen(!mobileOpen)}>
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 -z-10" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
          onClick={() => setMobileOpen(false)} aria-hidden="true" />
      )}
      {mobileOpen && (
        <div className="md:hidden px-4 py-4 pb-8 space-y-1 mt-2 mx-4 rounded-2xl overflow-y-auto max-h-[calc(100vh-6rem)] supports-[height:100dvh]:max-h-[calc(100dvh-6rem)]"
          style={{ backgroundColor: '#4C1D95', border: '1px solid rgba(255,255,255,0.15)', boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
                   overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}>
          {isLoggedIn ? (
            <>
              {/* Profile info */}
              <div className="flex items-center gap-3 px-3 py-3 mb-2 rounded-xl" style={{ backgroundColor: 'rgba(255,255,255,0.1)' }}>
                <UserAvatar profile={profile} size="sm" />
                <div className="min-w-0">
                  <p className="font-bold text-sm text-white truncate">{profile?.nickname || 'Your Profile'}</p>
                  <p className="text-xs truncate" style={{ color: 'rgba(255,255,255,0.55)' }}>{profile?.email || ''}</p>
                </div>
              </div>

              {/* Main nav links */}
              {(role === 'brand' ? BRAND_NAV : TALENT_NAV).map(({ label, href, notifKey, isCta }) => (
                isCta
                  ? <Link key={label} to={href} onClick={() => setMobileOpen(false)}
                      className="flex items-center justify-center gap-2 font-bold px-4 py-2.5 rounded-xl text-sm mb-1"
                      style={{ backgroundColor: '#FA8112', color: '#fff' }}>
                      + {label}
                    </Link>
                  : <Link key={label} to={href} onClick={() => setMobileOpen(false)}
                      className="flex items-center justify-between font-medium px-3 py-2.5 rounded-xl transition-all"
                      style={{ color: 'rgba(255,255,255,0.85)' }}
                      onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'}
                      onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                      {label}
                      {notifKey && notifs[notifKey] > 0 && (
                        <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: '#ef4444' }}>
                          {notifs[notifKey] > 9 ? '9+' : notifs[notifKey]}
                        </span>
                      )}
                    </Link>
              ))}

              <div className="h-px my-2" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }} />

              {/* Profile dropdown links */}
              {(role === 'brand' ? BRAND_DROPDOWN : TALENT_DROPDOWN).filter(item => referralsOn || item.href !== '/creator/invite').map((item, i) => {
                if (item.type === 'section') return (
                  <p key={i} className="px-3 pt-3 pb-0.5 text-[10px] font-bold tracking-widest uppercase" style={{ color: 'rgba(255,255,255,0.4)' }}>{item.label}</p>
                )
                if (item.type === 'divider') return (
                  <div key={i} className="h-px my-1" style={{ backgroundColor: 'rgba(255,255,255,0.1)' }} />
                )
                const Icon = item.icon
                return (
                  <Link key={item.label} to={item.href} onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all"
                    style={{ color: 'rgba(255,255,255,0.75)' }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                    <Icon className="w-4 h-4 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.5)' }} />
                    {item.label}
                  </Link>
                )
              })}

              {role === 'brand' && hasCreatorAccess && (
                <button
                  onClick={() => { setMobileOpen(false); switchWorkspace('creator') }}
                  disabled={switchingWorkspace}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium w-full transition-all disabled:opacity-60"
                  style={{ color: 'rgba(255,255,255,0.75)' }}
                  onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'}
                  onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                  <ArrowLeftRight className="w-4 h-4 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.5)' }} />
                  {switchingWorkspace ? 'Switching…' : 'Switch to Creator Account'}
                </button>
              )}
              {role === 'brand' && canAddCreator && (
                <button
                  onClick={() => { setMobileOpen(false); openCreatorSetup() }}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium w-full transition-all"
                  style={{ color: 'rgba(255,255,255,0.75)' }}
                  onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'}
                  onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                  <UserPlus className="w-4 h-4 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.5)' }} />
                  Add Creator Profile
                </button>
              )}
              {role !== 'brand' && hasBrandAccess && (
                <button
                  onClick={() => { setMobileOpen(false); switchWorkspace('brand') }}
                  disabled={switchingWorkspace}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium w-full transition-all disabled:opacity-60"
                  style={{ color: 'rgba(255,255,255,0.75)' }}
                  onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'}
                  onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                  <ArrowLeftRight className="w-4 h-4 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.5)' }} />
                  {switchingWorkspace ? 'Switching…' : 'Switch to Brand Account'}
                </button>
              )}
              {switchError && (
                <p className="px-3 pb-1 text-xs" style={{ color: '#fca5a5' }}>{switchError}</p>
              )}

              <div className="h-px my-2" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }} />

              <button onClick={() => { setMobileOpen(false); handleLogout() }}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium w-full transition-all"
                style={{ color: '#F72585' }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(247,37,133,0.1)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
                <LogOut className="w-4 h-4" /> Log Out
              </button>
            </>
          ) : (
            <>
              <Link to="/signup?role=talent" onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 font-bold text-white py-3 px-4 rounded-xl mb-2"
                style={{ backgroundColor: '#7c3aed' }}>
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
                Join as Talent
              </Link>
              <Link to="/signup?role=brand" onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 font-bold text-white py-3 px-4 rounded-xl mb-2"
                style={{ backgroundColor: '#7c3aed' }}>
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 3h18v4H3z"/><path d="M3 7v14h18V7"/><path d="M12 7v14"/>
                </svg>
                Join as Brand
              </Link>
              <Link to="/login" onClick={() => setMobileOpen(false)}
                className="block text-center font-medium py-2 transition-colors"
                style={{ color: 'rgba(255,255,255,0.7)' }}
                onMouseEnter={e => e.currentTarget.style.color = 'white'}
                onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.7)'}>
                Log in
              </Link>
            </>
          )}
        </div>
      )}

      {showCreatorSetup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center px-4" style={{ backgroundColor: 'rgba(14,0,32,0.6)' }}
          onClick={() => { if (!activatingCreator) setShowCreatorSetup(false) }}>
          <form onSubmit={activateCreatorProfile} onClick={e => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-black text-brand-dark mb-1">Add a creator profile</h2>
            <p className="text-sm text-brand-dark/50 mb-4">
              Work as a creator with this same account. Your brand account stays as it is, and you can switch between the two from this menu.
            </p>
            <label htmlFor="creator-handle" className="block text-xs font-semibold text-brand-dark/70 mb-1">Choose a creator username</label>
            <div className="flex items-center rounded-xl border px-3 mb-2" style={{ borderColor: '#e9d5ff' }}>
              <span className="text-brand-dark/40 text-sm">@</span>
              <input id="creator-handle" autoFocus value={creatorHandle}
                onChange={e => { setCreatorHandle(e.target.value); setCreatorSetupError('') }}
                maxLength={25} placeholder="yourname"
                className="flex-1 py-2.5 pl-1 text-sm outline-none bg-transparent text-brand-dark" />
            </div>
            {creatorSetupError && <p className="text-xs text-red-500 mb-2">{creatorSetupError}</p>}
            <div className="flex gap-2 mt-4">
              <button type="button" onClick={() => setShowCreatorSetup(false)} disabled={activatingCreator}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-brand-dark/60 border disabled:opacity-60" style={{ borderColor: '#e9d5ff' }}>
                Cancel
              </button>
              <button type="submit" disabled={activatingCreator}
                className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-60" style={{ backgroundColor: '#7c3aed' }}>
                {activatingCreator ? 'Adding…' : 'Add creator profile'}
              </button>
            </div>
          </form>
        </div>
      )}
    </nav>
  )
}
