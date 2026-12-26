import { useState, useEffect, useCallback, useRef } from 'react'
import { getCreatorTier } from '../lib/creatorTiers'
import { displayLocation } from '../lib/creatorFilterLogic'
import { Link, useSearchParams, useNavigate, useLocation } from 'react-router-dom'
const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '');
import { logout } from '../lib/logout'
import { getLogo } from '../lib/brandSettings'
import { searchLocations, locationMatches } from '../lib/locationData'
import {
  LayoutDashboard, ShoppingBag, CheckCircle, Wallet, Settings,
  Bell, ChevronDown, ChevronRight, X, AlertCircle, Shield, Loader2,
  ExternalLink, Download, RotateCcw, Zap, Award, Lock, Menu, Mail, Heart, MapPin, Star, Users, Search, UserPlus, LogOut,
  Inbox, Clock, ThumbsUp, ThumbsDown, MessageSquare, FileText, TrendingUp, Send, ArrowLeftRight,
  Plus, CreditCard, ArrowUpRight, ArrowDownLeft, Megaphone, ChevronLeft,
} from 'lucide-react'
import MessagingPanel from '../components/MessagingPanel'
import AnnouncementBanner from '../components/AnnouncementBanner'
import BrandBottomNav from '../components/BrandBottomNav'
import PromoCodeRedeemer from '../components/PromoCodeRedeemer'
import InviteTab from '../components/InviteTab'
import { useFeatureEnabled, useCampaignCardPay } from '../lib/siteSettings'
import { useFavorites, findImportableCreators, importCreators, markImportDone } from '../hooks/useFavorites'
import { supabase } from '../lib/supabase'
import { formatDeadline, isPastDeadline } from '../lib/deadline'
import { createNotification, sendNotificationEmail } from '../lib/notifications'
import { saveProfile, getMyFullProfile, getMyPrivateProfile, updateOwnProfile } from '../lib/profile'
import { getBrandAnalytics } from '../lib/analytics'
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import OnboardingTour from '../components/OnboardingTour'
import { BrandFindCreatorsContent } from './BrandFindCreatorsPage'
import Navbar from '../components/Navbar'
import { creatorPath } from '../utils/creatorPath'
import { openRubiesCheckout, checkoutOutcome } from '../lib/rubiesCheckout'
import { useBrandFeeQuote, useBrandFeeRate, allInPrice, SERVICE_FEE_LABEL } from '../lib/fees'

// "From ₦…" on creator cards: the creator's lowest price plus this brand's service fee (all-in), so the first
// price a brand sees is what it pays. Falls back to the creator's price until the brand's rate is known.
function AllInFrom({ amount, className, style }) {
  const rate = useBrandFeeRate()
  const n = Number(amount) || 0
  return <span className={className} style={style} title={rate ? 'Includes service fee' : undefined}>From ₦{allInPrice(n, rate).toLocaleString('en')}</span>
}

// 2FA (TOTP) UI is hidden: TOTP MFA isn't enabled in the Supabase project yet. Flip to true once it is.
const SHOW_TWO_FACTOR = false

const pink = '#F72585'
const darkPurple = '#4c1d95'
const purple = '#7c3aed'

function formatNGN(n) {
  return '₦' + Number(n || 0).toLocaleString('en')
}

function timeAgo(dateStr) {
  if (!dateStr) return ''
  const diff = Date.now() - new Date(dateStr).getTime()
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor(diff / 3600000)
  const mins = Math.floor(diff / 60000)
  if (days > 6) return new Date(dateStr).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })
  if (days > 0) return `${days}d ago`
  if (hours > 0) return `${hours}h ago`
  if (mins > 0) return `${mins}m ago`
  return 'Just now'
}

const STATUS_CONFIG = {
  pending: { label: 'Pending Payment', bg: '#fef9c3', color: '#854d0e', border: '#fde047' },
  in_progress: { label: 'In Progress', bg: '#dbeafe', color: '#1e40af', border: '#93c5fd' },
  delivered: { label: 'Delivered', bg: '#dcfce7', color: '#166534', border: '#86efac' },
  revision_requested: { label: 'Revision Pending', bg: '#ffedd5', color: '#9a3412', border: '#fdba74' },
  completed: { label: 'Completed', bg: '#f0fdf4', color: '#15803d', border: '#86efac' },
  cancellation_requested: { label: 'Cancellation pending', bg: '#f3f4f6', color: 'rgba(15,0,32,0.55)', border: '#e5e7eb' },
  cancelled: { label: 'Cancelled', bg: '#fef2f2', color: '#991b1b', border: '#fca5a5' },
}

const STEPS       = ['Hired', 'In Progress', 'Submitted', 'Approved']
const STEP_COLORS = ['#10b981', '#f59e0b', '#be185d', '#a855f7']
function stepIndex(status) {
  if (status === 'pending')            return 0
  if (status === 'in_progress')        return 1
  if (status === 'revision_requested') return 1
  if (status === 'delivered')          return 2
  if (status === 'completed')          return 3
  return 0
}

function CollabStepper({ status }) {
  const step = stepIndex(status)
  return (
    <div className="flex items-start w-full mt-3">
      {STEPS.map((label, i) => {
        const done   = i < step
        const active = i === step
        const col    = STEP_COLORS[i]
        return (
          <div key={label} className="flex items-start" style={{ flex: i < STEPS.length - 1 ? '1' : 'none', minWidth: 0 }}>
            <div className="flex flex-col items-center gap-1 flex-shrink-0">
              <div style={{
                width:  active ? 10 : 7,
                height: active ? 10 : 7,
                borderRadius: '50%',
                backgroundColor: active ? col : done ? col : '#e9d5ff',
                boxShadow: active ? `0 0 0 3px ${col}22` : 'none',
                flexShrink: 0,
              }} />
              <span style={{
                fontSize: 9,
                fontWeight: active ? 800 : done ? 700 : 500,
                color: active ? col : done ? col + 'bb' : 'rgba(15,0,32,0.3)',
                lineHeight: 1,
                whiteSpace: 'nowrap',
              }}>{label}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div style={{
                flex: 1, height: 1.5, marginTop: 4.5,
                marginLeft: 4, marginRight: 4, borderRadius: 1,
                backgroundColor: done ? col + '50' : '#e9d5ff',
              }} />
            )}
          </div>
        )
      })}
    </div>
  )
}

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending
  return (
    <span
      className="text-xs font-semibold px-2.5 py-1 rounded-full border"
      style={{ backgroundColor: cfg.bg, color: cfg.color, borderColor: cfg.border }}
    >
      {cfg.label}
    </span>
  )
}

// Payment modal
function PaymentModal({ order, onClose, onSuccess }) {
  const [step, setStep] = useState('confirm') // confirm → processing → confirming → success
  const [payError, setPayError] = useState('')
  const [walletBalance, setWalletBalance] = useState(null)   // null = still loading
  const [identityVerified, setIdentityVerified] = useState(null)
  const busyRef = useRef(false)
  // The collab's price + service fee (Brandior fee), quoted by the server; collab-pay charges exactly this and refuses otherwise.
  const { quote, error: quoteError } = useBrandFeeQuote(Number(order.total) || 0)
  // Card option for campaign hires is gated off for everyone until it's live-tested.
  const brandUid = (typeof localStorage !== 'undefined' && localStorage.getItem('brandiór_user')) || null
  const cardEnabled = useCampaignCardPay(brandUid)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const { data: priv } = await getMyPrivateProfile()
        if (live) {
          setWalletBalance(Number(priv?.wallet_balance ?? 0))
          // identity_verified comes from the same private-profile RPC (column RLS blocks a direct profiles read)
          setIdentityVerified(priv?.identity_verified == null ? null : !!priv.identity_verified)
        }
      } catch { if (live) setWalletBalance(0) }
    })()
    return () => { live = false }
  }, [])

  const total     = quote?.total ?? null
  const balance   = Number(walletBalance ?? 0)
  const hasEnough = total != null && balance >= total
  const shortfall = total != null ? Math.max(0, total - balance) : 0

  async function refreshBalance() {
    try { const { data } = await getMyPrivateProfile(); setWalletBalance(Number(data?.wallet_balance ?? 0)) } catch { /* ignore */ }
  }

  // Pay the hire from the brand's Wallet (funds already there). Returns true on success, else sets payError.
  async function payFromWalletNow() {
    const { data, error } = await supabase.functions.invoke('collab-pay', {
      body: { collab_id: order._id, total_amount: quote.total },
    })
    if (error || !data?.ok) {
      let body = data
      try { if (!body?.error) body = await error?.context?.json?.() } catch { /* no body */ }
      setPayError(body?.error === 'price_mismatch'
        ? `The amount has changed to ${formatNGN(body.expected)}. Please close and pay again.`
        : body?.error === 'Insufficient wallet balance'
          ? `Your Wallet has ${formatNGN(body.available)}. Add ${formatNGN(body.shortfall)} to pay ${formatNGN(body.required)}.`
          : body?.error === 'kyc_required'
            ? 'Please complete your ID verification before paying.'
            : (body?.error || 'Payment failed. Please try again.'))
      return false
    }
    return true
  }

  async function handleWalletPay() {
    if (!quote || busyRef.current) return
    setPayError(''); setStep('processing')
    const ok = await payFromWalletNow()
    if (!ok) { setStep('confirm'); return }
    setStep('success')
    setTimeout(() => { onSuccess(order._id); onClose() }, 1500)
  }

  // Poll the Wallet until the card top-up has been credited (Rubies webhook), up to ~2 minutes.
  async function waitForWalletCredit(target) {
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 3000))
      try { const { data } = await getMyPrivateProfile(); const bal = Number(data?.wallet_balance ?? 0); if (bal >= target) { setWalletBalance(bal); return true } }
      catch { /* keep polling */ }
    }
    return false
  }

  // Top up `cardAmount` by card, then pay the hire from the Wallet. Safe failure: the money stays in the Wallet.
  async function handleCardPay(cardAmount) {
    if (!quote || busyRef.current) return
    if (identityVerified === false) { setPayError('Please complete your ID verification before paying.'); return }
    busyRef.current = true
    setPayError(''); setStep('processing')
    // Capture the starting balance so we wait for THIS top-up to land — never pay before the card money arrives.
    let startBal = balance
    try { const { data } = await getMyPrivateProfile(); startBal = Number(data?.wallet_balance ?? startBal) } catch { /* use state */ }
    const target = startBal + Number(cardAmount)
    try {
      const { data, error } = await supabase.functions.invoke('rubies-fund-wallet', { body: { amount: cardAmount, wantsLink: false } })
      if (error || !data?.ok) {
        let message = data?.error
        if (!message && error?.context?.json) { try { message = (await error.context.json())?.error } catch { /* not JSON */ } }
        setPayError(message || 'Could not start the card payment. Please try again.')
        setStep('confirm'); busyRef.current = false; return
      }
      await openRubiesCheckout(data.inline, async (response) => {
        if (checkoutOutcome(response) === 'not_completed') {
          setPayError("The card payment wasn't completed, so you haven't been charged.")
          setStep('confirm'); busyRef.current = false; return
        }
        setStep('confirming')
        const credited = await waitForWalletCredit(target)
        busyRef.current = false
        if (!credited) {
          await refreshBalance()
          setPayError("Your card payment is still confirming. Your money is safe in your Wallet. Once it lands, tap \u201CPay from Wallet\u201D to finish.")
          setStep('confirm'); return
        }
        const ok = await payFromWalletNow()
        if (!ok) {
          setStep('confirm')
          setPayError(prev => prev ? `${prev} Your money is safe in your Wallet.` : 'Your money is safe in your Wallet. Tap \u201CPay from Wallet\u201D to finish.')
          return
        }
        setStep('success')
        setTimeout(() => { onSuccess(order._id); onClose() }, 1500)
      })
    } catch (e) {
      setPayError(e?.message || 'Could not open the card payment. Please try again.')
      setStep('confirm'); busyRef.current = false
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8" onClick={e => e.stopPropagation()}>
        {step === 'confirm' && (
          <>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-black text-brand-dpurple">Complete Payment</h2>
              <button onClick={onClose}><X className="w-5 h-5" style={{ color: 'rgba(15,0,32,0.4)' }} /></button>
            </div>
            <div className="rounded-2xl p-4 mb-6" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid #e9d5ff' }}>
              <div className="flex justify-between text-sm mb-2">
                <span style={{ color: 'rgba(15,0,32,0.4)' }}>Package</span>
                <span className="font-medium" style={{ color: 'rgba(15,0,32,0.6)' }}>{order.package?.name}</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span style={{ color: 'rgba(15,0,32,0.4)' }}>Talent</span>
                <span className="font-medium" style={{ color: 'rgba(15,0,32,0.6)' }}>{order.talent?.name}</span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span style={{ color: 'rgba(15,0,32,0.4)' }}>Creator's price</span>
                <span className="font-medium" style={{ color: 'rgba(15,0,32,0.6)' }}>{formatNGN(order.total)}</span>
              </div>
              {quote && (
                <div className="flex justify-between text-sm mb-2">
                  <span style={{ color: 'rgba(15,0,32,0.4)' }}>{SERVICE_FEE_LABEL} ({quote.rateLabel})</span>
                  <span className="font-medium" style={{ color: 'rgba(15,0,32,0.6)' }}>+{formatNGN(quote.brandFee)}</span>
                </div>
              )}
              <div className="h-px my-2" style={{ backgroundColor: '#e9d5ff' }} />
              <div className="flex justify-between">
                <span className="font-bold" style={{ color: '#0F0020' }}>Total</span>
                <span className="text-xl font-extrabold" style={{ color: pink }}>{quote ? formatNGN(quote.total) : '…'}</span>
              </div>
            </div>
            <div className="flex items-start gap-3 bg-green-50 border border-green-200 rounded-2xl p-4 mb-6">
              <Shield className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-green-700">Your payment will be held securely until you approve the delivered content.</p>
            </div>
            {payError && <p className="text-xs font-semibold text-red-500 mb-3">{payError}</p>}
            {quoteError && <p className="text-xs font-semibold text-red-500 mb-3">We couldn't calculate the service fee. Please close and try again.</p>}
            {!cardEnabled ? (
              /* Card option not yet switched on: Wallet-only, exactly as before. */
              <button onClick={handleWalletPay} disabled={!quote}
                className="w-full py-3.5 rounded-full text-white font-bold transition-colors disabled:opacity-40"
                style={{ backgroundColor: darkPurple }}>
                Pay {quote ? formatNGN(total) : '…'} from Wallet
              </button>
            ) : !quote || walletBalance === null ? (
              <button disabled className="w-full py-3.5 rounded-full text-white font-bold opacity-40" style={{ backgroundColor: darkPurple }}>
                Checking your Wallet…
              </button>
            ) : identityVerified === false ? (
              <div className="rounded-2xl p-4 text-sm" style={{ backgroundColor: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412' }}>
                Complete your ID verification before paying a creator. You can do this in your account settings. Your card and Wallet options will appear here once you're verified.
              </div>
            ) : hasEnough ? (
              <>
                <button onClick={handleWalletPay}
                  className="w-full py-3.5 rounded-full text-white font-bold transition-colors"
                  style={{ backgroundColor: darkPurple }}>
                  Pay {formatNGN(total)} from Wallet
                </button>
                <button onClick={() => handleCardPay(total)}
                  className="w-full mt-3 text-sm font-semibold"
                  style={{ color: darkPurple, background: 'none', border: 'none', cursor: 'pointer' }}>
                  Or pay by card instead
                </button>
              </>
            ) : balance > 0 ? (
              <>
                <button onClick={() => handleCardPay(shortfall)}
                  className="w-full py-3.5 rounded-full text-white font-bold transition-colors"
                  style={{ backgroundColor: darkPurple }}>
                  Pay {formatNGN(shortfall)} by card + {formatNGN(balance)} from Wallet
                </button>
                <p className="text-[11px] text-center mt-2" style={{ color: 'rgba(15,0,32,0.4)' }}>
                  We'll use your Wallet balance and charge only the difference to your card.
                </p>
              </>
            ) : (
              <button onClick={() => handleCardPay(total)}
                className="w-full py-3.5 rounded-full text-white font-bold transition-colors"
                style={{ backgroundColor: darkPurple }}>
                Pay {formatNGN(total)} by card
              </button>
            )}
          </>
        )}

        {step === 'processing' && (
          <div className="text-center py-8">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(124,58,237,0.1)' }}>
              <Loader2 className="w-8 h-8 animate-spin" style={{ color: purple }} />
            </div>
            <p className="font-bold mb-1" style={{ color: '#0F0020' }}>Setting up your payment…</p>
            <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>Please wait a moment</p>
          </div>
        )}

        {step === 'confirming' && (
          <div className="text-center py-8">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(124,58,237,0.1)' }}>
              <Loader2 className="w-8 h-8 animate-spin" style={{ color: purple }} />
            </div>
            <p className="font-bold mb-1" style={{ color: '#0F0020' }}>Confirming your card payment…</p>
            <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>This can take a few moments. Please don't close this window. Your money is safe.</p>
          </div>
        )}

        {step === 'success' && (
          <div className="text-center py-8">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 bg-green-100">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <p className="font-bold mb-1" style={{ color: '#0F0020' }}>Payment Successful!</p>
            <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>Funds held securely. The talent has been notified.</p>
          </div>
        )}
      </div>
    </div>
  )
}

// Revision modal
function RevisionModal({ order, onClose, onSubmit }) {
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!reason.trim()) return
    setSubmitting(true)
    await onSubmit(order._id, reason)
    setSubmitting(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-black" style={{ color: darkPurple }}>Request Revision</h2>
          <button onClick={onClose}><X className="w-5 h-5" style={{ color: 'rgba(15,0,32,0.4)' }} /></button>
        </div>
        <p className="text-sm mb-4" style={{ color: 'rgba(15,0,32,0.4)' }}>Describe what you'd like the talent to change or improve.</p>
        <textarea
          value={reason}
          onChange={e => setReason(stripInjection(e.target.value))}
          rows={5}
          placeholder="e.g. Please adjust the lighting, change the caption to mention our promo code..."
          className="w-full px-4 py-3 text-sm rounded-2xl resize-none mb-5 focus:outline-none" style={{ border: '1.5px solid #e9d5ff' }}
        />
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 py-3 rounded-full text-sm font-semibold border" style={{ borderColor: '#e9d5ff', color: 'rgba(15,0,32,0.6)' }}>
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting || !reason.trim()}
            className="flex-1 py-3 rounded-full text-sm font-semibold text-white flex items-center justify-center gap-2"
            style={{ backgroundColor: submitting || !reason.trim() ? 'rgba(15,0,32,0.4)' : '#ea580c' }}
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Submit Revision
          </button>
        </div>
      </div>
    </div>
  )
}

function PlatformIcon({ platform, size = 16 }) {
  const s = size
  if (platform === 'Instagram') return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
      <rect width="24" height="24" rx="6" fill="url(#ig_od)"/>
      <circle cx="12" cy="12" r="4.5" stroke="white" strokeWidth="1.8"/>
      <circle cx="17.5" cy="6.5" r="1.2" fill="white"/>
      <defs>
        <linearGradient id="ig_od" x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F9CE34"/><stop offset="0.35" stopColor="#EE2A7B"/><stop offset="1" stopColor="#6228D7"/>
        </linearGradient>
      </defs>
    </svg>
  )
  if (platform === 'TikTok') return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
      <rect width="24" height="24" rx="6" fill="#010101"/>
      <path d="M17 8.5a3.5 3.5 0 01-3.5-3.5V4h-2.1v10.8a1.9 1.9 0 11-1.9-1.9c.17 0 .34.02.5.06V10.8a4 4 0 10 4 4V8.67A5.56 5.56 0 0017 9.5V8.5z" fill="#69C9D0"/>
      <path d="M16.5 8.17a5.56 5.56 0 01-2.5-.67v6.3a4 4 0 11-4-4c.17 0 .34.02.5.06V7.7a6.1 6.1 0 00-.5-.02 6 6 0 100 12 6 6 0 006-6V8.17h-.5z" fill="white" fillOpacity="0.15"/>
      <path d="M10.5 9.88V7.7a6.1 6.1 0 00-.5-.02 6 6 0 100 12 6 6 0 006-6V5h-2.1v4.8A3.5 3.5 0 0110.5 9.88z" fill="#EE1D52" fillOpacity="0.4"/>
    </svg>
  )
  if (platform === 'YouTube') return (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="6" fill="#FF0000"/>
      <path fill="white" d="M19.8 8.2a2 2 0 00-1.4-1.4C17 6.5 12 6.5 12 6.5s-5 0-6.4.3A2 2 0 004.2 8.2 20 20 0 004 12a20 20 0 00.2 3.8 2 2 0 001.4 1.4c1.4.3 6.4.3 6.4.3s5 0 6.4-.3a2 2 0 001.4-1.4A20 20 0 0020 12a20 20 0 00-.2-3.8zM10.5 14.5V9.5l4.3 2.5-4.3 2.5z"/>
    </svg>
  )
  if (platform === 'Twitter' || platform === 'Twitter/X') return (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="6" fill="#000"/>
      <path fill="white" d="M17.75 4h-2.6L12 8.1 8.85 4H3.5l5.9 8L3.5 20h2.6L10 15.6 13.15 20h5.35l-6.1-8.3L17.75 4zm-3.1 13.5L5.7 5.5h1.6l9 12H14.65z"/>
    </svg>
  )
  if (platform === 'Facebook') return (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="6" fill="#1877F2"/>
      <path fill="white" d="M15.5 8H13.5V6.5c0-.6.4-.8.7-.8H15V4h-2.1C10.8 4 10.5 5.5 10.5 7v1H9v2h1.5V20h2.5v-9.5H15l.5-2.5z"/>
    </svg>
  )
  if (platform === 'Snapchat') return (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="6" fill="#FFFC00"/>
      <path fill="#000" d="M12 4c-2.4 0-4 1.8-4 4v1.5c-.4.1-.8.3-1 .7-.2.4 0 .8.4 1 .4.2.6.2.7.3-.3.8-1 1.8-2.1 2 .1.3.6.5 1.5.7.1.3.2.7.4.9.2.2.4.2.6.1.3-.1.7-.2 1.1-.2.4 0 .8.2 1.4.6.5.3.9.5 1.5.5.6 0 1-.2 1.5-.5.6-.4 1-.6 1.4-.6.4 0 .8.1 1.1.2.2.1.4.1.6-.1.2-.2.3-.6.4-.9.9-.2 1.4-.4 1.5-.7-1.1-.2-1.8-1.2-2.1-2 .1-.1.3-.1.7-.3.4-.2.6-.6.4-1-.2-.4-.6-.6-1-.7V8c0-2.2-1.6-4-4-4z"/>
    </svg>
  )
  // Generic fallback
  return (
    <span className="inline-flex items-center justify-center rounded font-bold text-white text-[9px]"
      style={{ width: s, height: s, backgroundColor: 'rgba(15,0,32,0.4)', fontSize: s * 0.45 }}>
      {(platform || '?')[0]}
    </span>
  )
}

// View button for a delivered file — fetches a signed URL for private-bucket files
function DeliverableViewButton({ file, collabId }) {
  const [loading, setLoading] = useState(false)
  const label = file.label || file.name || 'File'
  const hasStoragePath = !!file.storagePath

  async function handleView() {
    if (!hasStoragePath) {
      if (file.url) window.open(file.url, '_blank')
      return
    }
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('deliverable-url', {
        body: { collab_id: collabId, storagePath: file.storagePath },
      })
      if (!error && data?.signedUrl) window.open(data.signedUrl, '_blank')
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      onClick={handleView}
      disabled={loading}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold disabled:opacity-50 transition-all"
      style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff', color: 'rgba(15,0,32,0.6)' }}
      onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.04)'}
      onMouseLeave={e => e.currentTarget.style.backgroundColor = '#fff'}
    >
      <Download className="w-3.5 h-3.5" />
      {loading ? 'Loading…' : label}
    </button>
  )
}

// Individual order card
function OrderCard({ order, onPayNow, onApprove, onRevision, onReview, onDispute, onCancelRequest, onCancelRespond }) {
  const [expanded, setExpanded] = useState(false)
  const [disputing, setDisputing] = useState(false)
  const [disputeBusy, setDisputeBusy] = useState(false)
  const [cancelMode, setCancelMode] = useState('idle')   // 'idle' | 'confirm'
  const [cancelReason, setCancelReason] = useState('')
  const [cancelBusy, setCancelBusy] = useState(false)
  const [respondBusy, setRespondBusy] = useState('')     // '' | 'accept' | 'decline'
  const hasDeliverables = order.deliveredFiles && order.deliveredFiles.length > 0
  const isRevision = order.status === 'revision_requested'
  const isDelivered = order.status === 'delivered'
  const isInProgress = order.status === 'in_progress'
  const deadlinePassed = isInProgress && isPastDeadline(order.deadline)
  const creatorName = order.talent?.name || 'the creator'
  const canCancel = ['in_progress', 'delivered', 'revision_requested'].includes(order.status) && !order.cancellation

  return (
    <div
      className="rounded-2xl overflow-hidden transition-all"
      style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.05)' }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 20px rgba(124,58,237,0.10)'; e.currentTarget.style.borderColor = '#c4b5fd' }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 2px 12px rgba(124,58,237,0.05)'; e.currentTarget.style.borderColor = '#e9d5ff' }}
    >
      <div className="p-5">
        {/* Row 1: Creator identity + status */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            {order.talent?.avatar
              ? <img src={order.talent.avatar} alt={order.talent?.name} className="w-10 h-10 rounded-xl object-cover flex-shrink-0"
                  onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex' }} />
              : null}
            <div className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white text-sm flex-shrink-0"
              style={{ backgroundColor: darkPurple, display: order.talent?.avatar ? 'none' : 'flex' }}>
              {(order.talent?.name || '?')[0]}
            </div>
            <div className="min-w-0">
              <p className="font-black text-sm leading-snug" style={{ color: '#0F0020' }}>{order.talent?.name || 'Creator'}</p>
            </div>
          </div>
          <StatusBadge status={order.status} />
        </div>

        {/* Row 2: Content type, platform, budget */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-1 text-xs" style={{ color: 'rgba(15,0,32,0.5)' }}>
          <span className="font-semibold" style={{ color: purple }}>{order.package?.name}</span>
          {order.package?.platform && (
            <span className="inline-flex items-center rounded-md overflow-hidden flex-shrink-0" style={{ lineHeight: 0 }}>
              <PlatformIcon platform={order.package.platform} size={18} />
            </span>
          )}
          <span className="font-black" style={{ color: '#0F0020' }}>{formatNGN(order.total)}</span>
          <span style={{ color: 'rgba(15,0,32,0.35)' }}>{timeAgo(order.createdAt)}</span>
        </div>

        {/* Stepper */}
        <CollabStepper status={order.status} />

        {/* Delivery deadline (quiet) while the work is in progress */}
        {isInProgress && order.deadline && (
          <div className="flex items-center gap-1.5 mt-3 text-xs" style={{ color: 'rgba(15,0,32,0.5)' }}>
            <Clock className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'rgba(124,58,237,0.5)' }} />
            <span>Delivery deadline: <span className="font-semibold" style={{ color: '#0F0020' }}>{formatDeadline(order.deadline)}</span></span>
          </div>
        )}

        {/* Deadline passed without delivery — a calm, optional way out (Terms 9.3). No red, no push to cancel. */}
        {deadlinePassed && onDispute && (
          <div className="mt-3 p-3 rounded-xl" style={{ backgroundColor: 'rgba(15,0,32,0.03)', border: '1px solid rgba(15,0,32,0.08)' }}>
            <p className="text-xs leading-relaxed" style={{ color: 'rgba(15,0,32,0.6)' }}>
              The delivery deadline has passed and the work hasn't been delivered yet. You can message {order.talent?.name || 'the creator'} to check in, or, if it still isn't delivered, open a dispute. Your payment stays safely held, and you'll get a full refund to your Wallet if the work isn't delivered.
            </p>
            {!disputing ? (
              <div className="flex flex-wrap items-center gap-4 mt-2.5">
                <Link to="/brand-dashboard?tab=messages" className="text-xs font-semibold transition-opacity hover:opacity-70" style={{ color: darkPurple }}>
                  Message creator
                </Link>
                <button onClick={() => setDisputing(true)}
                  className="text-xs font-semibold transition-opacity hover:opacity-70"
                  style={{ color: 'rgba(15,0,32,0.5)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  Open a dispute
                </button>
              </div>
            ) : (
              <div className="mt-2.5">
                <p className="text-xs mb-2" style={{ color: 'rgba(15,0,32,0.6)' }}>
                  Open a dispute because the work wasn't delivered on time? Our team will review it, and the money stays held until it's resolved.
                </p>
                <div className="flex items-center gap-2">
                  <button disabled={disputeBusy} onClick={() => setDisputing(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
                    style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.6)', backgroundColor: '#fff' }}>
                    Not yet
                  </button>
                  <button disabled={disputeBusy}
                    onClick={async () => {
                      setDisputeBusy(true)
                      const ok = await onDispute(order._id, 'The work was not delivered by the agreed deadline.')
                      if (!ok) { setDisputeBusy(false); setDisputing(false) }
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50"
                    style={{ backgroundColor: darkPurple }}>
                    {disputeBusy ? 'Opening…' : 'Open dispute'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* The creator asked to cancel — the brand agrees (refund to Wallet) or declines */}
        {order.cancellation?.requestedByOther && (
          <div className="mt-3 p-3 rounded-xl" style={{ backgroundColor: 'rgba(15,0,32,0.03)', border: '1px solid rgba(15,0,32,0.08)' }}>
            <p className="text-xs font-semibold mb-1" style={{ color: '#0F0020' }}>{creatorName} asked to cancel this collab</p>
            {order.cancellation.reason && (
              <p className="text-xs leading-relaxed mb-1.5" style={{ color: 'rgba(15,0,32,0.6)' }}>“{order.cancellation.reason}”</p>
            )}
            <p className="text-xs leading-relaxed" style={{ color: 'rgba(15,0,32,0.6)' }}>
              If you agree, the collab ends and your payment is refunded to your Wallet.
            </p>
            {onCancelRespond && (
              <div className="flex items-center gap-2 mt-2.5">
                <button disabled={!!respondBusy}
                  onClick={async () => { setRespondBusy('decline'); const ok = await onCancelRespond(order._id, 'decline'); if (!ok) setRespondBusy('') }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
                  style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.6)', backgroundColor: '#fff' }}>
                  {respondBusy === 'decline' ? 'Declining…' : 'Decline'}
                </button>
                <button disabled={!!respondBusy}
                  onClick={async () => { setRespondBusy('accept'); const ok = await onCancelRespond(order._id, 'accept'); if (!ok) setRespondBusy('') }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50"
                  style={{ backgroundColor: darkPurple }}>
                  {respondBusy === 'accept' ? 'Refunding…' : 'Agree & refund to Wallet'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* The brand asked to cancel — waiting for the creator */}
        {order.cancellation?.requestedByMe && (
          <div className="mt-3 p-3 rounded-xl text-xs leading-relaxed" style={{ backgroundColor: 'rgba(15,0,32,0.03)', border: '1px solid rgba(15,0,32,0.08)', color: 'rgba(15,0,32,0.6)' }}>
            You've asked to cancel this collab. Waiting for {creatorName} to respond. If they agree, your payment is refunded to your Wallet.
          </div>
        )}

        {/* Revision notice */}
        {isRevision && (
          <div className="flex items-start gap-2 mt-3 p-3 rounded-xl"
            style={{ backgroundColor: 'rgba(250,129,18,0.07)', border: '1px solid rgba(250,129,18,0.25)' }}>
            <RotateCcw className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: '#FA8112' }} />
            <p className="text-xs font-semibold leading-relaxed" style={{ color: '#9a3412' }}>
              Revision requested — the creator is reworking your content.
            </p>
          </div>
        )}

        {/* Deliverable indicator (visible without expanding) */}
        {hasDeliverables && !isRevision && (
          <div className="mt-3 pt-3" style={{ borderTop: '1px solid #f3eeff' }}>
            <p className="text-[10px] font-black uppercase tracking-widest mb-2" style={{ color: 'rgba(124,58,237,0.5)' }}>
              Delivered Work
            </p>
            <div className="flex flex-wrap gap-2">
              {order.deliveredFiles.map((f, i) => (
                <DeliverableViewButton key={f.storagePath || f.name || i} file={f} collabId={order._id} />
              ))}
            </div>
          </div>
        )}

        {/* Bottom row: brief expand + action */}
        <div className="flex items-center justify-between gap-3 mt-4 pt-3" style={{ borderTop: '1px solid #f3eeff' }}>
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-70"
            style={{ color: 'rgba(15,0,32,0.4)', background: 'none', border: 'none', cursor: 'pointer' }}>
            Brief & payment
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
          <OrderActions order={order} onPayNow={onPayNow} onApprove={onApprove} onRevision={onRevision} onReview={onReview} />
        </div>

        {/* Quiet mutual-cancel entry — one low-key link, never a loud button */}
        {canCancel && onCancelRequest && cancelMode === 'idle' && (
          <div className="mt-3">
            <button onClick={() => { setCancelMode('confirm'); setCancelReason('') }}
              className="text-xs transition-opacity hover:opacity-70"
              style={{ color: 'rgba(15,0,32,0.4)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>
              Cancel this collab
            </button>
          </div>
        )}
        {cancelMode === 'confirm' && (
          <div className="mt-3 p-3 rounded-xl" style={{ backgroundColor: 'rgba(15,0,32,0.03)', border: '1px solid rgba(15,0,32,0.08)' }}>
            <p className="text-xs leading-relaxed mb-2" style={{ color: 'rgba(15,0,32,0.6)' }}>
              Ask {creatorName} to cancel this collab? It ends only if they agree. Then your payment is refunded to your Wallet.
            </p>
            <textarea value={cancelReason} onChange={e => setCancelReason(e.target.value)} rows={2} maxLength={300}
              placeholder="Add a short reason (the creator will see this)"
              className="w-full text-xs rounded-lg px-3 py-2 outline-none resize-none"
              style={{ border: '1px solid #e9d5ff', color: '#0F0020' }} />
            <div className="flex items-center gap-2 mt-2">
              <button disabled={cancelBusy} onClick={() => { setCancelMode('idle'); setCancelReason('') }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
                style={{ border: '1px solid #e9d5ff', color: 'rgba(15,0,32,0.6)', backgroundColor: '#fff' }}>
                Not now
              </button>
              <button disabled={cancelBusy || !cancelReason.trim()}
                onClick={async () => { setCancelBusy(true); const ok = await onCancelRequest(order._id, cancelReason.trim()); if (ok) { setCancelMode('idle'); setCancelReason('') } setCancelBusy(false) }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: darkPurple }}>
                {cancelBusy ? 'Sending…' : 'Send request'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Expanded brief + payment details */}
      {expanded && (
        <div className="p-5 pt-0">
          <div className="rounded-xl p-4 space-y-3" style={{ backgroundColor: 'rgba(124,58,237,0.03)', border: '1px solid #f3eeff' }}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest mb-2" style={{ color: 'rgba(15,0,32,0.35)' }}>Brief</p>
                {order.brief?.brandName && (
                  <p className="text-sm mb-1" style={{ color: 'rgba(15,0,32,0.6)' }}>
                    <span className="font-semibold">Brand:</span> {order.brief.brandName}
                  </p>
                )}
                {order.brief?.productName && (
                  <p className="text-sm" style={{ color: 'rgba(15,0,32,0.6)' }}>
                    <span className="font-semibold">Product:</span> {order.brief.productName}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest mb-2" style={{ color: 'rgba(15,0,32,0.35)' }}>Payment</p>
                <p className="text-sm mb-1" style={{ color: 'rgba(15,0,32,0.6)' }}>
                  <span className="font-semibold">Package:</span> {formatNGN(order.packagePrice)}
                </p>
                <p className="text-sm mb-1" style={{ color: 'rgba(15,0,32,0.6)' }}>
                  <span className="font-semibold">Service fee:</span> {formatNGN(order.serviceFee)}
                </p>
                <p className="text-sm font-black" style={{ color: '#0F0020' }}>
                  Total: {formatNGN(order.total)}
                </p>
              </div>
            </div>
            {/* Delivered files in expanded view (for revision state) */}
            {isRevision && hasDeliverables && (
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest mb-2" style={{ color: 'rgba(15,0,32,0.35)' }}>Previously Delivered</p>
                <div className="flex flex-wrap gap-2">
                  {order.deliveredFiles.map((f, i) => (
                    <DeliverableViewButton key={f.storagePath || f.name || i} file={f} collabId={order._id} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function OrderActions({ order, onPayNow, onApprove, onRevision, onReview }) {
  if (order.status === 'pending') {
    return (
      <button
        onClick={() => onPayNow(order)}
        className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white transition-opacity hover:opacity-90"
        style={{ backgroundColor: '#d97706' }}
      >
        Pay Now
      </button>
    )
  }
  if (order.status === 'in_progress') {
    return (
      <span className="px-3 py-1.5 rounded-xl text-xs font-semibold" style={{ backgroundColor: 'rgba(124,58,237,0.06)', color: 'rgba(15,0,32,0.45)' }}>
        Awaiting delivery
      </span>
    )
  }
  if (order.status === 'delivered') {
    return (
      <div className="flex gap-2">
        <button
          onClick={() => onRevision(order)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all"
          style={{ border: '1.5px solid #FA8112', color: '#9a3412', backgroundColor: '#fff' }}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = '#fff7ed'}
          onMouseLeave={e => e.currentTarget.style.backgroundColor = '#fff'}
        >
          <RotateCcw className="w-3 h-3" />
          Request Revision
        </button>
        <button
          onClick={() => onApprove(order._id)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: '#16a34a' }}
        >
          <CheckCircle className="w-3.5 h-3.5" />
          Approve
        </button>
      </div>
    )
  }
  if (order.status === 'revision_requested') {
    return (
      <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
        style={{ backgroundColor: 'rgba(250,129,18,0.1)', color: '#9a3412' }}>
        <RotateCcw className="w-3 h-3" />
        Revision Sent
      </span>
    )
  }
  if (order.status === 'completed') {
    return (
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold"
          style={{ backgroundColor: '#dcfce7', color: '#15803d' }}>
          <CheckCircle className="w-3 h-3" />
          Completed
        </span>
        <button
          onClick={() => onReview?.(order)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all"
          style={{ border: `1.5px solid #D4AF37`, color: '#854d0e', backgroundColor: '#fff' }}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = '#fefce8'}
          onMouseLeave={e => e.currentTarget.style.backgroundColor = '#fff'}
        >
          <Star className="w-3 h-3" style={{ fill: '#D4AF37', color: '#D4AF37' }} />
          Review
        </button>
      </div>
    )
  }
  return null
}

// ── Review Modal ──────────────────────────────────────────────────────────────
function ReviewModal({ order, onClose, onSubmitted }) {
  const [rating, setRating] = useState(0)
  const [hovered, setHovered] = useState(0)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [submitError, setSubmitError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!rating || !comment.trim()) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const meta = user?.user_metadata || {}
      const brandName = meta.brand_name || meta.full_name || 'A Brand'
      const initials = brandName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

      const { error: ratingErr } = await supabase.from('collab_ratings').insert({
        collab_id: order._id,
        reviewer_id: user.id,
        role: 'brand',
        rating,
        comment,
      })
      if (ratingErr) throw ratingErr

      const { error: reviewErr } = await supabase.from('reviews').insert({
        talent_id: order.creatorId,
        brand_name: brandName,
        brand_initials: initials,
        campaign_type: order.package?.name || order.type || 'Collaboration',
        rating,
        comment,
        hidden: false,
        featured: false,
      })
      if (reviewErr) throw reviewErr

      setDone(true)
      onSubmitted?.()
    } catch (err) {
      setSubmitError(err?.message || 'Failed to submit review. Please try again.')
    }
    setSubmitting(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6">
        {done ? (
          <div className="text-center py-6">
            <CheckCircle className="w-12 h-12 mx-auto mb-4 text-green-500" />
            <p className="text-lg font-black mb-1" style={{ color: '#0F0020' }}>Review submitted!</p>
            <p className="text-sm mb-6" style={{ color: 'rgba(15,0,32,0.4)' }}>Your review helps other brands make informed decisions.</p>
            <button onClick={onClose} className="px-6 py-2.5 rounded-full text-sm font-bold text-white" style={{ backgroundColor: purple }}>
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-black" style={{ color: '#0F0020' }}>Rate {order.talent?.name || 'Creator'}</h3>
              <button type="button" onClick={onClose} className="p-1.5" style={{ color: 'rgba(15,0,32,0.4)' }}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm mb-4" style={{ color: 'rgba(15,0,32,0.4)' }}>
              Campaign: <span className="font-medium" style={{ color: 'rgba(15,0,32,0.6)' }}>{order.package?.name || 'Campaign'}</span>
            </p>

            {/* Star picker */}
            <div className="flex items-center justify-center gap-2 mb-5">
              {[1,2,3,4,5].map(star => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHovered(star)}
                  onMouseLeave={() => setHovered(0)}
                  className="transition-transform hover:scale-110"
                >
                  <Star
                    className="w-9 h-9"
                    style={{
                      fill: star <= (hovered || rating) ? '#D4AF37' : 'none',
                      color: star <= (hovered || rating) ? '#D4AF37' : '#d1d5db',
                    }}
                  />
                </button>
              ))}
            </div>
            {rating > 0 && (
              <p className="text-center text-sm font-medium mb-4" style={{ color: purple }}>
                {['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent!'][rating]}
              </p>
            )}

            <textarea
              value={comment}
              onChange={e => setComment(stripInjection(e.target.value))}
              rows={4}
              placeholder="Describe your experience with this creator — quality of content, communication, delivery time…"
              className="w-full rounded-2xl px-4 py-3 text-sm resize-none focus:outline-none border"
              style={{ borderColor: '#e9d5ff', backgroundColor: '#fff', color: '#0F0020' }}
              onFocus={e => e.target.style.borderColor = purple}
              onBlur={e => e.target.style.borderColor = '#e9d5ff'}
            />
            <p className="text-right text-xs mt-1 mb-4" style={{ color: comment.length > 500 ? '#f97316' : 'rgba(15,0,32,0.4)' }}>
              {comment.length}/500
            </p>

            {submitError && (
              <p className="text-sm mb-3 text-center" style={{ color: '#dc2626' }}>{submitError}</p>
            )}
            <button
              type="submit"
              disabled={!rating || !comment.trim() || submitting}
              className="w-full py-3 rounded-full text-sm font-bold text-white transition-all"
              style={{ backgroundColor: rating && comment.trim() ? purple : '#e9d5ff', color: rating && comment.trim() ? 'white' : '#a78bfa' }}
            >
              {submitting ? 'Submitting…' : 'Submit Review'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

function Toast({ message, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000)
    return () => clearTimeout(t)
  }, [onClose])

  return (
    <div
      className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-lg text-white text-sm font-medium max-w-sm"
      style={{ backgroundColor: type === 'success' ? '#16a34a' : '#dc2626' }}
    >
      {type === 'success' ? <CheckCircle className="w-5 h-5 flex-shrink-0" /> : <AlertCircle className="w-5 h-5 flex-shrink-0" />}
      <span>{message}</span>
    </div>
  )
}

function StatCard({ label, value, icon: Icon, color }) {
  return (
    <div className="bg-white rounded-2xl p-5" style={{ border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.06)' }}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-medium" style={{ color: 'rgba(28,0,64,0.5)' }}>{label}</p>
        <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: color + '18' }}>
          <Icon className="w-4.5 h-4.5" style={{ color, width: '18px', height: '18px' }} />
        </div>
      </div>
      <p className="text-2xl font-extrabold" style={{ color: '#0F0020' }}>{value}</p>
    </div>
  )
}

const NAV_ITEMS = [
  { id: 'talents',         label: 'Find Creators',   icon: Search },
  { id: 'post-campaign',   label: 'Post Campaign',   icon: Plus },
  { id: 'my-campaigns',    label: 'My Campaigns',    icon: Megaphone },
  { id: 'collabs',         label: 'Collabs',         icon: ShoppingBag },
  { id: 'overview',        label: 'Overview',        icon: LayoutDashboard },
  { id: 'favorites',       label: 'Saved Talents',   icon: Heart },
  { id: 'messages',        label: 'Messages',        icon: Mail },
  { id: 'analytics',       label: 'Analytics',       icon: TrendingUp },
  { id: 'wallet',          label: 'Wallet',          icon: Wallet },
  { id: 'payments',        label: 'Transactions',    icon: ArrowLeftRight },
  { id: 'notifications',   label: 'Notifications',   icon: Bell },
  { id: 'invite',          label: 'Invite Creators', icon: UserPlus },
  { id: 'settings',        label: 'Settings',        icon: Settings },
]

function initials(name) {
  return (name || '??').split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}


export default function BrandDashboard() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const newOrderId = searchParams.get('newOrder')
  const initialTab = searchParams.get('tab')
  const initialConvId = searchParams.get('conv')
  const pathTab = location.pathname === '/brand/find-creators' ? 'talents'
    : location.pathname === '/brand/post-campaign' ? 'post-campaign' : null

  const [activeTab, setActiveTab] = useState(pathTab || initialTab || 'overview')
  const hasSetInitialTab = useRef(false)
  const [dashLogo, setDashLogo] = useState(() => getLogo('dashboard'))
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const [paymentModal, setPaymentModal] = useState(null) // order object
  const [revisionModal, setRevisionModal] = useState(null)
  const [reviewModal, setReviewModal] = useState(null)

  const [toast, setToast] = useState(null)
  const brandUserId = localStorage.getItem('brandiór_user') || 'guest'
  const [showTour, setShowTour] = useState(() => !localStorage.getItem(`brandior_tour_done_${brandUserId}`))

  // Shared creator-setup modal (used by sidebar + avatar menu)
  const [showCreatorSetup, setShowCreatorSetup] = useState(false)
  const [csProfileId,  setCsProfileId]  = useState(null)
  const [csUsername,       setCsUsername]       = useState('')
  const [csUsernameStatus, setCsUsernameStatus] = useState('idle') // idle|checking|available|taken|invalid
  const [csActivating,  setCsActivating]  = useState(false)
  const [csError,       setCsError]       = useState('')
  const navigate = useNavigate()
  const csCheckTimer = useRef(null)

  async function openCreatorSetup() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    // Check server-authoritative capability — not user_metadata
    const { data: profile } = await supabase
      .from('profiles')
      .select('has_creator_access, full_name')
      .eq('id', user.id)
      .single()
    const { data: priv } = await getMyPrivateProfile()   // company_name is owner-only
    if (profile?.has_creator_access) {
      // Already has creator capability — just switch workspace via EF
      const { error } = await supabase.functions.invoke('sync-workspace', { body: { workspace: 'creator' } })
      if (!error) {
        localStorage.setItem('brandiór_workspace', 'creator')
        localStorage.setItem('brandiór_role', 'talent')
        navigate('/dashboard')
      }
      return
    }
    setCsProfileId(user.id)
    const suggested = (profile?.full_name || priv?.company_name || '')
      .toLowerCase().replace(/[^a-z0-9\s]/g, '').trim().replace(/\s+/g, '_').slice(0, 24)
    setCsUsername(suggested)
    setCsUsernameStatus('idle')
    setCsError('')
    setShowCreatorSetup(true)
  }

  function handleCsUsernameChange(val) {
    const clean = val.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)
    setCsUsername(clean)
    setCsUsernameStatus('idle')
    if (csCheckTimer.current) clearTimeout(csCheckTimer.current)
    if (!clean) return
    if (clean.length < 3) { setCsUsernameStatus('invalid'); return }
    setCsUsernameStatus('checking')
    csCheckTimer.current = setTimeout(async () => {
      const { data } = await supabase.from('profiles').select('id').eq('handle', clean).maybeSingle()
      setCsUsernameStatus(data ? 'taken' : 'available')
    }, 500)
  }

  async function activateCreatorMode() {
    if (csUsernameStatus !== 'available' || !csUsername || !csProfileId) return
    setCsActivating(true)
    setCsError('')
    try {
      const { error } = await supabase.functions.invoke('sync-workspace', {
        body: { workspace: 'creator', username: csUsername },
      })
      if (error) throw error
      localStorage.setItem('brandiór_workspace', 'creator')
      localStorage.setItem('brandiór_role', 'talent')
      navigate('/dashboard')
    } catch (err) {
      setCsError(err?.message || 'Could not activate Creator mode. Please try again.')
    } finally {
      setCsActivating(false)
    }
  }

  const showToast = (message, type = 'success') => setToast({ message, type })

  const fetchOrders = useCallback(async () => {
    const brandId = localStorage.getItem('brandiór_user')
    if (!brandId) { setOrders([]); setLoading(false); return }
    try {
      const { data: collabs, error: collabsError } = await supabase
        .from('collabs')
        .select('*')
        .eq('brand_id', brandId)
        .order('created_at', { ascending: false })
      if (collabsError) throw collabsError

      const creatorIds = [...new Set((collabs || []).map(c => c.creator_id))]
      let creatorMap = {}
      if (creatorIds.length > 0) {
        const { data: creators } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url, creator_avatar_url, handle')   // profiles has no username column
          .in('id', creatorIds)
        ;(creators || []).forEach(c => { creatorMap[c.id] = c })
      }

      setOrders((collabs || []).map(c => {
        const creator = creatorMap[c.creator_id] || {}
        return {
          _id: c.id,
          status: c.status,
          createdAt: c.created_at,
          packagePrice: c.production_cost,
          serviceFee: Number(c.brand_fee) || 0,   // what the brand paid on top (0 for collabs before the service fee)
          total: c.total_amount,
          creatorId: c.creator_id,
          talent: {
            _id: c.creator_id,
            name: creator.full_name || 'Creator',
            handle: creator.handle || '',
            avatar: creator.creator_avatar_url || creator.avatar_url || null,
          },
          package: {
            name: `${c.content_type} · ${c.duration_label}`,
            platform: (c.platforms || [])[0] || null,
          },
          brief: c.brief || {},
          deadline: c.brief?.deadline || null,
          deliveredFiles: c.delivered_files || [],
          cancellation: c.cancellation_requested_by ? {
            requestedByMe:    c.cancellation_requested_by === brandId,
            requestedByOther: c.cancellation_requested_by !== brandId,
            reason:           c.cancellation_reason || '',
            expiresAt:        c.cancellation_expires_at || null,
          } : null,
        }
      }))
    } catch {
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    function onLogoUpdate() { setDashLogo(getLogo('dashboard')) }
    window.addEventListener('brandior:logo-updated', onLogoUpdate)
    return () => window.removeEventListener('brandior:logo-updated', onLogoUpdate)
  }, [])

  // Server-authoritative capability check: redirect if user lacks brand access
  useEffect(() => {
    const userId = localStorage.getItem('brandiór_user')
    if (!userId) return
    supabase.from('profiles').select('has_brand_access').eq('id', userId).single()
      .then(({ data }) => {
        if (data && data.has_brand_access === false) navigate('/dashboard', { replace: true })
      })
  }, [])

  useEffect(() => {
    fetchOrders()
    const interval = setInterval(fetchOrders, 30000)
    return () => clearInterval(interval)
  }, [fetchOrders])

  useEffect(() => {
    if (loading || hasSetInitialTab.current || initialTab) return
    if (location.pathname === '/brand/find-creators') { hasSetInitialTab.current = true; return }
    hasSetInitialTab.current = true
  }, [loading])

  // Sync activeTab whenever the ?tab= query param changes (Navbar links navigate
  // without remounting the component, so useState init only fires once)
  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab) setActiveTab(tab)
  }, [searchParams])

  // Same for the routed pages (/brand/find-creators, /brand/post-campaign): going there from
  // another tab reuses this component, so the old tab (content + bottom-bar highlight) stuck.
  useEffect(() => {
    if (pathTab) setActiveTab(pathTab)
  }, [pathTab])

  // Listen for the brandior:set-tab custom event (dispatched by in-page buttons)
  useEffect(() => {
    function onSetTab(e) { if (e.detail) setActiveTab(e.detail) }
    window.addEventListener('brandior:set-tab', onSetTab)
    return () => window.removeEventListener('brandior:set-tab', onSetTab)
  }, [])

  useEffect(() => {
    if (newOrderId && !loading) {
      showToast('Order placed successfully! Complete payment to get started.', 'success')
      setActiveTab('collabs')
    }
  }, [newOrderId, loading])

  // Actions
  const handlePaySuccess = (orderId) => {
    setOrders(prev => prev.map(o => o._id === orderId ? { ...o, status: 'in_progress', payment_status: 'paid' } : o))
    showToast('Payment successful! Funds held securely.')
  }

  const handleApprove = async (orderId) => {
    const { data, error } = await supabase.functions.invoke('collab-release', {
      body: { collab_id: orderId, next: 'release' },
    })
    if (error || !data?.ok) {
      showToast('Could not approve. Please try again.', 'error')
      return
    }
    setOrders(prev => prev.map(o => o._id === orderId ? { ...o, status: 'completed' } : o))
    showToast('Order approved! Payment released to creator.')
  }

  const handleRevision = async (orderId, reason) => {
    const { data, error } = await supabase.functions.invoke('collab-revision', {
      body: { collab_id: orderId, reason },
    })
    if (error || !data?.ok) {
      const msg = data?.error === 'max_revisions_reached'
        ? 'Maximum number of revisions has been reached.'
        : data?.error === 'invalid_state_for_revision'
        ? 'This collab is not in a delivered state. Please refresh.'
        : 'Could not request revision. Please try again.'
      showToast(msg, 'error')
      return
    }
    setOrders(prev => prev.map(o => o._id === orderId ? { ...o, status: 'revision_requested' } : o))
    showToast('Revision request sent to creator.')
  }

  // Open a dispute (e.g. when the delivery deadline has passed without delivery).
  // Same server path the Messages dispute uses; the payment stays safely held and
  // our team reviews it. Returns true on success so the card can show its own note.
  const handleDispute = async (orderId, reason) => {
    const { data, error } = await supabase.functions.invoke('collab-dispute', {
      body: { collab_id: orderId, reason },
    })
    if (error || !data?.ok || !data?.dispute_id) {
      showToast('Could not open the dispute. Please try again.', 'error')
      return false
    }
    setOrders(prev => prev.map(o => o._id === orderId ? { ...o, status: 'disputed' } : o))
    showToast('Dispute opened. Our team will review it and get back to you.')
    return true
  }

  // Mutual cancellation (quiet). Request asks the creator to agree; if they do,
  // the money is refunded to the brand's Wallet. Respond = accept/decline a
  // request the creator made. The refund itself is handled server-side.
  const handleCancelRequest = async (orderId, reason) => {
    const { data, error } = await supabase.functions.invoke('collab-cancel', {
      body: { action: 'request', collab_id: orderId, reason },
    })
    if (error || !data?.ok) {
      showToast('Could not send the cancellation request. Please try again.', 'error')
      return false
    }
    await fetchOrders()
    showToast('Cancellation request sent. The creator has 48 hours to respond.')
    return true
  }

  const handleCancelRespond = async (orderId, action) => {
    const { data, error } = await supabase.functions.invoke('collab-cancel', {
      body: { action, collab_id: orderId },
    })
    if (error || !data?.ok) {
      showToast('Could not complete that. Please try again.', 'error')
      return false
    }
    await fetchOrders()
    showToast(action === 'accept'
      ? 'Collab cancelled. Your payment has been refunded to your Wallet.'
      : 'Cancellation declined. The collab continues.')
    return true
  }

  // Derived stats
  const activeOrders = orders.filter(o => !['completed', 'cancelled'].includes(o.status))
  const pendingReview = orders.filter(o => o.status === 'delivered')
  const completedOrders = orders.filter(o => o.status === 'completed')
  const totalSpent = completedOrders.reduce((sum, o) => sum + (o.total || 0), 0)

  const recentOrders = [...orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5)

  // Top-nav tabs (mockup: Find Creators, My Campaigns, Collabs, Messages, Saved Talents)
  const TOP_NAV_TABS = [
    { id: 'talents',       label: 'Find Creators', routed: '/brand/find-creators' },
    { id: 'my-campaigns',  label: 'My Campaigns',  routed: '/brand/my-campaigns' },
    { id: 'collabs',       label: 'Collabs' },
    { id: 'messages',      label: 'Messages', notif: true },
    { id: 'favorites',     label: 'Saved Talents' },
  ]

  function handleTopNavTab(tab) {
    if (tab.routed) { navigate(tab.routed); return }
    if (location.pathname !== '/brand-dashboard') { navigate(`/brand-dashboard?tab=${tab.id}`); return }
    setActiveTab(tab.id)
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
      {showTour && (
        <OnboardingTour
          role="brand"
          onClose={() => setShowTour(false)}
          setActiveTab={setActiveTab}
        />
      )}

      {/* ── Official Brandior Navbar ── */}
      <Navbar forceRole="brand" />

      {/* Content — pt-16 clears the fixed Navbar */}
      <div className="pt-16 flex flex-col min-h-screen">
        <AnnouncementBanner role="brand" />
        <main className="flex-1 overflow-hidden">
          {activeTab === 'talents' ? (
            <div className="pb-24 md:pb-0">
              <BrandFindCreatorsContent />
            </div>
          ) : (
            <div className="p-4 sm:p-6 pb-24 md:pb-6">
              <div className="max-w-screen-xl mx-auto">
              {loading ? (
                <div className="flex items-center justify-center py-20">
                  <div className="w-8 h-8 rounded-full border-3 border-purple-200 border-t-purple-600 animate-spin" style={{ borderWidth: '3px' }} />
                </div>
              ) : (
                <>
                  {activeTab === 'post-campaign' && <PostCampaignTab onCreated={() => navigate('/brand/my-campaigns')} />}
                  {activeTab === 'overview' && (
                    <OverviewTab
                      activeOrders={activeOrders}
                      pendingReview={pendingReview}
                      completedOrders={completedOrders}
                      setActiveTab={setActiveTab}
                    />
                  )}
                  {activeTab === 'analytics' && <BrandAnalyticsTab />}
                  {activeTab === 'collabs' && (
                    <>
                      <BrandHireRequestsPanel />
                      <BrandCustomOffersPanel />
                      <CampaignsTab
                        activeOrders={activeOrders}
                        completedOrders={completedOrders}
                        onPayNow={setPaymentModal}
                        onApprove={handleApprove}
                        onRevision={setRevisionModal}
                        onReview={setReviewModal}
                        onDispute={handleDispute}
                        onCancelRequest={handleCancelRequest}
                        onCancelRespond={handleCancelRespond}
                      />
                    </>
                  )}
                  {activeTab === 'notifications' && <BrandNotificationsTab />}
                  {activeTab === 'wallet' && <WalletTab />}
                  {activeTab === 'payments' && (
                    <PaymentsTab orders={orders} totalSpent={totalSpent} onPayNow={setPaymentModal} onApprove={handleApprove} onRevision={setRevisionModal} />
                  )}
                  {activeTab === 'favorites' && <FavoritesTab />}
                  {activeTab === 'messages' && (
                    <MessagingPanel userId={localStorage.getItem('brandiór_user') || ''} userType="brand" initialConvId={initialConvId}
                      targetCreatorId={searchParams.get('to')} targetCampaignId={searchParams.get('campaign')} />
                  )}
                  {activeTab === 'invite' && <InviteTab userType="brand" />}
                  {activeTab === 'settings' && (
                    <SettingsTab />
                  )}
                </>
              )}
              </div>
            </div>
          )}
        </main>

        {/* ── Mobile bottom tab bar ── */}
        <BrandBottomNav active={activeTab} onSelectTab={setActiveTab} />
      </div>{/* end pt-16 wrapper */}

      {/* Modals */}
      {paymentModal && (
        <PaymentModal
          order={paymentModal}
          onClose={() => setPaymentModal(null)}
          onSuccess={handlePaySuccess}
        />
      )}
      {revisionModal && (
        <RevisionModal
          order={revisionModal}
          onClose={() => setRevisionModal(null)}
          onSubmit={handleRevision}
        />
      )}

      {reviewModal && (
        <ReviewModal
          order={reviewModal}
          onClose={() => setReviewModal(null)}
          onSubmitted={() => showToast('Review submitted! Thank you.')}
        />
      )}
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Creator-mode activation modal */}
      {showCreatorSetup && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4" onClick={() => !csActivating && setShowCreatorSetup(false)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
            <div className="flex flex-col items-center mb-5">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3" style={{ backgroundColor: '#7c3aed18' }}>
                <span className="text-2xl">✨</span>
              </div>
              <h2 className="text-lg font-black text-center" style={{ color: '#0F0020' }}>Choose your creator handle</h2>
              <p className="text-sm text-center mt-1" style={{ color: 'rgba(15,0,32,0.4)' }}>This will be your public username on Brandior. You can change it later.</p>
            </div>

            <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Username</p>
            <div className="flex items-center border-2 rounded-xl px-4 py-3 mb-2 transition-colors"
              style={{ borderColor: csUsernameStatus === 'available' ? '#16a34a' : csUsernameStatus === 'taken' || csUsernameStatus === 'invalid' ? '#ef4444' : '#e5e7eb' }}>
              <span className="font-bold mr-1" style={{ color: '#7c3aed' }}>@</span>
              <input
                className="flex-1 text-sm font-bold outline-none bg-transparent" style={{ color: '#0F0020' }}
                placeholder="your_handle"
                value={csUsername}
                onChange={e => handleCsUsernameChange(e.target.value)}
                autoFocus
                spellCheck={false}
              />
              {csUsernameStatus === 'checking'  && <div className="w-4 h-4 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin ml-2" />}
              {csUsernameStatus === 'available' && <span className="ml-2 text-green-600 text-base">✓</span>}
              {csUsernameStatus === 'taken'     && <span className="ml-2 text-red-500 text-base">✗</span>}
              {csUsernameStatus === 'invalid'   && <span className="ml-2 text-amber-500 text-base">!</span>}
            </div>
            {csUsernameStatus === 'available' && <p className="text-xs font-semibold text-green-600 mb-3">@{csUsername} is available</p>}
            {csUsernameStatus === 'taken'     && <p className="text-xs font-semibold text-red-500 mb-3">@{csUsername} is already taken — try another</p>}
            {csUsernameStatus === 'invalid'   && <p className="text-xs font-semibold text-amber-500 mb-3">Letters, numbers and underscores only. Min 3 characters.</p>}
            {!['available','taken','invalid','checking'].includes(csUsernameStatus) && <div className="mb-3" />}

            {csError && <p className="text-xs font-semibold text-red-500 mb-3">{csError}</p>}
            <button onClick={activateCreatorMode} disabled={csUsernameStatus !== 'available' || csActivating}
              className="w-full py-3 rounded-xl text-white font-bold text-sm transition-opacity disabled:opacity-40"
              style={{ backgroundColor: '#7c3aed' }}>
              {csActivating ? 'Activating…' : 'Activate Creator Mode →'}
            </button>
            <button onClick={() => setShowCreatorSetup(false)} disabled={csActivating}
              className="w-full mt-2 py-2 text-sm transition-colors disabled:opacity-40" style={{ color: 'rgba(15,0,32,0.4)' }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function BrandAvatarMenu({ onSwitchToCreator }) {
  const [open, setOpen] = useState(false)
  const [userEmail, setUserEmail] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const ref = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session?.user) return
      setUserEmail(session.user.email || '')
      supabase.from('profiles').select('avatar_url').eq('id', session.user.id).single()
        .then(({ data }) => { if (data?.avatar_url) setAvatarUrl(data.avatar_url) })
    })
  }, [])

  async function handleLogout() {
    setOpen(false)
    await logout()
    navigate('/')
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(v => !v)} className="relative focus:outline-none">
        {avatarUrl
          ? <img src={avatarUrl} alt="Profile" className="w-8 h-8 rounded-full object-cover ring-2 ring-white/20" />
          : <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white" style={{ backgroundColor: darkPurple }}>
              {userEmail ? userEmail[0].toUpperCase() : 'B'}
            </div>
        }
      </button>
      {open && (
        <div className="absolute right-0 top-11 w-56 rounded-2xl shadow-xl overflow-hidden z-50"
          style={{ backgroundColor: '#1e0a3c', border: '1px solid rgba(196,181,253,0.15)' }}>
          <div className="px-4 py-3 border-b" style={{ borderColor: 'rgba(196,181,253,0.1)' }}>
            <p className="text-white text-sm font-semibold">Brand Account</p>
            <p className="text-white/35 text-xs truncate">{userEmail || 'Loading...'}</p>
          </div>
          {/* Secondary destinations */}
          {[
            { label: 'Dashboard',     Icon: LayoutDashboard, href: '/brand-dashboard' },
            { label: 'Analytics',     Icon: TrendingUp,      href: '/brand-dashboard?tab=analytics' },
            { label: 'Wallet',        Icon: Wallet,          href: '/brand-dashboard?tab=wallet' },
            { label: 'Transactions',  Icon: ArrowLeftRight,  href: '/brand-dashboard?tab=payments' },
            { label: 'Notifications', Icon: Bell,            href: '/brand-dashboard?tab=notifications' },
            { label: 'Settings',      Icon: Settings,        href: '/brand-dashboard?tab=settings' },
          ].map(({ label, Icon, href }) => (
            <button key={label}
              onClick={() => { setOpen(false); navigate(href) }}
              className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full transition-colors text-left"
              style={{ color: 'rgba(255,255,255,0.45)' }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.75)' }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = ''; e.currentTarget.style.color = 'rgba(255,255,255,0.45)' }}>
              <Icon className="w-4 h-4 flex-shrink-0" /> {label}
            </button>
          ))}
          <div className="border-t" style={{ borderColor: 'rgba(196,181,253,0.1)' }}>
            <button
              onClick={() => { setOpen(false); onSwitchToCreator() }}
              className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full transition-colors text-left"
              style={{ color: 'rgba(255,255,255,0.45)' }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.75)' }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = ''; e.currentTarget.style.color = 'rgba(255,255,255,0.45)' }}>
              <ArrowLeftRight className="w-4 h-4" /> Switch to Creator Account
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium w-full transition-colors text-left"
              style={{ color: '#c4b5fd' }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(196,181,253,0.08)'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = ''}>
              <LogOut className="w-4 h-4" /> Log Out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const ROUTED_BRAND_TABS = {
  talents:        '/brand/find-creators',
  'my-campaigns': '/brand/my-campaigns',
}

function SidebarContent({ activeTab, setActiveTab, dashLogo, onSwitchToCreator }) {
  const navigate = useNavigate()
  const referralsOn = useFeatureEnabled('featureReferrals')
  const location = useLocation()

  return (
    <>
      <div className="p-5 border-b border-white/10">
        <Link to="/" className="block -mx-5">
          <img src={dashLogo} alt="Brandior" className="w-full object-contain object-left px-5" style={{ height: '160px' }} />
        </Link>
        <div className="mt-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full"
            style={{ backgroundColor: 'rgba(124,58,237,0.2)', color: '#c4b5fd', border: '1px solid rgba(124,58,237,0.35)' }}>
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-violet-400" />
            Brand Account
          </span>
        </div>
      </div>
      <nav className="flex-1 p-4 space-y-1">
        {NAV_ITEMS.filter(({ id }) => referralsOn || id !== 'invite').map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              if (ROUTED_BRAND_TABS[id]) {
                navigate(ROUTED_BRAND_TABS[id])
              } else if (location.pathname !== '/brand-dashboard') {
                navigate(id === 'overview' ? '/brand-dashboard' : `/brand-dashboard?tab=${id}`)
              } else {
                setActiveTab(id)
              }
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left"
            style={
              activeTab === id
                ? { backgroundColor: 'color-mix(in srgb, var(--b-brandMenuBg) 15%, transparent)', color: 'var(--b-brandMenuBg)', border: '1px solid color-mix(in srgb, var(--b-brandMenuBg) 25%, transparent)' }
                : { color: 'rgba(255,255,255,0.4)', border: '1px solid transparent' }
            }
            onMouseEnter={e => { if (activeTab !== id) { e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--b-brandMenuBg) 8%, transparent)'; e.currentTarget.style.color = 'var(--b-brandMenuBg)' } }}
            onMouseLeave={e => { if (activeTab !== id) { e.currentTarget.style.backgroundColor = ''; e.currentTarget.style.color = 'rgba(255,255,255,0.4)' } }}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            <span className="flex-1">{label}</span>
          </button>
        ))}
      </nav>
      <div className="p-4 border-t border-white/10 space-y-1">
        <Link to="/brand/find-creators" className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-white/60 hover:text-white hover:bg-white/10 transition-colors">
          <ExternalLink className="w-4 h-4" />
          Browse Talents
        </Link>
        <button onClick={onSwitchToCreator}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition-colors text-left"
          style={{ color: 'rgba(255,255,255,0.45)' }}
          onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.75)' }}
          onMouseLeave={e => { e.currentTarget.style.backgroundColor = ''; e.currentTarget.style.color = 'rgba(255,255,255,0.45)' }}>
          <ArrowLeftRight className="w-4 h-4 flex-shrink-0" />
          Switch to Creator Account
        </button>
      </div>
    </>
  )
}


// Badge style for a creator's tier, or null when they haven't earned one (→ no badge)
function tierStyle(value) {
  const t = getCreatorTier(value)
  return t ? { label: t.label, bg: t.color + '18', color: t.color, border: t.color + '40' } : null
}

function TalentMiniCard({ talent }) {
  const tier = tierStyle(talent.tier)
  const { toggle, isFav } = useFavorites()
  const faved = isFav(talent.id)
  return (
    <div className="bg-white rounded-2xl p-4 flex flex-col gap-3 hover:shadow-md transition-shadow"
      style={{ border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.06)' }}>
      <div className="flex items-center gap-3">
        {talent.avatar
          ? <img src={talent.avatar} alt={talent.name}
              className="w-12 h-12 rounded-full object-cover flex-shrink-0"
              onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex' }} />
          : null}
        <div className="w-12 h-12 rounded-full flex-shrink-0 items-center justify-center text-white font-bold text-sm"
          style={{ backgroundColor: darkPurple, display: talent.avatar ? 'none' : 'flex' }}>
          {(talent.name || '?')[0].toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-sm truncate" style={{ color: '#0F0020' }}>{talent.name}</p>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            onClick={() => toggle(talent)}
            className="w-7 h-7 rounded-full flex items-center justify-center transition-colors"
            style={{ backgroundColor: faved ? '#fff0f5' : '#f9f9f9' }}
            title={faved ? 'Remove from saved' : 'Save talent'}
          >
            <Heart className="w-3.5 h-3.5" fill={faved ? pink : 'none'}
              style={{ color: faved ? pink : '#d1d5db' }} />
          </button>
          {tier && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
            style={{ backgroundColor: tier.bg, color: tier.color, border: `1px solid ${tier.border}` }}>
            {tier.label}
          </span>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>
        <span className="truncate">{talent.niche}</span>
        <span className="font-semibold flex-shrink-0 ml-2" style={{ color: 'rgba(15,0,32,0.6)' }}>{talent.followers}</span>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-0.5">
          {[1,2,3,4,5].map(i => (
            <svg key={i} className="w-3 h-3" fill={talent.rating > 0 && i <= Math.round(talent.rating) ? '#D4AF37' : '#e5e7eb'} viewBox="0 0 20 20">
              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
            </svg>
          ))}
          <span className="ml-1 text-xs font-semibold" style={{ color: 'rgba(15,0,32,0.5)' }}>{talent.rating > 0 ? talent.rating : 'New'}</span>
        </div>
        <AllInFrom amount={talent.from} className="text-xs font-bold" style={{ color: '#7c3aed' }} />
      </div>
      <Link to={creatorPath(talent)}
        className="w-full text-center text-xs font-semibold py-2 rounded-xl text-white transition-opacity hover:opacity-90"
        style={{ backgroundColor: darkPurple }}>
        View Profile
      </Link>
    </div>
  )
}

// ── Post Campaign ─────────────────────────────────────────────────────────────
const CAMPAIGN_NICHES = ['Fashion','Beauty','Tech','Food','Fitness','Lifestyle','Comedy','Travel','Fintech','Business','Voiceover','Gaming']
const COLLAB_TYPES    = ['UGC', 'Instagram Reel', 'TikTok', 'YouTube', 'Twitter/X', 'Podcast', 'Blog', 'Other']

function PostCampaignTab({ onCreated }) {
  const [title,    setTitle]    = useState('')
  const [niche,    setNiche]    = useState('')
  const [type,     setType]     = useState('UGC')
  const [brief,    setBrief]    = useState('')
  const [budget,   setBudget]   = useState('')
  const [timeline, setTimeline] = useState('')
  const [saving,   setSaving]   = useState(false)
  const [error,    setError]    = useState('')
  const [done,     setDone]     = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!title.trim())   { setError('Campaign title is required.'); return }
    if (!niche)          { setError('Please choose a niche.'); return }
    if (!brief.trim())   { setError('Brief is required.'); return }
    const budgetNum = Number(budget)
    if (!budget || budgetNum < 20000) { setError('Budget must be at least ₦20,000.'); return }
    if (!timeline.trim()) { setError('Timeline is required.'); return }

    setSaving(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')
      const { error: dbErr } = await supabase.from('public_jobs').insert({
        brand_id:       user.id,
        status:         'open',
        campaign_name:  title.trim(),
        niche,
        collab_type:    type,
        brief:          brief.trim(),
        budget:         budgetNum,
        timeline:       timeline.trim(),
        applicants_count: 0,
      })
      if (dbErr) throw dbErr
      setDone(true)
      onCreated?.()
    } catch (err) {
      setError(err.message || 'Could not post campaign. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const inputStyle = { border: '1.5px solid #e9d5ff', backgroundColor: '#fff', color: '#0F0020' }
  const focusOn  = e => { e.target.style.borderColor = '#c4b5fd'; e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.10)' }
  const focusOff = e => { e.target.style.borderColor = '#e9d5ff'; e.target.style.boxShadow = 'none' }

  if (done) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="rounded-2xl p-10 text-center" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 20px rgba(124,58,237,0.07)' }}>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5" style={{ backgroundColor: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)' }}>
            <CheckCircle className="w-7 h-7" style={{ color: '#16a34a' }} />
          </div>
          <h2 className="text-xl font-black mb-2" style={{ color: '#0e0020' }}>Campaign Posted!</h2>
          <p className="text-sm mb-7" style={{ color: 'rgba(15,0,32,0.5)', lineHeight: '1.65' }}>
            Creators can now discover and pitch for your campaign.<br />Go to <strong style={{ color: '#4c1d95' }}>My Campaigns</strong> to review applicants.
          </p>
          <button
            onClick={() => { setDone(false); setTitle(''); setNiche(''); setBrief(''); setBudget(''); setTimeline('') }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: '#7c3aed' }}>
            <Plus className="w-4 h-4" /> Post another campaign
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto">

      {/* ── Page header ── */}
      <div className="mb-7">
        <h2 className="text-xl sm:text-2xl font-black leading-tight" style={{ color: '#0e0020' }}>Post a Campaign</h2>
        <p className="text-sm mt-1" style={{ color: 'rgba(15,0,32,0.5)' }}>
          Publish a brief. Creators discover it and pitch. You choose who to hire.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">

        {/* ── 01 Campaign basics ── */}
        <div className="rounded-2xl p-5 sm:p-6" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.05)' }}>
          <p className="text-[10px] font-black uppercase tracking-widest mb-4" style={{ color: 'rgba(124,58,237,0.5)' }}>01 — Campaign basics</p>
          <div>
            <label className="text-xs font-bold uppercase tracking-widest block mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Campaign title</label>
            <input
              value={title} onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Ramadan campaign — Instagram Reel"
              className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
              style={inputStyle}
              onFocus={focusOn} onBlur={focusOff}
            />
          </div>
        </div>

        {/* ── 02 Creator requirements ── */}
        <div className="rounded-2xl p-5 sm:p-6" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.05)' }}>
          <p className="text-[10px] font-black uppercase tracking-widest mb-4" style={{ color: 'rgba(124,58,237,0.5)' }}>02 — Creator requirements</p>

          <div className="space-y-5">
            <div>
              <label className="text-xs font-bold uppercase tracking-widest block mb-2.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Niche</label>
              <div className="flex flex-wrap gap-2">
                {CAMPAIGN_NICHES.map(n => (
                  <button key={n} type="button" onClick={() => setNiche(n)}
                    className="text-xs font-bold px-3 py-1.5 rounded-full transition-all"
                    style={niche === n
                      ? { backgroundColor: '#7c3aed', color: '#fff', border: '1.5px solid #7c3aed' }
                      : { backgroundColor: '#f3eeff', color: '#4c1d95', border: '1.5px solid #e9d5ff' }}>
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold uppercase tracking-widest block mb-2.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Content type</label>
              <div className="flex flex-wrap gap-2">
                {COLLAB_TYPES.map(t => (
                  <button key={t} type="button" onClick={() => setType(t)}
                    className="text-xs font-bold px-3 py-1.5 rounded-full transition-all"
                    style={type === t
                      ? { backgroundColor: '#4c1d95', color: '#fff', border: '1.5px solid #4c1d95' }
                      : { backgroundColor: '#f3eeff', color: '#4c1d95', border: '1.5px solid #e9d5ff' }}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── 03 Campaign brief ── */}
        <div className="rounded-2xl p-5 sm:p-6" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.05)' }}>
          <p className="text-[10px] font-black uppercase tracking-widest mb-4" style={{ color: 'rgba(124,58,237,0.5)' }}>03 — Campaign brief</p>
          <label className="text-xs font-bold uppercase tracking-widest block mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Brief</label>
          <textarea
            value={brief} onChange={e => setBrief(e.target.value)} rows={7}
            placeholder="Describe what you need. Include product details, key messages, dos/don'ts, required hashtags, deliverables, etc."
            className="w-full px-4 py-3.5 rounded-xl text-sm outline-none resize-none leading-relaxed transition-all"
            style={inputStyle}
            onFocus={focusOn} onBlur={focusOff}
          />
          <p className="text-[11px] mt-2" style={{ color: 'rgba(15,0,32,0.35)' }}>
            A clear, detailed brief attracts better-matched creators.
          </p>
        </div>

        {/* ── 04 Budget & timeline ── */}
        <div className="rounded-2xl p-5 sm:p-6" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.05)' }}>
          <p className="text-[10px] font-black uppercase tracking-widest mb-4" style={{ color: 'rgba(124,58,237,0.5)' }}>04 — Budget & timeline</p>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold uppercase tracking-widest block mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Budget</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold pointer-events-none" style={{ color: 'rgba(124,58,237,0.5)' }}>₦</span>
                <input
                  value={budget} onChange={e => setBudget(e.target.value.replace(/\D/g, ''))} inputMode="numeric"
                  placeholder="50,000"
                  className="w-full pl-8 pr-4 py-3 rounded-xl text-sm outline-none transition-all"
                  style={inputStyle}
                  onFocus={focusOn} onBlur={focusOff}
                />
              </div>
              <p className="text-[11px] mt-1.5" style={{ color: 'rgba(15,0,32,0.35)' }}>Minimum ₦20,000</p>
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-widest block mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Deadline / timeline</label>
              <input
                value={timeline} onChange={e => setTimeline(e.target.value)}
                placeholder="e.g. 7 days, Dec 31 2026"
                className="w-full px-4 py-3 rounded-xl text-sm outline-none transition-all"
                style={inputStyle}
                onFocus={focusOn} onBlur={focusOff}
              />
            </div>
          </div>
        </div>

        {/* ── 05 Publish ── */}
        {error && (
          <div className="rounded-xl px-4 py-3 text-sm font-semibold" style={{ backgroundColor: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }}>
            {error}
          </div>
        )}

        <button
          type="submit" disabled={saving}
          className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-black text-white text-sm disabled:opacity-50 transition-opacity hover:opacity-92"
          style={{ backgroundColor: '#7c3aed' }}>
          {saving
            ? <><Loader2 className="w-4 h-4 animate-spin" /> Publishing…</>
            : <><Megaphone className="w-4 h-4" /> Publish Campaign</>}
        </button>
        <p className="text-center text-xs" style={{ color: 'rgba(15,0,32,0.35)' }}>
          Your campaign will be visible to all creators on Brandior immediately.
        </p>
      </form>
    </div>
  )
}

// ── My Campaigns ──────────────────────────────────────────────────────────────
function CampaignSkeleton() {
  return (
    <div className="rounded-2xl p-5 animate-pulse" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1 space-y-1.5">
          <div className="h-2.5 rounded-full w-28" style={{ backgroundColor: '#f3eeff' }} />
          <div className="h-4 rounded-full w-56" style={{ backgroundColor: '#ede9fe' }} />
        </div>
        <div className="h-5 w-14 rounded-full" style={{ backgroundColor: '#f3eeff' }} />
      </div>
      <div className="flex gap-3 mb-4">
        <div className="h-2.5 rounded-full w-20" style={{ backgroundColor: '#f3eeff' }} />
        <div className="h-2.5 rounded-full w-24" style={{ backgroundColor: '#f3eeff' }} />
        <div className="h-2.5 rounded-full w-16" style={{ backgroundColor: '#f3eeff' }} />
      </div>
      <div className="flex gap-2">
        <div className="flex-1 h-9 rounded-xl" style={{ backgroundColor: '#ede9fe' }} />
        <div className="w-20 h-9 rounded-xl" style={{ backgroundColor: '#f3eeff' }} />
      </div>
    </div>
  )
}

function MyCampaignsTab() {
  const [campaigns, setCampaigns]       = useState([])
  const [loading, setLoading]           = useState(true)
  const [selected, setSelected]         = useState(null) // campaign with applicants view
  const [applicants, setApplicants]     = useState([])
  const [appsLoading, setAppsLoading]   = useState(false)
  const [toggling, setToggling]         = useState(null)

  async function load() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setLoading(false); return }
    const { data } = await supabase
      .from('public_jobs')
      .select('*, applications:job_applications(count)')
      .eq('brand_id', user.id)
      .order('created_at', { ascending: false })
    setCampaigns(data || [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function viewApplicants(campaign) {
    setSelected(campaign)
    setAppsLoading(true)
    // Two steps: job_applications.creator_id references auth.users (not profiles), so a
    // profiles!creator_id join fails (PGRST200), and profiles has no username column.
    const { data } = await supabase
      .from('job_applications')
      .select('*')
      .eq('job_id', campaign.id)
      .order('created_at', { ascending: false })
    let apps = data || []
    const ids = [...new Set(apps.map(a => a.creator_id).filter(Boolean))]
    if (ids.length) {
      const { data: profiles } = await supabase.from('profiles')
        .select('id, full_name, avatar_url, creator_avatar_url, handle, niches, tier, avg_rating, min_price').in('id', ids)
      const byId = Object.fromEntries((profiles || []).map(p => [p.id, p]))
      apps = apps.map(a => ({ ...a, creator: byId[a.creator_id] || null }))
    }
    setApplicants(apps)
    setAppsLoading(false)
  }

  async function toggleStatus(campaign) {
    setToggling(campaign.id)
    const newStatus = campaign.status === 'open' ? 'closed' : 'open'
    await supabase.from('public_jobs').update({ status: newStatus }).eq('id', campaign.id)
    setCampaigns(prev => prev.map(c => c.id === campaign.id ? { ...c, status: newStatus } : c))
    if (selected?.id === campaign.id) setSelected(prev => ({ ...prev, status: newStatus }))
    setToggling(null)
  }

  // ── Detail view ──────────────────────────────────────────────────────────────
  if (selected) {
    return (
      <div className="max-w-3xl mx-auto">
        <button onClick={() => setSelected(null)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold mb-5 transition-opacity hover:opacity-70"
          style={{ color: '#7c3aed', background: 'none', border: 'none', cursor: 'pointer' }}>
          <ChevronLeft className="w-4 h-4" /> My Campaigns
        </button>

        {/* Campaign header card */}
        <div className="rounded-2xl p-5 sm:p-6 mb-5" style={{ background: 'linear-gradient(135deg, #1a0035, #3d0080)', border: '1px solid rgba(196,181,253,0.2)' }}>
          <div className="flex items-start justify-between gap-3 mb-1">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: '#c084fc' }}>
              {[selected.niche, selected.collab_type].filter(Boolean).join(' · ')}
            </p>
            <span className="text-[11px] font-bold px-3 py-1 rounded-full flex-shrink-0"
              style={{ backgroundColor: selected.status === 'open' ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.1)', color: selected.status === 'open' ? '#86efac' : 'rgba(255,255,255,0.5)' }}>
              {selected.status === 'open' ? 'Open' : 'Closed'}
            </span>
          </div>
          <h2 className="text-xl font-black text-white mb-2">{selected.campaign_name}</h2>
          <div className="flex flex-wrap gap-4 text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>
            <span className="font-semibold" style={{ color: '#c084fc' }}>₦{Number(selected.budget).toLocaleString()}</span>
            <span>{selected.timeline}</span>
          </div>
          {selected.brief && (
            <p className="text-sm mt-4 leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '1rem' }}>
              {selected.brief}
            </p>
          )}
        </div>

        {/* Pitches header row */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-black text-lg" style={{ color: '#0e0020' }}>
            {appsLoading ? 'Loading pitches…' : `${applicants.length} Pitch${applicants.length !== 1 ? 'es' : ''}`}
          </h3>
          <button onClick={() => toggleStatus(selected)} disabled={toggling === selected.id}
            className="text-xs font-bold px-4 py-2 rounded-xl border transition-all disabled:opacity-40"
            style={{ borderColor: '#e9d5ff', color: '#7c3aed', backgroundColor: '#fff' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.04)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = '#fff'}>
            {toggling === selected.id ? 'Updating…' : selected.status === 'open' ? 'Close Campaign' : 'Reopen Campaign'}
          </button>
        </div>

        {appsLoading ? (
          <div className="flex justify-center py-16">
            <div className="w-6 h-6 rounded-full animate-spin" style={{ border: '2px solid #e9d5ff', borderTopColor: '#7c3aed' }} />
          </div>
        ) : applicants.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4"
              style={{ backgroundColor: 'rgba(124,58,237,0.07)', border: '1px solid #e9d5ff' }}>
              <Users className="w-6 h-6" style={{ color: '#7c3aed' }} />
            </div>
            <p className="font-black mb-1" style={{ color: '#0e0020' }}>No pitches yet</p>
            <p className="text-sm" style={{ color: 'rgba(15,0,32,0.5)' }}>Your campaign is live and visible to creators.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {applicants.map(app => {
              const c = app.creator || {}
              const tierInfo = getCreatorTier(c.tier)   // null = no tier yet
              return (
                <div key={app.id} className="rounded-2xl p-5" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 10px rgba(124,58,237,0.04)' }}>
                  <div className="flex items-start gap-3 mb-3">
                    {(c.creator_avatar_url || c.avatar_url)
                      ? <img src={c.creator_avatar_url || c.avatar_url} alt={c.full_name} className="w-11 h-11 rounded-xl object-cover flex-shrink-0" />
                      : <div className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-white text-sm flex-shrink-0" style={{ backgroundColor: '#4c1d95' }}>{(c.full_name || '?')[0]}</div>}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm" style={{ color: '#0e0020' }}>{c.full_name || 'Creator'}</span>
                        {tierInfo && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: tierInfo.color + '1a', color: tierInfo.color }}>
                            {tierInfo.label}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs" style={{ color: 'rgba(15,0,32,0.45)' }}>
                        {c.niches?.length > 0 && <span>{c.niches[0]}</span>}
                        {c.avg_rating > 0 && <span>★ {c.avg_rating}</span>}
                        {c.min_price > 0 && <AllInFrom amount={c.min_price} style={{ color: '#7c3aed' }} />}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 mt-0.5"
                      style={{ backgroundColor: '#f3eeff', color: '#7c3aed' }}>
                      {timeAgo(app.created_at)}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed mb-3"
                    style={{ color: 'rgba(15,0,32,0.6)', backgroundColor: 'rgba(124,58,237,0.04)', borderRadius: '0.625rem', padding: '0.625rem 0.875rem' }}>
                    "{app.pitch}"
                  </p>
                  <Link to={creatorPath(c)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-xl text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: '#4c1d95' }}>
                    View Profile <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  // ── List view ────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-3xl mx-auto">

      {/* Header row */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-black leading-tight" style={{ color: '#0e0020' }}>My Campaigns</h2>
          <p className="text-sm mt-0.5" style={{ color: 'rgba(15,0,32,0.5)' }}>
            {loading ? '' : `${campaigns.length} campaign${campaigns.length !== 1 ? 's' : ''}`}
          </p>
        </div>
        <Link
          to="/brand/post-campaign"
          className="inline-flex items-center gap-1.5 text-sm font-bold px-4 py-2.5 rounded-xl text-white flex-shrink-0 transition-opacity hover:opacity-90"
          style={{ backgroundColor: '#7c3aed' }}
          onClick={() => {
            const event = new CustomEvent('brandior:set-tab', { detail: 'post-campaign' })
            window.dispatchEvent(event)
          }}>
          <Plus className="w-4 h-4" /> New Campaign
        </Link>
      </div>

      {/* Loading skeletons */}
      {loading && (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => <CampaignSkeleton key={i} />)}
        </div>
      )}

      {/* Empty state */}
      {!loading && campaigns.length === 0 && (
        <div className="rounded-2xl p-10 text-center" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5"
            style={{ backgroundColor: 'rgba(124,58,237,0.07)', border: '1px solid #e9d5ff' }}>
            <Megaphone className="w-6 h-6" style={{ color: '#7c3aed' }} />
          </div>
          <p className="font-black text-base mb-2" style={{ color: '#0e0020' }}>No campaigns yet</p>
          <p className="text-sm mb-7" style={{ color: 'rgba(15,0,32,0.5)', lineHeight: '1.65' }}>
            Post a campaign and creators on Brandior<br />will discover it and pitch directly.
          </p>
          <Link
            to="/brand/post-campaign"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: '#7c3aed' }}>
            <Plus className="w-4 h-4" /> Post a Campaign
          </Link>
          <p className="text-sm mt-5" style={{ color: 'rgba(15,0,32,0.5)' }}>
            Or{' '}
            <Link to="/brand/find-creators" className="font-bold underline" style={{ color: '#7c3aed' }}>
              find a creator to hire now
            </Link>
            .
          </p>
        </div>
      )}

      {/* Campaign list */}
      {!loading && campaigns.length > 0 && (
        <div className="space-y-4">
          {campaigns.map(c => {
            const appCount = c.applications?.[0]?.count ?? 0
            const isOpen = c.status === 'open'
            return (
              <div
                key={c.id}
                className="rounded-2xl p-5 transition-all"
                style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.05)' }}
                onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 20px rgba(124,58,237,0.10)'; e.currentTarget.style.borderColor = '#c4b5fd' }}
                onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 2px 12px rgba(124,58,237,0.05)'; e.currentTarget.style.borderColor = '#e9d5ff' }}
              >
                {/* Title row */}
                <div className="flex items-start justify-between gap-3 mb-1.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold mb-1" style={{ color: '#7c3aed' }}>
                      {[c.niche, c.collab_type].filter(Boolean).join(' · ')}
                    </p>
                    <h3 className="font-black text-base leading-snug" style={{ color: '#0e0020' }}>{c.campaign_name}</h3>
                  </div>
                  <span
                    className="text-[11px] font-bold px-2.5 py-1 rounded-full flex-shrink-0 mt-0.5"
                    style={{ backgroundColor: isOpen ? '#dcfce7' : 'rgba(15,0,32,0.06)', color: isOpen ? '#16a34a' : 'rgba(15,0,32,0.45)' }}>
                    {isOpen ? 'Open' : 'Closed'}
                  </span>
                </div>

                {/* Meta row */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-4 text-xs" style={{ color: 'rgba(15,0,32,0.45)' }}>
                  <span className="font-semibold" style={{ color: '#7c3aed' }}>₦{Number(c.budget).toLocaleString()}</span>
                  <span>{c.timeline}</span>
                  <span>{timeAgo(c.created_at)}</span>
                </div>

                {/* Pitch count signal */}
                <div className="flex items-center gap-2 mb-4 py-2.5 px-3 rounded-xl"
                  style={{ backgroundColor: appCount > 0 ? 'rgba(124,58,237,0.06)' : 'rgba(15,0,32,0.03)', border: `1px solid ${appCount > 0 ? '#e9d5ff' : 'rgba(15,0,32,0.06)'}` }}>
                  <Users className="w-3.5 h-3.5 flex-shrink-0" style={{ color: appCount > 0 ? '#7c3aed' : 'rgba(15,0,32,0.3)' }} />
                  <span className={`text-sm font-black`} style={{ color: appCount > 0 ? '#4c1d95' : 'rgba(15,0,32,0.35)' }}>
                    {appCount} {appCount === 1 ? 'pitch' : 'pitches'}
                  </span>
                  {appCount > 0 && <span className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>— ready to review</span>}
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <button
                    onClick={() => viewApplicants(c)}
                    className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: '#7c3aed' }}>
                    View Pitches
                  </button>
                  <button
                    onClick={() => toggleStatus(c)} disabled={toggling === c.id}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all disabled:opacity-40"
                    style={{ borderColor: '#e9d5ff', color: '#7c3aed', backgroundColor: '#fff' }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.04)'}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = '#fff'}>
                    {toggling === c.id ? '…' : isOpen ? 'Close' : 'Reopen'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function BrandAnalyticsTab() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const stats = await getBrandAnalytics(user.id)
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
      <h2 className="text-xl font-black text-brand-dpurple">Analytics</h2>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Collabs', value: data.totalCollabs, color: purple },
          { label: 'Total Spent',   value: formatNGN(data.totalSpent), color: '#0ea5e9' },
          { label: 'Completed',     value: data.completed,    color: '#16a34a' },
          { label: 'Avg Rating',    value: data.avgRating ? `${data.avgRating}★` : '—', color: '#D4AF37' },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-2xl p-4 shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
            <p className="text-xs mb-1" style={{ color: 'rgba(15,0,32,0.4)' }}>{s.label}</p>
            <p className="text-2xl font-black" style={{ color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Collabs over time */}
      <div className="bg-white rounded-2xl p-5 shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
        <p className="font-bold mb-4" style={{ color: "#0F0020" }}>Collabs — Last 30 Days</p>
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

      <div className="grid sm:grid-cols-2 gap-5">
        {/* Collab status breakdown */}
        <div className="bg-white rounded-2xl p-5 shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
          <p className="font-bold mb-4" style={{ color: "#0F0020" }}>Collab Status</p>
          {pieData.length > 0 ? (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width={120} height={120}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={30} outerRadius={55} dataKey="value">
                    {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2">
                {pieData.map(d => (
                  <div key={d.name} className="flex items-center gap-2 text-sm">
                    <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: d.color }} />
                    <span className="" style={{ color: 'rgba(15,0,32,0.6)' }}>{d.name}</span>
                    <span className="font-bold ml-auto" style={{ color: '#0F0020' }}>{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-28 text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>No collabs yet</div>
          )}
        </div>

        {/* Top creators by collabs */}
        <div className="bg-white rounded-2xl p-5 shadow-sm" style={{ border: '1px solid #e9d5ff' }}>
          <p className="font-bold mb-4" style={{ color: "#0F0020" }}>Top Creators by Collabs</p>
          {data.topCreators.length > 0 ? (
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={data.topCreators} layout="vertical">
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="title" width={90} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill={purple} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-28 text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>No creators yet</div>
          )}
        </div>
      </div>
    </div>
  )
}

function OverviewTab({ activeOrders, pendingReview, completedOrders, setActiveTab }) {
  const isNewAccount = activeOrders.length === 0 && completedOrders.length === 0
  const [featuredCreators, setFeaturedCreators] = useState([])
  const navigate = useNavigate()

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, handle, niches, tier, avg_rating, min_price, avatar_url, total_followers')
        .eq('role', 'creator')
        .order('avg_rating', { ascending: false })
        .limit(6)
      if (data?.length) {
        setFeaturedCreators(data.map(p => ({
          id: p.id,
          name: p.full_name || 'Creator',
          handle: p.handle ? `@${p.handle}` : '',
          niche: (p.niches || [])[0] || '',
          avatar: p.avatar_url || null,
          rating: p.avg_rating || 0,
          followers: p.total_followers ? `${Math.round(p.total_followers / 1000)}K` : '—',
          tier: p.tier || null,
          from: p.min_price || 0,
        })))
      }
    })()
  }, [])

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-black" style={{ color: '#0F0020' }}>Overview</h2>

      {/* New-brand hero — visible only when no activity yet */}
      {isNewAccount && (
        <div className="rounded-2xl p-6" style={{ background: 'linear-gradient(135deg, #1a0035 0%, #3d0080 100%)' }}>
          <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: '#c084fc' }}>Get Started</p>
          <h3 className="text-xl font-black text-white mb-2">Find the right creator for your brand</h3>
          <p className="text-sm mb-4" style={{ color: 'rgba(255,255,255,0.6)' }}>Discover creators, compare their profiles and rates, and find the right talent for your next campaign.</p>
          <button
            onClick={() => navigate('/brand/find-creators')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-opacity hover:opacity-90"
            style={{ backgroundColor: '#c084fc', color: '#1a0035' }}>
            Explore Creators <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Active Collabs" value={activeOrders.length} icon={ShoppingBag} color={purple} />
        <StatCard label="Pending Review" value={pendingReview.length} icon={RotateCcw} color="#f59e0b" />
        <StatCard label="Completed" value={completedOrders.length} icon={CheckCircle} color="#16a34a" />
      </div>

      {/* Featured Talents */}
      {featuredCreators.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-black" style={{ color: '#0F0020' }}>Top Creators</h3>
            <Link to="/brand/find-creators" className="text-sm font-medium flex items-center gap-1" style={{ color: purple }}>
              Browse all <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredCreators.map(c => <TalentMiniCard key={c.id} talent={c} />)}
          </div>
        </div>
      )}
    </div>
  )
}

const ORDER_STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending Payment' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'revision_requested', label: 'Revision' },
]

function CampaignsTab({ activeOrders, completedOrders, onPayNow, onApprove, onRevision, onReview, onDispute, onCancelRequest, onCancelRespond }) {
  const [sub, setSub] = useState('active')
  const needsAttention = activeOrders.filter(o => o.status === 'delivered').length
  const tabs = [
    { id: 'active',    label: 'Active',    count: activeOrders.length },
    { id: 'completed', label: 'Completed', count: completedOrders.length },
  ]
  return (
    <div className="space-y-5">
      {/* Page header */}
      <div>
        <div className="flex items-baseline gap-3 flex-wrap mb-1">
          <h1 className="text-xl sm:text-2xl font-black leading-tight" style={{ color: '#0e0020' }}>Collabs</h1>
          {needsAttention > 0 && (
            <span className="text-xs font-bold px-2.5 py-1 rounded-full"
              style={{ backgroundColor: 'rgba(34,197,94,0.1)', color: '#15803d', border: '1px solid rgba(34,197,94,0.3)' }}>
              {needsAttention} ready to review
            </span>
          )}
        </div>
        <p className="text-sm" style={{ color: 'rgba(15,0,32,0.5)' }}>
          Manage your active and completed creator collaborations.
        </p>
      </div>

      {/* Sub-tab bar */}
      <div className="flex gap-2">
        {tabs.map(t => {
          const active = sub === t.id
          return (
            <button
              key={t.id}
              onClick={() => setSub(t.id)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all"
              style={active
                ? { backgroundColor: purple, color: '#fff', boxShadow: '0 2px 10px rgba(124,58,237,0.25)' }
                : { backgroundColor: '#fff', color: purple, border: '1.5px solid #e9d5ff' }}>
              {t.label}
              <span className="text-xs px-1.5 py-0.5 rounded-full font-black"
                style={active
                  ? { backgroundColor: 'rgba(255,255,255,0.22)', color: '#fff' }
                  : { backgroundColor: '#f3eeff', color: purple }}>
                {t.count}
              </span>
            </button>
          )
        })}
      </div>

      {sub === 'active' && (
        <OrdersTab
          title="Active Collabs"
          orders={activeOrders}
          emptyMsg="No active collabs yet."
          onPayNow={onPayNow}
          onApprove={onApprove}
          onRevision={onRevision}
          onDispute={onDispute}
          onCancelRequest={onCancelRequest}
          onCancelRespond={onCancelRespond}
        />
      )}
      {sub === 'completed' && (
        <OrdersTab
          title="Completed Collabs"
          orders={completedOrders}
          emptyMsg="No completed collabs yet."
          onPayNow={onPayNow}
          onApprove={onApprove}
          onRevision={onRevision}
          onReview={onReview}
        />
      )}
    </div>
  )
}

function OrdersTab({ title, orders, emptyMsg, onPayNow, onApprove, onRevision, onReview, onDispute, onCancelRequest, onCancelRespond }) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const filtered = orders.filter(o => {
    const nameMatch = !search || (o.talent?.name || '').toLowerCase().includes(search.toLowerCase())
    const statusMatch = statusFilter === 'all' || o.status === statusFilter
    return nameMatch && statusMatch
  })

  return (
    <div className="space-y-4">
      {/* Count */}
      {orders.length > 0 && (
        <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>
          <span className="font-black" style={{ color: darkPurple }}>{filtered.length}</span>
          {filtered.length !== orders.length && ` of ${orders.length}`}
          {' '}collab{filtered.length !== 1 ? 's' : ''}
        </p>
      )}

      {/* Filters bar */}
      {orders.length > 0 && (
        <div className="rounded-2xl p-4 space-y-3" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: 'rgba(124,58,237,0.45)' }} />
            <input
              value={search}
              onChange={e => setSearch(stripInjection(e.target.value))}
              placeholder="Search by creator name…"
              className="w-full rounded-xl text-sm focus:outline-none transition-shadow"
              style={{
                paddingLeft: '2.5rem',
                paddingRight: search ? '2.5rem' : '1rem',
                paddingTop: '0.625rem',
                paddingBottom: '0.625rem',
                backgroundColor: '#faf9ff',
                border: '1.5px solid #e9d5ff',
                color: '#0F0020',
              }}
              onFocus={e => { e.target.style.borderColor = '#c4b5fd'; e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.10)' }}
              onBlur={e => { e.target.style.borderColor = '#e9d5ff'; e.target.style.boxShadow = 'none' }}
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center"
                style={{ backgroundColor: 'rgba(124,58,237,0.08)', color: purple }}>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {/* Status pills */}
          <div className="flex flex-wrap gap-1.5">
            {ORDER_STATUS_FILTERS.map(f => {
              const active = statusFilter === f.value
              return (
                <button
                  key={f.value}
                  onClick={() => setStatusFilter(f.value)}
                  className="text-xs font-bold px-3 py-1.5 rounded-xl transition-all"
                  style={active
                    ? { backgroundColor: darkPurple, color: '#fff', border: '1.5px solid transparent' }
                    : { backgroundColor: '#fff', color: 'rgba(15,0,32,0.5)', border: '1.5px solid #e9d5ff' }}
                >
                  {f.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="text-center py-16 rounded-2xl" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5"
            style={{ backgroundColor: 'rgba(124,58,237,0.07)', border: '1px solid #e9d5ff' }}>
            <ShoppingBag className="w-6 h-6" style={{ color: purple }} />
          </div>
          <p className="font-black text-base mb-2" style={{ color: '#0e0020' }}>No collabs yet</p>
          <p className="text-sm mb-7" style={{ color: 'rgba(15,0,32,0.5)', lineHeight: '1.65' }}>
            Hire a creator and your collaboration<br />will appear here.
          </p>
          <Link to="/brand/find-creators"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: purple }}>
            Find Creators
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 rounded-2xl" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}>
          <p className="text-sm mb-3" style={{ color: 'rgba(15,0,32,0.4)' }}>No collabs match your filters</p>
          <button
            onClick={() => { setSearch(''); setStatusFilter('all') }}
            className="text-sm font-bold px-4 py-2 rounded-xl transition-opacity hover:opacity-70"
            style={{ color: purple, background: 'none', border: 'none', cursor: 'pointer' }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(order => (
            <OrderCard key={order._id} order={order} onPayNow={onPayNow} onApprove={onApprove} onRevision={onRevision} onReview={onReview} onDispute={onDispute} onCancelRequest={onCancelRequest} onCancelRespond={onCancelRespond} />
          ))}
        </div>
      )}
    </div>
  )
}

function PaymentsTab({ orders, totalSpent, onPayNow, onApprove, onRevision }) {
  const paidOrders = orders.filter(o => o.status !== 'pending' && o.status !== 'cancelled')
  const totalFees = paidOrders.reduce((sum, o) => sum + (o.serviceFee || 0), 0)
  const recentOrders = [...orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5)

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-black text-brand-dpurple">Transactions</h2>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-5">
          <p className="text-sm mb-1" style={{ color: 'rgba(15,0,32,0.5)' }}>Total Spent</p>
          <p className="text-2xl font-extrabold" style={{ color: '#7c3aed' }}>{formatNGN(totalSpent)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-5">
          <p className="text-sm mb-1" style={{ color: 'rgba(15,0,32,0.5)' }}>Service Fees Paid</p>
          <p className="text-2xl font-extrabold" style={{ color: '#0F0020' }}>{formatNGN(totalFees)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-5">
          <p className="text-sm mb-1" style={{ color: 'rgba(15,0,32,0.5)' }}>Transactions</p>
          <p className="text-2xl font-extrabold" style={{ color: '#0F0020' }}>{paidOrders.length}</p>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white rounded-2xl border border-brand-lav shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-brand-lav">
          <h3 className="font-bold" style={{ color: "#0F0020" }}>Recent Orders</h3>
        </div>
        {recentOrders.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>No orders yet</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ backgroundColor: "rgba(124,58,237,0.04)" }}>
                  <th className="text-left text-xs font-semibold px-5 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Talent</th>
                  <th className="text-left text-xs font-semibold px-3 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Package</th>
                  <th className="text-left text-xs font-semibold px-3 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Status</th>
                  <th className="text-left text-xs font-semibold px-3 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Amount</th>
                  <th className="text-left text-xs font-semibold px-3 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Date</th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {recentOrders.map(order => (
                  <tr key={order._id} className="hover:bg-[rgba(124,58,237,0.04)] transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <img
                          src={order.talent?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(order.talent?.name || 'C')}&background=4c1d95&color=fff&size=32`}
                          className="w-8 h-8 rounded-full" alt=""
                          onError={e => { e.target.src = `https://ui-avatars.com/api/?name=C&background=4c1d95&color=fff&size=32` }}
                        />
                        <span className="text-sm font-medium whitespace-nowrap" style={{ color: '#0F0020' }}>{order.talent?.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-sm whitespace-nowrap" style={{ color: 'rgba(15,0,32,0.6)' }}>{order.package?.name}</td>
                    <td className="px-3 py-3"><StatusBadge status={order.status} /></td>
                    <td className="px-3 py-3 text-sm font-semibold whitespace-nowrap" style={{ color: '#0F0020' }}>{formatNGN(order.total)}</td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap" style={{ color: 'rgba(15,0,32,0.4)' }}>{timeAgo(order.createdAt)}</td>
                    <td className="px-3 py-3">
                      <OrderActions order={order} onPayNow={onPayNow} onApprove={onApprove} onRevision={onRevision} onReview={onReview} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment history */}
      <div className="bg-white rounded-2xl border border-brand-lav shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-brand-lav">
          <h3 className="font-bold" style={{ color: "#0F0020" }}>Payment History</h3>
        </div>
        {paidOrders.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>No payments yet</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ backgroundColor: "rgba(124,58,237,0.04)" }}>
                  <th className="text-left text-xs font-semibold px-5 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Talent</th>
                  <th className="text-left text-xs font-semibold px-3 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Package</th>
                  <th className="text-left text-xs font-semibold px-3 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Amount</th>
                  <th className="text-left text-xs font-semibold px-3 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Service Fee</th>
                  <th className="text-left text-xs font-semibold px-3 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Payment Status</th>
                  <th className="text-left text-xs font-semibold px-3 py-3" style={{ color: 'rgba(15,0,32,0.5)' }}>Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {paidOrders.map(order => (
                  <tr key={order._id} className="hover:bg-[rgba(124,58,237,0.04)] transition-colors">
                    <td className="px-5 py-3 text-sm font-medium whitespace-nowrap" style={{ color: '#0F0020' }}>{order.talent?.name}</td>
                    <td className="px-3 py-3 text-sm whitespace-nowrap" style={{ color: 'rgba(15,0,32,0.6)' }}>{order.package?.name}</td>
                    <td className="px-3 py-3 text-sm font-semibold whitespace-nowrap" style={{ color: '#0F0020' }}>{formatNGN(order.total)}</td>
                    <td className="px-3 py-3 text-sm whitespace-nowrap" style={{ color: 'rgba(15,0,32,0.6)' }}>{formatNGN(order.serviceFee)}</td>
                    <td className="px-3 py-3">
                      <span className={`text-xs font-medium px-2 py-1 rounded-full ${order.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {order.status === 'completed' ? 'Released' : 'Active'}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap" style={{ color: 'rgba(15,0,32,0.4)' }}>{timeAgo(order.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Brand Wallet Tab ─────────────────────────────────────────────────────────

const FUND_METHODS = [
  { id: 'card',  label: 'Debit / Credit Card', icon: CreditCard,  desc: 'Instant, secure card payment' },
  // Bank Transfer (transfer to virtual account) is not available yet; the card
  // option already covers card/transfer/USSD via the Rubies checkout, so it is
  // the only funding method shown. Re-add an entry here to bring back the chooser.
]


const QUICK_AMOUNTS = [5000, 20000, 50000, 100000]
// Wallet top-up: any whole-naira amount above ₦0, the same rule the server (rubies-fund-wallet) enforces.
const MIN_TOPUP = 1
const validTopUp = (value) => { const n = Number(value); return Number.isSafeInteger(n) && n >= MIN_TOPUP }

function WalletTab() {
  const [balance,      setBalance]      = useState(0)
  const [userId,       setUserId]       = useState(null)
  const [userProfile,  setUserProfile]  = useState(null)
  const [loading,      setLoading]      = useState(true)
  const [amount,   setAmount]   = useState('')
  const [method,   setMethod]   = useState('card')
  const [funding,  setFunding]  = useState(false)
  const [success,  setSuccess]  = useState(false)
  const [txns,      setTxns]      = useState([])
  const [fundError, setFundError] = useState('')

  async function reload(uid) {
    const [profileRes, collabsRes, topupsRes] = await Promise.all([
      getMyPrivateProfile(),  // own wallet_balance (owner-only) via RPC
      supabase.from('collabs')
        .select('id, total_amount, payment_status, content_type, created_at, creator_id')   // collabs.creator_id → auth.users: no profiles join
        .eq('brand_id', uid)
        .neq('payment_status', 'unpaid')
        .order('created_at', { ascending: false })
        .limit(20),
      supabase.from('wallet_topups')
        .select('id, amount, status, created_at, purpose')
        .eq('user_id', uid)   // wallet_topups is keyed by user_id (there is no profile_id column)
        .order('created_at', { ascending: false })
        .limit(20)
    ])
    if (profileRes.data) setBalance(profileRes.data.wallet_balance || 0)
    const collabRows = collabsRes.data || []
    const creatorIds = [...new Set(collabRows.map(t => t.creator_id).filter(Boolean))]
    const { data: creatorRows } = creatorIds.length
      ? await supabase.from('profiles').select('id, full_name').in('id', creatorIds)
      : { data: [] }
    const nameById = Object.fromEntries((creatorRows || []).map(p => [p.id, p]))
    const collabTxns = collabRows.map(t => ({ ...t, creator: nameById[t.creator_id] || null, _type: 'collab' }))
    const topupTxns = (topupsRes.data || []).map(t => ({
      id: t.id, _type: 'topup', total_amount: t.amount,
      payment_status: t.status, content_type: t.purpose === 'hire_payment' ? 'Collab payment (card)' : 'Wallet Top-up', creator: null, created_at: t.created_at,
    }))
    const merged = [...collabTxns, ...topupTxns]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 30)
    setTxns(merged)
  }

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      setUserId(user.id)
      await reload(user.id)
      const [{ data: prof }, { data: priv }] = await Promise.all([
        supabase.from('profiles').select('full_name, role').eq('id', user.id).maybeSingle(),
        getMyPrivateProfile(),   // company_name is owner-only
      ])
      setUserProfile(prof ? { ...prof, company_name: priv?.company_name ?? null } : prof)
      setLoading(false)
    })()
  }, [])

  async function handleFund() {
    const amt = Number(amount)
    if (!validTopUp(amt)) return
    setFunding(true)

    if (method === 'card') {
      const { data, error } = await supabase.functions.invoke('rubies-fund-wallet', {
        body: { amount: amt, wantsLink: false },
      })
      if (error || !data?.ok) {
        // An error status carries the server's message (invalid amount, hourly attempt limit) on error.context.
        let message = data?.error
        if (!message && error?.context?.json) { try { message = (await error.context.json())?.error } catch { /* not JSON */ } }
        setFundError(message || 'Failed to initiate payment. Please try again.')
        setFunding(false); return
      }
      // Rubies checkout (inline-checkout.js / webpayCheckout). onComplete fires when it closes; the wallet is
      // credited only when Rubies confirms the payment (webhook), so refresh the balance a few times.
      try {
        await openRubiesCheckout(data.inline, async (response) => {
          setFunding(false)
          if (checkoutOutcome(response) === 'not_completed') {
            setFundError("The payment wasn't completed, so you haven't been charged.")
            return
          }
          setAmount('')
          setSuccess(true)
          setTimeout(() => setSuccess(false), 5000)
          for (const wait of [3000, 7000, 15000]) {
            await new Promise(r => setTimeout(r, wait))
            if (userId) await reload(userId)
          }
        })
      } catch (e) {
        setFundError(e?.message || 'Could not open the payment window. Please try again.')
        setFunding(false)
      }
    } else {
      setFunding(false)
      setFundError('Bank transfer coming soon. Use card for now.')
    }
  }

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="w-8 h-8 rounded-full border-t-2 border-purple-600 animate-spin" style={{ borderWidth: '3px' }} />
    </div>
  )

  const txnStatusLabel = (ps) => ps === 'released' ? 'Released' : ps === 'paid' ? 'Active' : ps === 'refunded' ? 'Refunded' : ps === 'completed' ? 'Completed' : ps === 'pending' ? 'Pending' : ps
  const txnStatusColor = (ps) => ps === 'released' || ps === 'completed' ? { bg: '#dcfce7', color: '#166534' } : ps === 'paid' ? { bg: '#dbeafe', color: '#1e40af' } : ps === 'pending' ? { bg: '#fef9c3', color: '#854d0e' } : { bg: '#fee2e2', color: '#991b1b' }

  return (
    <div className="space-y-6 max-w-2xl">
      <h2 className="text-xl font-black text-brand-dpurple">Wallet</h2>

      {/* Balance card */}
      <div className="rounded-2xl p-6 text-white" style={{ background: 'linear-gradient(135deg, #4c1d95 0%, #7c3aed 100%)' }}>
        <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: 'rgba(255,255,255,0.6)' }}>Brandior Wallet</p>
        <p className="text-4xl font-black mb-1">{formatNGN(balance)}</p>
        <p className="text-sm" style={{ color: 'rgba(255,255,255,0.6)' }}>Available balance · Used for collab payments</p>
        {success && (
          <div className="mt-3 flex items-center gap-2 bg-white/20 rounded-xl px-3 py-2 w-fit">
            <CheckCircle className="w-4 h-4 text-green-300" />
            <span className="text-sm font-semibold text-green-200">Payment received — your wallet updates as soon as Rubies confirms it.</span>
          </div>
        )}
      </div>

      {/* Promo code */}
      {userId && (
        <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-5">
          <h3 className="font-bold flex items-center gap-2 mb-3" style={{ color: "#0F0020" }}>
            <span className="text-purple-600">🎟</span> Redeem Promo Code
          </h3>
          <PromoCodeRedeemer
            userId={userId}
            userRole={userProfile?.role || 'brand'}
            userName={userProfile?.company_name || userProfile?.full_name || ''}
            onSuccess={(credit) => setBalance(b => b + credit)}
          />
        </div>
      )}

      {/* Fund wallet */}
      <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-6 space-y-5">
        <h3 className="font-bold flex items-center gap-2" style={{ color: "#0F0020" }}>
          <Plus className="w-4 h-4" style={{ color: purple }} /> Fund Wallet
        </h3>

        {/* Quick amounts */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Quick amounts</p>
          <div className="flex flex-wrap gap-2">
            {QUICK_AMOUNTS.map(a => (
              <button
                key={a}
                onClick={() => setAmount(String(a))}
                className="px-3 py-1.5 rounded-full text-sm font-semibold border transition-all"
                style={amount === String(a)
                  ? { backgroundColor: purple, color: '#fff', borderColor: purple }
                  : { backgroundColor: 'rgba(124,58,237,0.04)', color: purple, borderColor: '#e9d5ff' }}
              >
                {formatNGN(a)}
              </button>
            ))}
          </div>
        </div>

        {/* Custom amount */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Custom amount</p>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>₦</span>
            <input
              type="number"
              min={MIN_TOPUP}
              step="1"
              placeholder="0"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              className="w-full pl-8 pr-4 py-3 rounded-xl border border-gray-200 text-sm font-medium outline-none focus:border-purple-400"
            />
          </div>
        </div>

        {/* Method — hidden when only one funding method is available */}
        {FUND_METHODS.length > 1 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: 'rgba(15,0,32,0.4)' }}>Payment method</p>
          <div className="flex flex-col gap-2">
            {FUND_METHODS.map(m => {
              const Icon = m.icon
              const active = method === m.id
              return (
                <button
                  key={m.id}
                  onClick={() => setMethod(m.id)}
                  className="flex items-center gap-3 p-3 rounded-xl border text-left transition-all"
                  style={active
                    ? { borderColor: purple, backgroundColor: 'rgba(124,58,237,0.06)' }
                    : { borderColor: '#e5e7eb', backgroundColor: '#fff' }}
                >
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: active ? purple + '18' : '#f3f4f6' }}>
                    <Icon className="w-4 h-4" style={{ color: active ? purple : 'rgba(15,0,32,0.4)' }} />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold" style={{ color: '#0F0020' }}>{m.label}</p>
                    <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{m.desc}</p>
                  </div>
                  <div className="w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0"
                    style={{ borderColor: active ? purple : '#d1d5db', backgroundColor: active ? purple : 'transparent' }}>
                    {active && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
        )}

        {fundError && (
          <p className="text-sm font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">{fundError}</p>
        )}
        <button
          onClick={() => { setFundError(''); handleFund() }}
          disabled={!validTopUp(amount) || funding}
          className="w-full py-3 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 transition-opacity disabled:opacity-40"
          style={{ backgroundColor: purple }}
        >
          {funding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
          {funding ? 'Processing…' : `Fund ${amount ? formatNGN(Number(amount)) : 'Wallet'}`}
        </button>

        <p className="text-xs text-center" style={{ color: 'rgba(15,0,32,0.4)' }}>
          Any amount · Secure card payment · Wallet credited after confirmation
        </p>
      </div>

      {/* Transaction history */}
      <div className="bg-white rounded-2xl border border-brand-lav shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-brand-lav flex items-center justify-between">
          <h3 className="font-bold" style={{ color: "#0F0020" }}>Transaction History</h3>
          <span className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{txns.length} records</span>
        </div>
        {txns.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <ArrowUpRight className="w-8 h-8 mx-auto mb-3" style={{ color: '#e9d5ff' }} />
            <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>No transactions yet</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {txns.map(t => {
              const sc = txnStatusColor(t.payment_status)
              return (
                <div key={t.id} className="px-5 py-3 flex items-center gap-4">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: t._type === 'topup' ? 'rgba(34,197,94,0.1)' : 'rgba(124,58,237,0.1)' }}>
                    {t._type === 'topup'
                      ? <ArrowDownLeft className="w-4 h-4 text-green-600" />
                      : <ArrowUpRight className="w-4 h-4" style={{ color: purple }} />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: '#0F0020' }}>
                      {t._type === 'topup' ? t.content_type : `${t.content_type || 'Collab'} · ${t.creator?.full_name || 'Creator'}`}
                    </p>
                    <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{new Date(t.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-bold" style={{ color: '#0F0020' }}>{formatNGN(t.total_amount)}</p>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: sc.bg, color: sc.color }}>
                      {txnStatusLabel(t.payment_status)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

// One-time, opt-in import of creators saved in this browser by the old localStorage favourites.
// Only real creator profiles are offered (saved campaigns / deleted / malformed entries never match),
// only for the signed-in brand, and the browser data is left untouched.
function ShortlistImportBanner() {
  const [offer, setOffer] = useState(null)   // { uid, ids }
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  useEffect(() => { findImportableCreators().then(r => { if (r.ids.length) setOffer(r) }).catch(() => {}) }, [])
  if (done != null) {
    return <div className="rounded-2xl px-4 py-3 text-sm font-semibold" style={{ backgroundColor: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0' }}>
      Added {done} creator{done === 1 ? '' : 's'} to your shortlist.
    </div>
  }
  if (!offer) return null
  const n = offer.ids.length
  return (
    <div className="rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3" style={{ backgroundColor: '#f5f3ff', border: '1px solid #e9d5ff' }}>
      <p className="text-sm flex-1" style={{ color: '#4c1d95' }}>
        We found <strong>{n} creator{n === 1 ? '' : 's'}</strong> saved in this browser. Add {n === 1 ? 'it' : 'them'} to your shortlist?
      </p>
      <div className="flex gap-2">
        <button disabled={busy} onClick={async () => { setBusy(true); const r = await importCreators(offer.ids); setBusy(false); setOffer(null); setDone(r.imported) }}
          className="px-4 py-2 rounded-full text-xs font-bold text-white disabled:opacity-50" style={{ backgroundColor: darkPurple }}>
          {busy ? 'Adding…' : 'Add to shortlist'}
        </button>
        <button disabled={busy} onClick={() => { markImportDone(offer.uid); setOffer(null) }}
          className="px-4 py-2 rounded-full text-xs font-semibold" style={{ color: 'rgba(15,0,32,0.5)' }}>
          Not now
        </button>
      </div>
    </div>
  )
}

function FavoritesTab() {
  // Brand-wide shortlist from brand_saved_creators, with current profile data (not browser snapshots)
  const { favorites, toggle, isFav } = useFavorites({ withProfiles: true })

  if (favorites.length === 0) {
    return (
      <div className="space-y-5">
      <ShortlistImportBanner />
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: '#fff0f5' }}>
          <Heart className="w-7 h-7" style={{ color: pink }} />
        </div>
        <p className="font-bold text-lg mb-2" style={{ color: 'rgba(15,0,32,0.7)' }}>No saved talents yet</p>
        <p className="text-sm mb-6 max-w-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>
          Tap the heart on any talent profile or marketplace listing to save them here.
        </p>
        <Link to="/brand/find-creators"
          className="px-6 py-2.5 rounded-full text-sm font-semibold text-white"
          style={{ backgroundColor: darkPurple }}>
          Browse Talents
        </Link>
      </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <ShortlistImportBanner />
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-black text-brand-dpurple">Saved Talents</h2>
        <span className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>{favorites.length} saved</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {favorites.map(talent => {
          const faved = isFav(talent._id || talent.id)
          const tier = tierStyle(talent.tier)
          const talentId = talent._id || talent.id
          const avatarSrc = talent.avatar || talent.avatar_url
          const fallbackSrc = `https://ui-avatars.com/api/?name=${encodeURIComponent(talent.name || 'T')}&background=4c1d95&color=fff&size=48`
          return (
            <div key={talentId}
              className="bg-white rounded-2xl border border-brand-lav shadow-sm p-4 flex flex-col gap-3 hover:shadow-md transition-shadow">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src={avatarSrc || fallbackSrc}
                    alt={talent.name}
                    className="w-12 h-12 rounded-full object-cover flex-shrink-0"
                    onError={e => { e.target.src = fallbackSrc }}
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate" style={{ color: '#0F0020' }}>{talent.name}</p>
                  </div>
                </div>
                <button
                  onClick={() => toggle(talent)}
                  className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: '#fff0f5' }}
                  title="Remove from saved"
                >
                  <Heart className="w-3.5 h-3.5" fill={pink} style={{ color: pink }} />
                </button>
              </div>
              {/* Tier + niche */}
              <div className="flex items-center gap-2 flex-wrap">
                {tier && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: tier.bg, color: tier.color, border: `1px solid ${tier.border}` }}>
                  {tier.label}
                </span>
                )}
                {talent.niches?.[0] && (
                  <span className="text-xs truncate" style={{ color: 'rgba(15,0,32,0.5)' }}>{talent.niches[0]}</span>
                )}
              </div>
              {/* Stats */}
              <div className="flex items-center justify-between text-xs" style={{ color: 'rgba(15,0,32,0.5)' }}>
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {talent.totalFollowers >= 1000 ? (talent.totalFollowers / 1000).toFixed(1) + 'K' : talent.totalFollowers || talent.followers || '—'}
                </span>
                <span className="flex items-center gap-1">
                  {(talent.avgRating || talent.rating || 0) > 0 ? (
                    <>
                      <Star className="w-3 h-3" style={{ color: '#D4AF37' }} fill="#D4AF37" />
                      {(talent.avgRating || talent.rating).toFixed(1)}
                    </>
                  ) : (
                    <>
                      <Star className="w-3 h-3" style={{ color: '#e5e7eb' }} fill="none" />
                      New
                    </>
                  )}
                </span>
                {displayLocation(talent.location) && (
                  <span className="flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 flex-shrink-0" />
                    {displayLocation(talent.location)}
                  </span>
                )}
              </div>
              {/* Price */}
              <p className="text-sm font-bold" style={{ color: pink }}>
                <AllInFrom amount={talent.minPrice || talent.from || 0} />
              </p>
              {/* Actions */}
              <div className="flex gap-2 mt-auto">
                <Link to={creatorPath(talent)}
                  className="flex-1 text-center text-xs font-semibold py-2 rounded-xl text-white"
                  style={{ backgroundColor: darkPurple }}>
                  View Profile & Collab
                </Link>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const INDUSTRIES = ['Fashion & Beauty', 'Food & Beverage', 'Tech & Gadgets', 'Health & Wellness', 'Finance & Fintech', 'Travel & Hospitality', 'Entertainment', 'Sports & Fitness', 'Real Estate', 'Education', 'Automotive', 'Retail & E-commerce', 'Other']

const BRAND_TIER_STEPS = [
  { key: 'dynamo',   label: 'Dynamo',   color: '#F72585', completions: 3,  creators: 2,  desc: 'First milestone. Keep building creator relationships.' },
  { key: 'elite',    label: 'Elite',    color: '#f59e0b', completions: 10, creators: 4,  desc: 'Established brand. Creators trust and return to work with you.' },
  { key: 'champion', label: 'Champion', color: '#7c3aed', completions: 22, creators: 9,  desc: 'Top brand on Brandior. Known for consistent, paid collaborations.' },
  { key: 'supremo',  label: 'Supremo',  color: '#D4AF37', completions: 40, creators: 16, desc: 'The pinnacle of brand achievement on Brandior. Among the most trusted and active.' },
]

function computeBrandTierFromStats(completions, creators) {
  for (let i = BRAND_TIER_STEPS.length - 1; i >= 0; i--) {
    const t = BRAND_TIER_STEPS[i]
    if (completions >= t.completions && creators >= t.creators) return t
  }
  return null
}

function SettingsTab() {
  const [saved,          setSaved]          = useState(false)
  const [saving,         setSaving]         = useState(false)
  const [loading,        setLoading]        = useState(true)
  const [form,           setForm]           = useState({ companyName: '', ownerName: '', industry: '', website: '', email: '' })
  const [pwForm,         setPwForm]         = useState({ current: '', next: '', confirm: '' })
  const [pwSaving,       setPwSaving]       = useState(false)
  const [pwMsg,          setPwMsg]          = useState(null)
  const [downloading,    setDownloading]    = useState(false)
  const [brandStats,     setBrandStats]     = useState({ completions: 0, creators: 0 })
  const [mfaFactor,     setMfaFactor]     = useState(null)
  const [mfaLoading,    setMfaLoading]    = useState(false)
  const [mfaEnrolling,  setMfaEnrolling]  = useState(false)
  const [mfaStep,       setMfaStep]       = useState(0)
  const [mfaQr,         setMfaQr]         = useState('')
  const [mfaEnrollId,   setMfaEnrollId]   = useState('')
  const [mfaCode,       setMfaCode]       = useState('')
  const [mfaCodeErr,    setMfaCodeErr]    = useState('')
  const [mfaMsg,        setMfaMsg]        = useState(null)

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
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      // Load brand achievement stats
      supabase.from('collabs').select('creator_id').eq('brand_id', user.id)
        .eq('status', 'completed').eq('payment_status', 'released')
        .then(({ data }) => {
          if (data) setBrandStats({
            completions: data.length,
            creators: new Set(data.map(c => c.creator_id)).size,
          })
        })
      // Public fields from the table; owner-only ones (website, company / owner name) via get_my_private_profile()
      const [{ data: profilePub }, { data: profilePriv }] = await Promise.all([
        supabase.from('profiles').select('industry, full_name').eq('id', user.id).maybeSingle(),
        getMyPrivateProfile(),
      ])
      const profile = profilePub ? { ...profilePub, website: profilePriv?.website ?? null,
        company_name: profilePriv?.company_name ?? null, owner_name: profilePriv?.owner_name ?? null } : null
      const meta = user.user_metadata || {}
      setForm({
        companyName: profile?.company_name || meta.brand_name || meta.full_name || '',
        ownerName:   profile?.owner_name   || profile?.full_name || meta.full_name || '',
        industry:    profile?.industry     || meta.industry || '',
        website:     profile?.website      || meta.website  || '',
        email:       user.email            || '',
      })
      setLoading(false)
      loadMfa()
    })()
  }, [])

  async function handleSave() {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      // update (not upsert): website is owner-only, and an upsert needs SELECT on every column it writes
      await updateOwnProfile(user.id, {
        // public name of a brand = the owner's name; company / owner name themselves are private
        ...(form.ownerName.trim() ? { full_name: form.ownerName.trim() } : {}),
        company_name: form.companyName.trim(),
        owner_name:   form.ownerName.trim(),
        industry:     form.industry,
        website:      form.website.trim(),
      })
    }
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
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
    setPwForm({ current: '', next: '', confirm: '' })
    setTimeout(() => setPwMsg(null), 4000)
  }

  async function handleDownloadData() {
    setDownloading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not signed in')
      const [{ data: profile }, { data: notifications }, { data: collabs }] = await Promise.all([
        getMyFullProfile(user.id).then(data => ({ data })),  // public + own private fields (no select('*'))
        supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('collabs').select('*').eq('brand_id', user.id).order('created_at', { ascending: false }),
      ])
      const json = JSON.stringify({
        exported_at: new Date().toISOString(),
        account:     { email: user.email, created_at: user.created_at },
        profile:     profile ?? {},
        notifications: notifications ?? [],
        collabs:     collabs ?? [],
      }, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href     = url
      a.download = `brandior-data-${Date.now()}.json`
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

  if (loading) return <div className="flex justify-center py-20"><div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" /></div>

  const field = (label, key, opts = {}) => (
    <div>
      <label className="block text-xs font-bold uppercase tracking-wide mb-1.5" style={{ color: 'rgba(15,0,32,0.5)' }}>{label}</label>
      <input
        type={opts.type || 'text'}
        value={form[key]}
        onChange={e => setForm(f => ({ ...f, [key]: stripInjection(e.target.value) }))}
        placeholder={opts.placeholder || ''}
        disabled={opts.disabled}
        className="w-full px-4 py-3 text-sm border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-purple-200 focus:border-purple-400 disabled:opacity-50"
      />
    </div>
  )

  const currentBrandTier = computeBrandTierFromStats(brandStats.completions, brandStats.creators)
  const currentTierIdx  = currentBrandTier ? BRAND_TIER_STEPS.findIndex(t => t.key === currentBrandTier.key) : -1
  const nextBrandTier   = currentTierIdx < BRAND_TIER_STEPS.length - 1 ? BRAND_TIER_STEPS[currentTierIdx + 1] : null
  const isMaxBrandTier  = currentTierIdx === BRAND_TIER_STEPS.length - 1

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-black" style={{ color: darkPurple }}>Brand Settings</h2>

      {/* Brandior Achievement */}
      <div className="rounded-3xl overflow-hidden" style={{ border: `1px solid ${currentBrandTier ? currentBrandTier.color + '22' : '#F7258520'}`, backgroundColor: '#0d0020', ...(isMaxBrandTier && currentBrandTier ? { boxShadow: `0 0 0 1px ${currentBrandTier.color}40` } : {}) }}>
        <div className="px-6 pt-5 pb-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <p className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: 'rgba(255,255,255,0.3)' }}>Brandior Achievement</p>
          <div className="flex items-start justify-between gap-3">
            <div>
              {currentBrandTier ? (
                <>
                  <p className="text-3xl font-black tracking-tight" style={{ color: currentBrandTier.color, letterSpacing: '-0.02em' }}>{currentBrandTier.label}</p>
                  <p className="text-xs mt-1 leading-relaxed" style={{ color: 'rgba(255,255,255,0.4)' }}>{currentBrandTier.desc}</p>
                </>
              ) : (
                <>
                  <p className="text-3xl font-black tracking-tight" style={{ color: '#F7258550', letterSpacing: '-0.02em' }}>Dynamo</p>
                  <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>Hire creators and complete paid collabs to unlock</p>
                </>
              )}
            </div>
            <div className="w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center mt-0.5"
              style={{ backgroundColor: currentBrandTier ? `${currentBrandTier.color}15` : '#F7258508', border: `1px solid ${currentBrandTier ? currentBrandTier.color + '30' : '#F7258525'}` }}>
              {currentBrandTier ? <Award className="w-4 h-4" style={{ color: currentBrandTier.color }} /> : <Lock className="w-4 h-4" style={{ color: '#F7258550' }} />}
            </div>
          </div>
        </div>
        <div className="px-6 py-4">
          {isMaxBrandTier ? (
            <div>
              <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>{currentBrandTier.desc}</p>
              <p className="text-[10px] font-bold uppercase tracking-widest mt-3" style={{ color: currentBrandTier.color + '80' }}>Pinnacle</p>
            </div>
          ) : nextBrandTier ? (
            <>
              <p className="text-[11px] font-semibold mb-3" style={{ color: nextBrandTier.color + '99' }}>Progress to {nextBrandTier.label}</p>
              <div className="space-y-2.5">
                <div>
                  <div className="flex justify-between mb-1.5">
                    <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.3)' }}>Paid completions</p>
                    <p className="text-xs font-bold" style={{ color: nextBrandTier.color }}>{brandStats.completions} / {nextBrandTier.completions}</p>
                  </div>
                  <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
                    <div className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${Math.min(100, (brandStats.completions / nextBrandTier.completions) * 100)}%`, backgroundColor: nextBrandTier.color }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1.5">
                    <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.3)' }}>Unique creators</p>
                    <p className="text-xs font-bold" style={{ color: nextBrandTier.color }}>{brandStats.creators} / {nextBrandTier.creators}</p>
                  </div>
                  <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
                    <div className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${Math.min(100, (brandStats.creators / nextBrandTier.creators) * 100)}%`, backgroundColor: nextBrandTier.color }} />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div>
              <p className="text-[11px] font-semibold mb-2" style={{ color: '#F72585' + '99' }}>Progress to Dynamo</p>
              <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>Complete 3 paid collaborations with at least 2 unique creators.</p>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6 items-start">
      <div className="space-y-6">

      <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-6 space-y-5">
        <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'rgba(15,0,32,0.4)' }}>Brand Info</p>
        {field('Company / Brand name', 'companyName', { placeholder: 'e.g. GlowUp Cosmetics' })}
        {field('Owner / Contact name', 'ownerName',   { placeholder: 'e.g. Chisom Adeyemi' })}
        {field('Website', 'website', { type: 'url', placeholder: 'https://yourbrand.com' })}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wide mb-1.5" style={{ color: 'rgba(15,0,32,0.5)' }}>Industry</label>
          <select value={form.industry} onChange={e => setForm(f => ({ ...f, industry: stripInjection(e.target.value) }))}
            className="w-full px-4 py-3 text-sm border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-purple-100 focus:border-purple-300 bg-white">
            <option value="">Select industry…</option>
            {INDUSTRIES.map(i => <option key={i} value={i}>{i}</option>)}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-6 space-y-5">
        <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'rgba(15,0,32,0.4)' }}>Account</p>
        {field('Email', 'email', { type: 'email', disabled: true })}
        <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>To change your email, contact support@brandior.africa</p>
      </div>

      <button onClick={handleSave} disabled={saving}
        className="w-full py-3 rounded-full text-sm font-bold text-white transition-colors disabled:opacity-60"
        style={{ backgroundColor: saved ? '#16a34a' : darkPurple }}>
        {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save Changes'}
      </button>
      </div>

      <div className="space-y-6">

      {/* Change Password */}
      <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-6 space-y-4">
        <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'rgba(15,0,32,0.4)' }}>Change Password</p>
        {['next', 'confirm'].map(k => (
          <div key={k}>
            <label className="block text-xs font-bold uppercase tracking-wide mb-1.5" style={{ color: 'rgba(15,0,32,0.5)' }}>
              {k === 'next' ? 'New password' : 'Confirm new password'}
            </label>
            <input type="password" value={pwForm[k]} onChange={e => setPwForm(f => ({ ...f, [k]: e.target.value }))}
              placeholder={k === 'next' ? 'At least 8 characters' : 'Repeat new password'}
              className="w-full px-4 py-3 text-sm border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-purple-100 focus:border-purple-300" />
          </div>
        ))}
        {pwMsg && (
          <p className={`text-xs font-semibold ${pwMsg.type === 'success' ? 'text-green-600' : 'text-red-500'}`}>{pwMsg.text}</p>
        )}
        <button onClick={handleChangePassword} disabled={pwSaving || !pwForm.next || !pwForm.confirm}
          className="w-full py-3 rounded-full text-sm font-bold text-white transition-colors disabled:opacity-50"
          style={{ backgroundColor: darkPurple }}>
          {pwSaving ? 'Updating…' : 'Update Password'}
        </button>
      </div>

      {/* Two-Factor Authentication — hidden until TOTP MFA is enabled in Supabase Auth (enrolling fails with "MFA enroll is disabled for TOTP") */}
      {SHOW_TWO_FACTOR && (
      <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-6 space-y-4">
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
              className="w-full px-4 py-3 text-center text-xl font-bold tracking-widest border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-purple-100 focus:border-purple-300"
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
      )}

      {/* Privacy & Data */}
      <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-6">
        <p className="text-xs font-bold uppercase tracking-wide mb-4" style={{ color: 'rgba(15,0,32,0.4)' }}>Privacy & Data</p>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold" style={{ color: '#0F0020' }}>Download my data</p>
            <p className="text-xs mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Get a JSON export of your account, collabs, and notifications</p>
          </div>
          <button onClick={handleDownloadData} disabled={downloading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-opacity disabled:opacity-50"
            style={{ backgroundColor: darkPurple }}>
            <Download className="w-4 h-4" />
            {downloading ? 'Exporting…' : 'Download Now'}
          </button>
        </div>
      </div>
      </div>
      </div>
    </div>
  )
}

// ── Brand Notifications Tab ────────────────────────────────────────────────────

const BRAND_NOTIF_ICONS = {
  delivered:          { color: '#7c3aed', bg: 'rgba(124,58,237,0.1)' },
  new_collab:         { color: '#2563eb', bg: '#dbeafe' },
  revision_requested: { color: '#ea580c', bg: '#fff7ed' },
  completed:          { color: '#16a34a', bg: '#dcfce7' },
  message:            { color: '#0284c7', bg: '#e0f2fe' },
  default:            { color: 'rgba(15,0,32,0.4)', bg: '#f3f4f6' },
}

const BRAND_PREF_ITEMS = [
  { key: 'creatorMatch',   label: 'Creator Matches', desc: 'Creators matching your active campaigns', color: '#c084fc' },
  { key: 'platformUpdate', label: 'New Features',    desc: 'New features and announcements',          color: '#94a3b8' },
]
const DEF_BRAND_PREFS = { creatorMatch: true, platformUpdate: false }

function BrandNotificationsTab() {
  const [notifs,  setNotifs]  = useState([])
  const [loading, setLoading] = useState(true)
  const [uid,     setUid]     = useState(null)
  const [prefs,   setPrefs]   = useState(DEF_BRAND_PREFS)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      setUid(user.id)
      try {
        const stored = localStorage.getItem(`brandior_brand_notif_${user.id}`)
        if (stored) setPrefs(p => ({ ...p, ...JSON.parse(stored) }))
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

  function saveBrandPrefs(next) {
    if (!uid) return
    try { localStorage.setItem(`brandior_brand_notif_${uid}`, JSON.stringify(next)) } catch {}
  }
  function togglePref(key) {
    setPrefs(p => { const n = { ...p, [key]: !p[key] }; saveBrandPrefs(n); return n })
  }
  function toggleAll(val) {
    const n = Object.fromEntries(BRAND_PREF_ITEMS.map(i => [i.key, val]))
    setPrefs(n); saveBrandPrefs(n)
  }

  if (loading) return (
    <div className="flex justify-center py-20">
      <div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" />
    </div>
  )

  const allOn = BRAND_PREF_ITEMS.every(i => prefs[i.key])

  return (
    <div className="space-y-6">
      {/* Preferences section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-black" style={{ color: darkPurple }}>Notification Preferences</h2>
          <button onClick={() => toggleAll(!allOn)} className="text-xs font-bold" style={{ color: purple }}>
            Turn all {allOn ? 'off' : 'on'}
          </button>
        </div>
        <div className="bg-white rounded-2xl border border-brand-lav shadow-sm divide-y divide-gray-50">
          {BRAND_PREF_ITEMS.map(({ key, label, desc, color }) => (
            <div key={key} className="flex items-center justify-between px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                <div>
                  <p className="text-sm font-bold" style={{ color: '#0F0020' }}>{label}</p>
                  <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{desc}</p>
                </div>
              </div>
              <button onClick={() => togglePref(key)}
                className="w-11 h-6 rounded-full flex items-center transition-colors duration-200 flex-shrink-0"
                style={{ backgroundColor: prefs[key] ? darkPurple : '#d1d5db' }}>
                <span className="rounded-full bg-white shadow-sm transition-transform duration-200 ml-0.5"
                  style={{ transform: prefs[key] ? 'translateX(20px)' : 'translateX(0)', width: '18px', height: '18px', minWidth: '18px' }} />
              </button>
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
          <p className="font-semibold" style={{ color: 'rgba(15,0,32,0.5)' }}>No notifications yet</p>
          <p className="text-sm mt-1" style={{ color: 'rgba(15,0,32,0.4)' }}>We'll let you know when creators submit work or respond to your collabs</p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifs.map(n => {
            const meta = BRAND_NOTIF_ICONS[n.type] || BRAND_NOTIF_ICONS.default
            return (
              <div key={n.id} className="flex items-start gap-3 p-4 rounded-2xl"
                style={{ backgroundColor: n.read ? 'white' : meta.bg, border: `1px solid ${n.read ? '#e5e7eb' : meta.color + '30'}` }}>
                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: meta.bg, border: `1px solid ${meta.color}20` }}>
                  <Bell className="w-4 h-4" style={{ color: meta.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold" style={{ color: '#0F0020' }}>{n.title}</p>
                  <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'rgba(15,0,32,0.5)' }}>{n.body}</p>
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

// ── Brand's rate-card hire requests (hire-pay) ───────────────────────────────
// Payment is already in escrow; the collab appears below once the creator accepts. Decline or
// expiry refunds the wallet server-side. Read-only here — RLS limits rows to this brand.
// A booking paid before its brief ("awaiting_brief") links to /collab/brief?hire=<id>, where the brand
// sends the brief (the creator is notified then) or cancels for a full wallet refund.
function BrandHireRequestsPanel() {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      const { data } = await supabase
        .from('hire_requests')
        .select('id, content_type, deliverables, total_amount, status, payment_status, expires_at, created_at, creator:profiles!creator_id(id, full_name, avatar_url)')
        .eq('brand_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20)
      setRequests(data || [])
      setLoading(false)
    })()
  }, [])

  if (loading || requests.length === 0) return null

  const label = (r) => {
    if (r.status === 'awaiting_brief') return { text: 'Brief needed', bg: '#ffedd5', color: '#c2410c' }
    if (r.status === 'cancelled') return { text: 'Cancelled · refunded', bg: 'rgba(15,0,32,0.05)', color: 'rgba(15,0,32,0.5)' }
    if (r.status === 'accepted') return { text: 'Accepted · in progress', bg: '#dcfce7', color: '#15803d' }
    if (r.status === 'declined') return { text: 'Declined · refunded', bg: '#fef2f2', color: '#991b1b' }
    if (r.status === 'expired')  return { text: 'Expired · refunded', bg: 'rgba(15,0,32,0.05)', color: 'rgba(15,0,32,0.5)' }
    if (new Date(r.expires_at) <= new Date()) return { text: 'Expired · refund pending', bg: 'rgba(15,0,32,0.05)', color: 'rgba(15,0,32,0.5)' }
    return { text: 'Awaiting creator', bg: '#fef9c3', color: '#854d0e' }
  }

  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <ShoppingBag className="w-4 h-4" style={{ color: purple }} />
        <p className="font-black text-sm" style={{ color: '#0F0020' }}>Hire Requests</p>
        <span className="text-xs font-medium" style={{ color: 'rgba(15,0,32,0.4)' }}>Paid bookings from creators' rate cards</span>
      </div>
      <div className="space-y-3">
        {requests.map(r => {
          const s = label(r)
          const title = (Array.isArray(r.deliverables) && r.deliverables[0]) || r.content_type
          return (
            <div key={r.id} className="rounded-2xl bg-white p-4 flex items-start justify-between gap-3" style={{ border: '1px solid #e9d5ff' }}>
              <div className="min-w-0">
                <p className="font-bold text-sm truncate" style={{ color: '#0F0020' }}>{title}</p>
                <p className="text-xs mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>
                  {r.creator?.full_name || 'Creator'} · {new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  {r.status === 'pending' && new Date(r.expires_at) > new Date() &&
                    ` · respond by ${new Date(r.expires_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
                </p>
                {r.status === 'awaiting_brief' && (
                  <Link to={`/collab/brief?hire=${r.id}`} className="inline-block mt-2 text-xs font-bold underline" style={{ color: purple }}>
                    Complete brief →
                  </Link>
                )}
              </div>
              <div className="text-right flex-shrink-0">
                <p className="font-black text-sm" style={{ color: '#0F0020' }}>{formatNGN(r.total_amount)}</p>
                <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: s.bg, color: s.color }}>{s.text}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Brand's sent custom offers panel ─────────────────────────────────────────
function BrandCustomOffersPanel() {
  const [offers, setOffers] = useState([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(null)
  const [withdrawing, setWithdrawing] = useState(null)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      const { data } = await supabase
        .from('custom_offers')
        .select('*, creator:profiles!creator_id(id, full_name, avatar_url)')
        .eq('brand_id', user.id)
        .order('created_at', { ascending: false })
      setOffers(data || [])
      setLoading(false)
    })()
  }, [])

  async function withdrawOffer(id) {
    setWithdrawing(id)
    await supabase.from('custom_offers').update({ status: 'withdrawn' }).eq('id', id)
    setOffers(prev => prev.map(o => o.id === id ? { ...o, status: 'withdrawn' } : o))
    setWithdrawing(null)
  }

  if (loading || offers.length === 0) return null

  const STATUS_MAP = {
    offer_pending: { label: 'Awaiting response', bg: '#fef9c3', color: '#854d0e' },
    accepted:      { label: 'Accepted', bg: '#dcfce7', color: '#15803d' },
    declined:      { label: 'Declined', bg: '#fef2f2', color: '#991b1b' },
    withdrawn:     { label: 'Withdrawn', bg: 'rgba(15,0,32,0.05)', color: 'rgba(15,0,32,0.4)' },
  }

  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <Send className="w-4 h-4" style={{ color: purple }} />
        <p className="font-black text-sm" style={{ color: '#0F0020' }}>Custom Offers Sent</p>
        <span className="text-xs font-medium" style={{ color: 'rgba(15,0,32,0.4)' }}>{offers.length} total</span>
      </div>
      <div className="space-y-3">
        {offers.map(o => {
          const creatorName = o.creator?.full_name || 'Creator'
          const s = STATUS_MAP[o.status] || STATUS_MAP.offer_pending
          const isOpen = expanded === o.id
          return (
            <div key={o.id} className="rounded-2xl bg-white overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
              <div className="p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate" style={{ color: '#0F0020' }}>{o.title}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>To {creatorName} · {new Date(o.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <p className="font-black text-sm" style={{ color: '#7c3aed' }}>₦{Number(o.budget).toLocaleString()}</p>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: s.bg, color: s.color }}>{s.label}</span>
                  </div>
                </div>
                <button onClick={() => setExpanded(isOpen ? null : o.id)}
                  className="text-xs font-semibold flex items-center gap-1 mb-2" style={{ color: purple }}>
                  {isOpen ? 'Hide' : 'View brief'} <ChevronRight className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                </button>
                {isOpen && (
                  <div className="mb-3 rounded-xl p-3 space-y-2 text-xs leading-relaxed" style={{ backgroundColor: 'rgba(124,58,237,0.04)', border: '1px solid rgba(124,58,237,0.08)', color: 'rgba(15,0,32,0.6)' }}>
                    <p>{o.brief}</p>
                    {o.deliverables?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {o.deliverables.map(d => (
                          <span key={d} className="px-2 py-0.5 rounded-full font-semibold" style={{ backgroundColor: `${darkPurple}10`, color: darkPurple }}>{d}</span>
                        ))}
                      </div>
                    )}
                    {o.timeline && <p className="flex items-center gap-1 mt-1"><Clock className="w-3 h-3" /> {o.timeline}</p>}
                  </div>
                )}
                {o.status === 'offer_pending' && (
                  <button onClick={() => withdrawOffer(o.id)} disabled={withdrawing === o.id}
                    className="text-xs font-bold text-red-500 hover:text-red-700 transition-colors disabled:opacity-40">
                    {withdrawing === o.id ? 'Withdrawing…' : 'Withdraw offer'}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
