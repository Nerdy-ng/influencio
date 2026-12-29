import { Routes, Route, Navigate, Outlet, useNavigate, useLocation, useParams } from 'react-router-dom'
import { useEffect, useState, lazy, Suspense } from 'react'
import { supabase } from './lib/supabase'
import ErrorBoundary from './components/ErrorBoundary'
import { getSetting, loadSettingsFromDB } from './lib/siteSettings'
import { loadLogosFromDB } from './lib/brandSettings'
import { loadThemeFromDB } from './lib/themeSettings'
import { resolveWorkspaceDestination } from './lib/workspace'
import AppFooter from './components/AppFooter'
import CreatorBottomNav from './components/CreatorBottomNav'
import SafetyTipNotifier from './components/creator/SafetyTipNotifier'
import CreatorDetailsGate from './components/creator/CreatorDetailsGate'
import { getMyRoutingProfile } from './lib/profile'
import { rememberAccountBlockedFromUrl } from './lib/accountStatus'
import CookieConsent from './components/CookieConsent'

// Wraps React.lazy so that a stale-chunk 404 (after a Vercel redeploy) silently
// reloads the page once instead of showing the ErrorBoundary. A sessionStorage flag
// prevents an infinite reload loop if the problem persists after the reload.
function lazyRetry(factory) {
  return lazy(() =>
    factory()
      .then(mod => { sessionStorage.removeItem('_chunk_reload'); return mod })
      .catch(err => {
        if (!sessionStorage.getItem('_chunk_reload')) {
          sessionStorage.setItem('_chunk_reload', '1')
          window.location.reload()
          return new Promise(() => {}) // never resolves — reload takes over
        }
        throw err
      })
  )
}

const Navbar = lazyRetry(() => import('./components/Navbar'))

// Capture at module load time — before Supabase processes/strips the ?code= parameter.
// This is the only reliable way to detect a password-recovery link click.
const STARTED_WITH_RECOVERY = (
  new URLSearchParams(window.location.search).has('code') ||
  new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'
)
// Same moment: Google sign-in for a suspended/banned/deleted account returns with error_code=user_banned,
// which the redirect to /login would drop. The login page shows the "account unavailable" message.
rememberAccountBlockedFromUrl()

// Domain routing — app.brandior.africa is the web app, www.brandior.africa is marketing/SEO.
// localhost/127.0.0.1 behave as app domain so all routes work during development.
const IS_APP = ['app.brandior.africa', 'localhost', '127.0.0.1'].includes(window.location.hostname)
const APP_URL = 'https://app.brandior.africa'
const WWW_URL = 'https://www.brandior.africa'

const ComingSoon      = lazyRetry(() => import('./pages/ComingSoon'))
const Landing         = lazyRetry(() => import('./pages/Landing'))
const TalentLanding   = lazyRetry(() => import('./pages/TalentLanding'))
const BrandLanding    = lazyRetry(() => import('./pages/BrandLanding'))
const SignupPage      = lazyRetry(() => import('./pages/SignupPage'))
const LoginPage       = lazyRetry(() => import('./pages/LoginPage'))
const TalentDashboard = lazyRetry(() => import('./pages/TalentDashboard'))
const TalentProfilePage = lazyRetry(() => import('./pages/TalentProfilePage'))
const BrandDashboard       = lazyRetry(() => import('./pages/BrandDashboard'))
const BrandFindCreatorsPage  = lazyRetry(() => import('./pages/BrandFindCreatorsPage'))
const BrandCampaignsPage     = lazyRetry(() => import('./pages/BrandCampaignsPage'))
const CreatorFindWorkPage    = lazyRetry(() => import('./pages/CreatorFindWorkPage'))
const CampaignDetailPage     = lazyRetry(() => import('./pages/CampaignDetailPage'))
const CollabBriefPage  = lazyRetry(() => import('./pages/CollabBriefPage'))
const CollabReviewPage = lazyRetry(() => import('./pages/CollabReviewPage'))
const AdminLogin      = lazyRetry(() => import('./pages/admin/AdminLogin'))
const AdminPanel      = lazyRetry(() => import('./pages/admin/AdminPanel'))
const ManagerPanel    = lazyRetry(() => import('./pages/admin/ManagerPanel'))
const StaffPanel      = lazyRetry(() => import('./pages/admin/StaffPanel'))
const LegalPage       = lazyRetry(() => import('./pages/LegalPage'))
const CampaignAlertsUnsubscribePage = lazyRetry(() => import('./pages/CampaignAlertsUnsubscribePage'))
const AboutPage       = lazyRetry(() => import('./pages/AboutPage'))
const ContactPage     = lazyRetry(() => import('./pages/ContactPage'))
const HowItWorksPage  = lazyRetry(() => import('./pages/HowItWorksPage'))
const ConfirmedPage           = lazyRetry(() => import('./pages/ConfirmedPage'))
const ForgotPasswordPage      = lazyRetry(() => import('./pages/ForgotPasswordPage'))
const ResetPasswordPage       = lazyRetry(() => import('./pages/ResetPasswordPage'))
const WorkspaceSelectorPage   = lazyRetry(() => import('./pages/WorkspaceSelectorPage'))
const CreatorRateCardPage     = lazyRetry(() => import('./pages/CreatorRateCardPage'))
const CreatorTransactionsPage = lazyRetry(() => import('./pages/CreatorTransactionsPage'))
const CreatorPayoutPage       = lazyRetry(() => import('./pages/CreatorPayoutPage'))
const CreatorSupportPage      = lazyRetry(() => import('./pages/CreatorSupportPage'))
const CreatorInvitePage       = lazyRetry(() => import('./pages/CreatorInvitePage'))
const CreatorSettingsPage     = lazyRetry(() => import('./pages/CreatorSettingsPage'))
const CreatorProfilePage      = lazyRetry(() => import('./pages/CreatorProfilePage'))
const CreatorPortfolioPage    = lazyRetry(() => import('./pages/CreatorPortfolioPage'))
const CreatorCollabsPage      = lazyRetry(() => import('./pages/CreatorCollabsPage'))
const CreatorPitchesPage      = lazyRetry(() => import('./pages/CreatorPitchesPage'))
const CreatorMessagesPage     = lazyRetry(() => import('./pages/CreatorMessagesPage'))

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#f3eeff' }}>
      <div className="w-8 h-8 rounded-full border-4 border-purple-200 border-t-purple-600 animate-spin" />
    </div>
  )
}

function AppShell({ children }) {
  return (
    <>
      {children}
      <AppFooter />
    </>
  )
}

// Immediately navigates the browser to a different domain (not React Router — full page replace).
// Pass keepSearch=true to forward the current query string (e.g. ?role=talent).
function CrossDomainRedirect({ to, keepSearch }) {
  const { search } = useLocation()
  useEffect(() => { window.location.replace(to + (keepSearch && search ? search : '')) }, [])
  return <PageLoader />
}

// Like CrossDomainRedirect but substitutes :param tokens from the current route match.
function ParamRedirect({ baseUrl, path }) {
  const params = useParams()
  const resolved = path.replace(/:(\w+)/g, (_, k) => encodeURIComponent(params[k] || ''))
  useEffect(() => { window.location.replace(baseUrl + resolved) }, [])
  return <PageLoader />
}

function MaintenanceGate({ children }) {
  const location = useLocation()
  const [maintenance, setMaintenance] = useState(() => getSetting('maintenanceMode'))
  const [platformName, setPlatformName] = useState(() => getSetting('platformName'))

  useEffect(() => {
    function onUpdate(e) {
      if (e.detail?.key === 'maintenanceMode') setMaintenance(e.detail.value)
      if (e.detail?.key === 'platformName') setPlatformName(e.detail.value)
    }
    window.addEventListener('brandior:settings-updated', onUpdate)
    return () => window.removeEventListener('brandior:settings-updated', onUpdate)
  }, [])

  const isAdmin = location.pathname.startsWith('/admin')
  if (maintenance && !isAdmin) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-center px-6" style={{ backgroundColor: '#0a0a0a' }}>
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6" style={{ backgroundColor: '#4c1d95' }}>
          <svg className="w-8 h-8 text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
          </svg>
        </div>
        <h1 className="text-3xl font-bold text-white mb-3">{platformName} is under maintenance</h1>
        <p className="text-white/40 text-base max-w-md">We're making some improvements. We'll be back shortly. Thank you for your patience.</p>
      </div>
    )
  }
  return children
}

// Logged-out → show the page. Logged-in → send to role home.
// Exception: allow /signup?step=complete for new Google users to complete profile.
function PublicOnly({ children }) {
  if (localStorage.getItem('brandiór_user')) {
    const params = new URLSearchParams(window.location.search)
    if (params.get('step') === 'complete') return children  // profile completion allowed while logged in
    const role = localStorage.getItem('brandiór_role')
    // Landing "Hire Talents" button: a logged-in brand wants to browse creators, not the dashboard
    if (params.get('intent') === 'hire' && role === 'brand') return <Navigate to="/brand/find-creators" replace />
    return <Navigate to={role === 'talent' ? '/creator/find-work' : '/brand-dashboard'} replace />
  }
  return children
}

// Logged-in → show the page. Logged-out → redirect to /login. Recovery session → reset page only.
// requiredWorkspace: 'brand' | 'creator' — when set, redirects to the correct dashboard if the
// stored workspace doesn't match, blocking direct URL navigation without the right capability.
function PrivateRoute({ children, isRecoverySession, requiredWorkspace }) {
  if (isRecoverySession) return <Navigate to="/reset-password" replace />
  if (!localStorage.getItem('brandiór_user')) return <Navigate to="/login" replace />
  if (requiredWorkspace) {
    const ws   = localStorage.getItem('brandiór_workspace')
    const role = localStorage.getItem('brandiór_role')
    // Use stored workspace if available; fall back to role for pre-migration sessions
    const effectiveWs = ws || (role === 'brand' ? 'brand' : role === 'talent' ? 'creator' : null)
    if (effectiveWs && effectiveWs !== requiredWorkspace) {
      return <Navigate to={effectiveWs === 'brand' ? '/brand-dashboard' : '/creator/find-work'} replace />
    }
  }
  return children
}

function RootRoute() {
  if (!IS_APP) return <Landing />
  const user = localStorage.getItem('brandiór_user')
  if (user) {
    // A new Google user is mid profile-completion: two auth events fire on the OAuth return and
    // the second re-rendered "/" here, overriding the redirect to the completion step.
    const completing = sessionStorage.getItem('brandiór_completing')
    if (completing) return <Navigate to={completing} replace />
    const role = localStorage.getItem('brandiór_role')
    return <Navigate to={role === 'talent' ? '/creator/find-work' : '/brand-dashboard'} replace />
  }
  return <Navigate to="/login" replace />
}

const PUBLIC_PATHS = ['/', '/for-talents', '/for-brands', '/signup', '/login']
const ADMIN_PATHS = ['/admin', '/admin/login', '/admin/manager', '/admin/staff']

export default function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const [authReady, setAuthReady] = useState(!!localStorage.getItem('brandiór_user'))
  const [isRecoverySession, setIsRecoverySession] = useState(false)

  // Load logos, theme colours, and platform settings from DB on startup
  useEffect(() => { loadLogosFromDB(); loadThemeFromDB(); loadSettingsFromDB() }, [])


  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (window.location.pathname.startsWith('/admin')) { setAuthReady(true); return }
      // Recovery link clicked — lock session to /reset-password only, no dashboard access
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoverySession(true)
        setAuthReady(true)
        navigate('/reset-password', { replace: true })
        return
      }
      if (location.pathname === '/reset-password') { setAuthReady(true); return }
      if (session) {
        const metaRole = session.user.app_metadata?.role

        if (event === 'PASSWORD_RECOVERY') {
          setAuthReady(true)
          return
        } else if (event === 'SIGNED_IN') {
          if (location.pathname === '/reset-password') { setAuthReady(true); return }
          // SIGNED_IN fires as part of the recovery code exchange — PASSWORD_RECOVERY follows next.
          // Supabase strips ?code= from the URL before events fire, so check the module-level flag.
          if (STARTED_WITH_RECOVERY) {
            navigate('/reset-password', { replace: true })
            setAuthReady(true)
            return
          }
          localStorage.setItem('brandiór_user', session.user.id)
          // Pick up role the user selected before Google OAuth redirect
          const pendingRole = sessionStorage.getItem('brandiór_pending_role')
          const isNewSignup  = sessionStorage.getItem('brandiór_new_signup') === '1'
          if (pendingRole) {
            sessionStorage.removeItem('brandiór_pending_role')
            sessionStorage.removeItem('brandiór_new_signup')
            const serverRole = session.user.app_metadata?.role
            // A new Google sign-up must go through profile completion (it saves their name).
            // serverRole can't tell new from returning users: the database assigns every new
            // account a role at creation (lock_role_on_signup), so checking it first sent every
            // new Google user straight to the dashboard with no name saved.
            if (isNewSignup && !session.user.user_metadata?.profile_complete) {
              localStorage.setItem('brandiór_role', pendingRole)
              const completeUrl = `/signup?step=complete&oauth=1&role=${pendingRole}`
              sessionStorage.setItem('brandiór_completing', completeUrl)   // cleared on Complete / Skip / logout
              navigate(completeUrl, { replace: true })
            } else if (serverRole) {
              // Existing user: route via server-authoritative profile capabilities
              // active_workspace is owner-only: read via get_my_private_profile() (getMyRoutingProfile)
              const profile = await getMyRoutingProfile(session.user.id)
              const dest = resolveWorkspaceDestination(profile, serverRole)
              if (dest.workspace) localStorage.setItem('brandiór_workspace', dest.workspace)
              localStorage.setItem('brandiór_role', dest.role)
              navigate(dest.path, { replace: true })
            } else {
              // Returning Google user with no server role assigned: use their pending role
              localStorage.setItem('brandiór_role', pendingRole)
              navigate(pendingRole === 'brand' ? '/brand-dashboard' : '/dashboard', { replace: true })
            }
          } else if (!localStorage.getItem('brandiór_role')) {
            if (metaRole) {
              const profileComplete = session.user.user_metadata?.profile_complete
              // Email signup users filled their profile during registration — bypass step=complete
              const isEmailSignup = session.user.app_metadata?.provider === 'email' ||
                                    (session.user.identities?.length === 1 &&
                                     session.user.identities[0]?.provider === 'email')
              if (!profileComplete && !isEmailSignup) {
                localStorage.setItem('brandiór_role', metaRole)
                const completeUrl = `/signup?step=complete&oauth=1&role=${metaRole}`
                sessionStorage.setItem('brandiór_completing', completeUrl)
                navigate(completeUrl, { replace: true })
              } else {
                // active_workspace is owner-only: read via get_my_private_profile() (getMyRoutingProfile)
                const profile = await getMyRoutingProfile(session.user.id)
                const dest = resolveWorkspaceDestination(profile, metaRole)
                if (dest.workspace) localStorage.setItem('brandiór_workspace', dest.workspace)
                localStorage.setItem('brandiór_role', dest.role)
                navigate(dest.path, { replace: true })
              }
            } else {
              // No app_metadata role yet — fall back to user_metadata.role for email signups
              const userMetaRole = session.user.user_metadata?.role
              if (userMetaRole) {
                const dest = resolveWorkspaceDestination(null, userMetaRole)
                if (dest.workspace) localStorage.setItem('brandiór_workspace', dest.workspace)
                localStorage.setItem('brandiór_role', dest.role)
                navigate(dest.path, { replace: true })
              } else {
                navigate('/signup?step=role&oauth=1', { replace: true })
              }
            }
          }
        } else if (event === 'INITIAL_SESSION') {
          // Don't process initial session if it came from a recovery link
          if (STARTED_WITH_RECOVERY) { setAuthReady(true); return }
          localStorage.setItem('brandiór_user', session.user.id)
          const hasRole      = !!localStorage.getItem('brandiór_role')
          const hasWorkspace = !!localStorage.getItem('brandiór_workspace')
          if (!hasRole || !hasWorkspace) {
            // Fetch profile to populate role and/or workspace if missing
            // active_workspace is owner-only: read via get_my_private_profile() (getMyRoutingProfile)
            const profile = await getMyRoutingProfile(session.user.id)
            if (!hasRole) {
              const dest = resolveWorkspaceDestination(profile, metaRole)
              if (!profile && !metaRole) {
                navigate('/signup?step=role&oauth=1', { replace: true })
              } else {
                if (dest.workspace) localStorage.setItem('brandiór_workspace', dest.workspace)
                localStorage.setItem('brandiór_role', dest.role)
              }
            } else if (!hasWorkspace && profile?.active_workspace) {
              localStorage.setItem('brandiór_workspace', profile.active_workspace)
            }
          }
        }
      } else {
        const wasLoggedIn = !!localStorage.getItem('brandiór_user')
        localStorage.removeItem('brandiór_user')
        localStorage.removeItem('brandiór_role')
        localStorage.removeItem('brandiór_workspace')
        setIsRecoverySession(false)
        if (wasLoggedIn) navigate('/login', { replace: true })
      }
      setAuthReady(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  // Show spinner only on first load when we have no cached auth state
  if (!authReady) return <PageLoader />

  return (
    <ErrorBoundary>
    <MaintenanceGate>
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Root — www shows ComingSoon; app redirects to marketplace or dashboard */}
        <Route path="/" element={<RootRoute />} />

        {/* ── Marketing / SEO — www.brandior.africa only ────────────────────── */}
        <Route path="/preview"
          element={IS_APP ? <CrossDomainRedirect to={`${WWW_URL}/preview`} /> : <Landing />} />
        <Route path="/for-talents"
          element={IS_APP ? <CrossDomainRedirect to={`${WWW_URL}/for-talents`} /> : <TalentLanding />} />
        <Route path="/for-brands"
          element={IS_APP ? <CrossDomainRedirect to={`${WWW_URL}/for-brands`} /> : <BrandLanding />} />
        <Route path="/about"
          element={IS_APP ? <CrossDomainRedirect to={`${WWW_URL}/about`} /> : <AboutPage />} />
        <Route path="/contact"
          element={IS_APP ? <CrossDomainRedirect to={`${WWW_URL}/contact`} /> : <ContactPage />} />
        <Route path="/how-it-works"
          element={IS_APP ? <CrossDomainRedirect to={`${WWW_URL}/how-it-works`} /> : <HowItWorksPage />} />
        <Route path="/pricing"
          // No pricing page — old /pricing links go to the homepage
          element={IS_APP ? <CrossDomainRedirect to={WWW_URL} /> : <Navigate to="/" replace />} />

        {/* ── Auth — app.brandior.africa only; www redirects straight to app ── */}
        <Route path="/login"
          element={IS_APP
            ? <PublicOnly><LoginPage /></PublicOnly>
            : <CrossDomainRedirect to={`${APP_URL}/login`} keepSearch />} />
        <Route path="/signup"
          element={IS_APP
            ? <PublicOnly><SignupPage /></PublicOnly>
            : <CrossDomainRedirect to={`${APP_URL}/signup`} keepSearch />} />
        <Route path="/signup/brand"
          element={IS_APP
            ? <PublicOnly><SignupPage /></PublicOnly>
            : <CrossDomainRedirect to={`${APP_URL}/signup/brand`} />} />
        <Route path="/signup/creator"
          element={IS_APP
            ? <PublicOnly><SignupPage /></PublicOnly>
            : <CrossDomainRedirect to={`${APP_URL}/signup/creator`} />} />
        <Route path="/forgot-password"
          element={IS_APP
            ? <ForgotPasswordPage />
            : <CrossDomainRedirect to={`${APP_URL}/forgot-password`} />} />
        <Route path="/reset-password"
          element={IS_APP
            ? <ResetPasswordPage />
            : <CrossDomainRedirect to={`${APP_URL}/reset-password`} />} />
        <Route path="/confirmed"
          element={IS_APP
            ? <ConfirmedPage />
            : <CrossDomainRedirect to={`${APP_URL}/confirmed`} />} />

        {/* ── App pages — app.brandior.africa only ───────────────────────────── */}
        <Route path="/marketplace"
          element={IS_APP
            ? <Navigate to="/brand/find-creators" replace />
            : <CrossDomainRedirect to={`${APP_URL}/brand/find-creators`} />} />
        <Route path="/creators/:handle"
          element={IS_APP
            ? <AppShell><TalentProfilePage /></AppShell>
            : <ParamRedirect baseUrl={APP_URL} path="/creators/:handle" />} />
        <Route path="/marketplace/:handle"
          element={IS_APP
            ? <Navigate to="/brand/find-creators" replace />
            : <CrossDomainRedirect to={`${APP_URL}/brand/find-creators`} />} />
        <Route path="/workspace-select"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession}><AppShell><WorkspaceSelectorPage /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/workspace-select`} />} />
        <Route path="/dashboard"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="creator"><AppShell><TalentDashboard /><CreatorBottomNav /><SafetyTipNotifier /><CreatorDetailsGate /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/dashboard`} />} />
        <Route path="/brand-dashboard"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="brand"><AppShell><BrandDashboard /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/brand-dashboard`} />} />
        {/* ── Creator pages — Navbar persists across all /creator/* navigations ─ */}
        <Route
          path="/creator"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="creator">
                <><Navbar /><Outlet /><AppFooter /><CreatorBottomNav /><SafetyTipNotifier /><CreatorDetailsGate /></>
              </PrivateRoute>
            : <Outlet />}
        >
          <Route path="find-work"       element={IS_APP ? <CreatorFindWorkPage />    : <CrossDomainRedirect to={`${APP_URL}/creator/find-work`} />} />
          <Route path="rate-card"       element={IS_APP ? <CreatorRateCardPage />    : <CrossDomainRedirect to={`${APP_URL}/creator/rate-card`} />} />
          <Route path="transactions"    element={IS_APP ? <CreatorTransactionsPage />: <CrossDomainRedirect to={`${APP_URL}/creator/transactions`} />} />
          <Route path="payout-settings" element={IS_APP ? <CreatorPayoutPage />      : <CrossDomainRedirect to={`${APP_URL}/creator/payout-settings`} />} />
          <Route path="support"         element={IS_APP ? <CreatorSupportPage />     : <CrossDomainRedirect to={`${APP_URL}/creator/support`} />} />
          <Route path="invite"          element={IS_APP ? <CreatorInvitePage />      : <CrossDomainRedirect to={`${APP_URL}/creator/invite`} />} />
          <Route path="settings"        element={IS_APP ? <CreatorSettingsPage />    : <CrossDomainRedirect to={`${APP_URL}/creator/settings`} />} />
          <Route path="profile"         element={IS_APP ? <CreatorProfilePage />     : <CrossDomainRedirect to={`${APP_URL}/creator/profile`} />} />
          <Route path="portfolio"       element={IS_APP ? <CreatorPortfolioPage />   : <CrossDomainRedirect to={`${APP_URL}/creator/portfolio`} />} />
          <Route path="collabs"         element={IS_APP ? <CreatorCollabsPage />     : <CrossDomainRedirect to={`${APP_URL}/creator/collabs`} />} />
          <Route path="pitches"         element={IS_APP ? <CreatorPitchesPage />     : <CrossDomainRedirect to={`${APP_URL}/creator/pitches`} />} />
          <Route path="messages"        element={IS_APP ? <CreatorMessagesPage />    : <CrossDomainRedirect to={`${APP_URL}/creator/messages`} />} />
        </Route>
        <Route path="/campaigns/:id"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession}><AppShell><CampaignDetailPage /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/campaigns`} />} />
        <Route path="/brand/find-creators"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="brand"><AppShell><BrandDashboard /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/brand/find-creators`} />} />
        <Route path="/brand/post-campaign"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="brand"><AppShell><BrandDashboard /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/brand/post-campaign`} />} />
        <Route path="/brand/my-campaigns"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="brand"><AppShell><BrandCampaignsPage /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/brand/my-campaigns`} />} />
        <Route path="/brand/my-campaigns/:id"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="brand"><AppShell><BrandCampaignsPage /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/brand/my-campaigns`} />} />
        <Route path="/brand/my-campaigns/:id/pitches"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="brand"><AppShell><BrandCampaignsPage /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/brand/my-campaigns`} />} />
        <Route path="/collab/brief"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="brand"><AppShell><CollabBriefPage /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/collab/brief`} />} />
        <Route path="/collab/review"
          element={IS_APP
            ? <PrivateRoute isRecoverySession={isRecoverySession} requiredWorkspace="brand"><AppShell><CollabReviewPage /></AppShell></PrivateRoute>
            : <CrossDomainRedirect to={`${APP_URL}/collab/review`} />} />

        {/* ── Admin — app.brandior.africa only (vercel.json redirects www→app) ─ */}
        <Route path="/admin/login"   element={<AdminLogin />} />
        <Route path="/admin"         element={<AdminPanel />} />
        <Route path="/admin/manager" element={<ManagerPanel />} />
        <Route path="/admin/staff"   element={<StaffPanel />} />

        {/* ── Legal — available on both domains ──────────────────────────────── */}
        <Route path="/terms"          element={<LegalPage />} />
        <Route path="/privacy"        element={<LegalPage />} />
        <Route path="/alerts/unsubscribe" element={<CampaignAlertsUnsubscribePage />} />
        <Route path="/cookies"        element={<LegalPage />} />
        <Route path="/acceptable-use" element={<LegalPage />} />
      </Routes>
    </Suspense>
    <CookieConsent />
    </MaintenanceGate>
    </ErrorBoundary>
  )
}
