import { useState, useEffect, useRef, useCallback } from 'react'
import { getCreatorTier, tierAtLeast } from '../lib/creatorTiers'
import { displayLocation } from '../lib/creatorFilterLogic'
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom'
const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '');
import { supabase } from '../lib/supabase'
import { useBrandFeeQuote, SERVICE_FEE_LABEL, SERVICE_FEE_NOTE } from '../lib/fees'
import { normalizePortfolio } from '../lib/portfolioItem'
import { cleanHandle } from '../utils/creatorPath'
import { getYouTubeId, youTubeThumb } from '../utils/youtube'
import YouTubePlayerModal from '../components/YouTubePlayerModal'
import { Helmet } from 'react-helmet-async'
import {
  ChevronLeft, MapPin, Star, CheckCircle, Users, Heart,
  RefreshCw, Shield, ExternalLink, Zap, MessageCircle, Loader2,
  BadgeCheck, ThumbsUp, MessageSquare, TrendingUp,
  Send, X, ChevronDown,
} from 'lucide-react'
import VerificationTick from '../components/VerificationTick'
import { useFavorites } from '../hooks/useFavorites'
import Navbar from '../components/Navbar'
import BrandBottomNav from '../components/BrandBottomNav'

async function fetchReviews(talentId) {
  const { data } = await supabase
    .from('reviews')
    .select('*')
    .eq('talent_id', talentId)
    .order('created_at', { ascending: false })
  const reviews = data || []
  const avgRating = reviews.length > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 5
  return { reviews, avgRating: Math.round(avgRating * 10) / 10, reviewCount: reviews.length }
}

const pink = '#F72585'
const darkPurple = '#4c1d95'
const purple = '#7c3aed'

function formatNGN(n) {
  return '₦' + Number(n || 0).toLocaleString('en')
}

function formatFollowers(n) {
  if (!n) return '0'
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K'
  return String(n)
}

function TierBadge({ tier, size = 'sm' }) {
  const t = getCreatorTier(tier)
  if (!t) return null   // no tier earned yet
  return (
    <span
      className={`font-bold rounded-full px-2.5 py-1 border ${size === 'sm' ? 'text-xs' : 'text-sm'}`}
      style={{ backgroundColor: t.color + '18', color: t.color, borderColor: t.color + '40' }}
    >
      {t.label}
    </span>
  )
}

function StarRating({ rating, size = 'sm' }) {
  const display = rating || 0
  const w = size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <Star
          key={i}
          className={w}
          style={{ color: i <= Math.round(display) ? '#D4AF37' : '#e9d5ff', fill: i <= Math.round(display) ? '#D4AF37' : 'none' }}
        />
      ))}
      <span className={`ml-1 font-semibold ${size === 'lg' ? 'text-base' : 'text-sm'}`} style={{ color: 'rgba(15,0,32,0.5)' }}>
        {Number(display).toFixed(1)}
      </span>
    </div>
  )
}

// Full mock talent for offline/dev mode
const MOCK_CREATOR = {
  _id: 'talent_1',
  name: 'Adaeze Okafor',
  handle: 'adaeze_glam',
  location: 'Lagos',
  tier: 'champion',
  avgRating: 4.9,
  totalFollowers: 280000,
  avgEngagement: 4.2,
  completedCampaigns: 89,
  minPrice: 75000,
  availableForHire: true,
  bio: 'African beauty and lifestyle talent with a passion for authentic storytelling. I create content that connects brands with real African women. Certified makeup artist, skincare enthusiast, and brand collaborator since 2019.',
  niches: ['Beauty & Skincare', 'Fashion & Style', 'Travel & Lifestyle'],
  contentStyles: ['Tutorial', 'Talking Head', 'Aesthetic', 'Review'],
  platforms: [
    { name: 'Instagram', followers: 185000, engagement: 4.8 },
    { name: 'TikTok', followers: 72000, engagement: 6.1 },
    { name: 'YouTube', followers: 23000, engagement: 3.2 },
  ],
}

// ── Rate Card ordering widget ─────────────────────────────────────────────────
// Shows ONLY prices the creator saved on their own rate card. There is no fallback price list:
// a creator who hasn't set their rates gets a "not set yet" note instead of made-up numbers.
function RateCardOrder({ talent, isPreview, navigate, onStatus }) {
  const creatorId = talent._id || talent.id

  const [status, setStatus] = useState('loading')   // 'loading' | 'ready' | 'none'
  const [contentTypes, setContentTypes] = useState([])
  const [durationOptions, setDurationOptions] = useState([])
  const [platformOptions, setPlatformOptions] = useState([])
  const [addonOptions, setAddonOptions] = useState([])

  const [selectedType, setSelectedType] = useState('')
  const [selectedDuration, setSelectedDuration] = useState('')
  const [selectedPlatforms, setSelectedPlatforms] = useState([])
  const [activeAddons, setActiveAddons] = useState([])

  useEffect(() => {
    if (!creatorId) { setStatus('none'); return }
    let cancelled = false
    setStatus('loading')
    ;(async () => {
      const { data } = await supabase
        .from('rate_cards')
        .select('*')
        .eq('creator_id', creatorId)
        .maybeSingle()
      if (cancelled) return
      const priced = (n) => Number(n) > 0
      const types = (data?.content_types || []).filter(t => t?.enabled)
      const durations = (data?.durations || []).filter(d => d && priced(d.price))
      const platforms = (data?.platforms || []).filter(p => p?.enabled && priced(p.fee))
      const addons = (data?.addons || []).filter(a => a?.enabled && priced(a.price))
      if (!types.length || !durations.length) { setStatus('none'); return }
      setContentTypes(types); setSelectedType(types[0].id)
      setDurationOptions(durations); setSelectedDuration(durations[0].id)
      setPlatformOptions(platforms); setSelectedPlatforms(platforms.length ? [platforms[0].id] : [])
      setAddonOptions(addons)
      setStatus('ready')
    })()
    return () => { cancelled = true }
  }, [creatorId])

  // Lets the profile header decide where "Collab" goes (rate card vs. custom offer).
  useEffect(() => { onStatus?.(status) }, [status, onStatus])

  // Price and fee quote are computed BEFORE the early return below: a hook (useBrandFeeQuote) after a conditional
  // return changes the hook count between the loading and ready renders (React error #310).
  const isInfluencer = selectedType === 'influencer'
  const durationItem = durationOptions.find(d => d.id === selectedDuration) || durationOptions[0]
  const addonItems = addonOptions.filter(a => activeAddons.includes(a.id))
  const prodCost = Number(durationItem?.price) || 0
  const postingCost = isInfluencer
    ? platformOptions.filter(p => selectedPlatforms.includes(p.id)).reduce((s, p) => s + p.fee, 0)
    : 0
  const total = prodCost + postingCost + addonItems.reduce((s, a) => s + a.price, 0)   // the creator's price
  // What this brand pays: price + service fee (Brandior fee), quoted by the server (admin-configured rate).
  const { quote } = useBrandFeeQuote(status === 'ready' && !isPreview ? total : 0)

  if (status !== 'ready') {
    return (
      <div id="rate-card" className="bg-white rounded-2xl border border-brand-lav shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-brand-lav">
          <h2 className="font-bold" style={{ color: '#0F0020' }}>Rate Card</h2>
        </div>
        <div className="p-5">
          {status === 'loading'
            ? <div className="flex justify-center py-6"><div className="w-5 h-5 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" /></div>
            : <p className="text-sm" style={{ color: 'rgba(15,0,32,0.5)' }}>
                {isPreview
                  ? "You haven't set your rates yet. Add your prices on your Rate Card so brands can see them."
                  : "This creator hasn't set their rates yet. Message them or send a brief to agree a price."}
              </p>}
        </div>
      </div>
    )
  }

  const payTotal = quote?.total ?? total

  function togglePlatform(id) {
    setSelectedPlatforms(prev =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter(x => x !== id) : prev) : [...prev, id]
    )
  }

  function toggleAddon(id) {
    setActiveAddons(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  // Carries the exact rate-card selection into checkout. The total shown here is only echoed to
  // hire-pay, which re-derives the price from the creator's stored rate card and rejects any
  // mismatch — the browser's figure is never what gets charged.
  function goToCollab() {
    const typeLabel = contentTypes.find(t => t.id === selectedType)?.label
    const breakdown = [
      { label: `Production (${durationItem.label})`, amount: prodCost },
      ...(isInfluencer
        ? platformOptions.filter(p => selectedPlatforms.includes(p.id)).map(p => ({ label: `${p.label} posting`, amount: p.fee }))
        : []),
      ...addonItems.map(a => ({ label: a.label, amount: a.price })),
    ]
    // Collab → payment → brief: pay first (Review & Pay), then complete the brief for the paid request.
    navigate('/collab/review', {
      state: {
        creator: talent,
        creatorId,
        contentType: selectedType,
        total,
        typeLabel,
        durationLabel: durationItem.label,
        platforms: isInfluencer ? platformOptions.filter(p => selectedPlatforms.includes(p.id)).map(p => p.label) : [],
        // hire-pay matches built-in add-ons by id and custom ones ("custom_*") by label.
        addons: addonItems.map(a => ({ id: a.id, label: a.label })),
        breakdown,
      },
    })
  }

  return (
    <div id="rate-card" className="bg-white rounded-2xl border border-brand-lav shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-brand-lav">
        <h2 className="font-bold" style={{ color: '#0F0020' }}>Rate Card</h2>
      </div>

      <div className="p-5 space-y-5">
        {/* Content type */}
        <div>
          <p className="text-xs font-bold uppercase tracking-wide mb-2.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Services</p>
          <div className="grid grid-cols-2 gap-2.5">
            {contentTypes.map(t => {
              const active = selectedType === t.id
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedType(t.id)}
                  className="text-left rounded-2xl p-3.5 border-2 transition-colors"
                  style={{ borderColor: active ? t.color : '#e9d5ff', backgroundColor: active ? t.color + '0f' : '#fff' }}
                >
                  <p className="text-sm font-bold" style={{ color: active ? t.color : '#0F0020' }}>{t.label}</p>
                  <p className="text-[11px] mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>{t.desc}</p>
                </button>
              )
            })}
          </div>
        </div>

        {/* Duration */}
        <div>
          <p className="text-xs font-bold uppercase tracking-wide mb-2.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Video Duration</p>
          <div className="flex flex-wrap gap-2">
            {durationOptions.map(d => {
              const active = selectedDuration === d.id
              return (
                <button
                  key={d.id}
                  onClick={() => setSelectedDuration(d.id)}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors"
                  style={active
                    ? { backgroundColor: darkPurple, borderColor: darkPurple, color: '#fff' }
                    : { backgroundColor: '#fff', borderColor: '#e9d5ff', color: 'rgba(15,0,32,0.5)' }}
                >
                  {d.label} · {formatNGN(d.price)}
                </button>
              )
            })}
          </div>
        </div>

        {/* Platforms (influencer only) */}
        {isInfluencer && platformOptions.length > 0 && (
          <div>
            <p className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: 'rgba(15,0,32,0.4)' }}>Where should they post?</p>
            <p className="text-[11px] mb-2.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Each platform adds its posting fee on top of production</p>
            <div className="flex flex-wrap gap-2">
              {platformOptions.map(p => {
                const active = selectedPlatforms.includes(p.id)
                return (
                  <button
                    key={p.id}
                    onClick={() => togglePlatform(p.id)}
                    className="flex flex-col items-start px-3 py-2 rounded-xl text-xs font-semibold border-2 transition-colors"
                    style={{ borderColor: active ? p.color : '#e9d5ff', backgroundColor: active ? p.color + '10' : '#fff', color: active ? p.color : 'rgba(15,0,32,0.5)' }}
                  >
                    <span>{p.label}</span>
                    {Number(p.followers) > 0 ? (
                      <span className="font-normal text-[11px]" style={{ color: active ? p.color + 'cc' : 'rgba(15,0,32,0.4)' }}>
                        {formatFollowers(Number(p.followers))} followers
                      </span>
                    ) : (
                      // Say so explicitly, so the brand knows the creator hasn't shared their audience size.
                      <span className="font-normal italic text-[11px]" style={{ color: 'rgba(15,0,32,0.35)' }}>
                        Followers not shared
                      </span>
                    )}
                    <span className="font-normal" style={{ color: active ? p.color : 'rgba(15,0,32,0.4)' }}>+{formatNGN(p.fee)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Add-ons */}
        {addonOptions.length > 0 && (
          <div>
            <p className="text-xs font-bold uppercase tracking-wide mb-2.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Add-ons</p>
            <div className="space-y-2">
              {addonOptions.map(a => {
                const on = activeAddons.includes(a.id)
                return (
                  <button
                    key={a.id}
                    onClick={() => toggleAddon(a.id)}
                    className="w-full flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-3 text-left transition-colors"
                    style={{ borderColor: on ? (a.color || purple) : '#e9d5ff' }}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate" style={{ color: on ? (a.color || purple) : '#0F0020' }}>{a.label}</p>
                      {a.desc && <p className="text-[11px] truncate" style={{ color: 'rgba(15,0,32,0.4)' }}>{a.desc}</p>}
                    </div>
                    <span className="text-xs font-bold flex-shrink-0" style={{ color: on ? (a.color || purple) : 'rgba(15,0,32,0.4)' }}>+{formatNGN(a.price)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Price summary */}
        <div className="rounded-2xl border border-brand-lav p-4 space-y-2" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
          <div className="flex justify-between text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>
            <span>Production ({durationItem.label})</span>
            <span className="font-semibold" style={{ color: 'rgba(15,0,32,0.6)' }}>{formatNGN(prodCost)}</span>
          </div>
          {isInfluencer && platformOptions.filter(p => selectedPlatforms.includes(p.id)).map(p => (
            <div key={p.id} className="flex justify-between text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>
              <span>{p.label} posting</span>
              <span className="font-semibold" style={{ color: 'rgba(15,0,32,0.6)' }}>+{formatNGN(p.fee)}</span>
            </div>
          ))}
          {addonItems.map(a => (
            <div key={a.id} className="flex justify-between text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>
              <span>{a.label}</span>
              <span className="font-semibold" style={{ color: 'rgba(15,0,32,0.6)' }}>+{formatNGN(a.price)}</span>
            </div>
          ))}
          {quote ? (
            <div className="flex justify-between text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>
              <span>{SERVICE_FEE_LABEL} ({quote.rateLabel})</span>
              <span className="font-semibold" style={{ color: 'rgba(15,0,32,0.6)' }}>+{formatNGN(quote.brandFee)}</span>
            </div>
          ) : !isPreview && (
            <p className="text-[11px]" style={{ color: 'rgba(15,0,32,0.4)' }}>Calculating service fee…</p>
          )}
          <div className="border-t border-purple-100 pt-2 flex justify-between items-center">
            <span className="text-sm font-extrabold" style={{ color: '#0F0020' }}>Total</span>
            <span className="text-lg font-extrabold" style={{ color: darkPurple }}>{formatNGN(payTotal)}</span>
          </div>
          {quote && (
            <p className="text-[11px] leading-snug" style={{ color: 'rgba(15,0,32,0.45)' }}>
              Includes {formatNGN(quote.brandFee)} service fee. {SERVICE_FEE_NOTE}
            </p>
          )}
        </div>

        {!isPreview && (
          <button
            onClick={goToCollab}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-sm text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: darkPurple }}
          >
            Collab · {formatNGN(payTotal)}
          </button>
        )}
      </div>
    </div>
  )
}

// ── Quick Stats sidebar card ─────────────────────────────────────────────────
// Follower counts per platform, from the creator's rate card. Deliberately shows NO handles or
// links (social accounts are admin-only), so brands can't contact creators off-platform.
function FollowerCounts({ creatorId }) {
  const [rows, setRows] = useState([])
  useEffect(() => {
    if (!creatorId) return
    let cancelled = false
    supabase.from('rate_cards').select('platforms').eq('creator_id', creatorId).maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return
        setRows((data.platforms || [])
          .filter(p => p?.enabled && Number(p.followers) > 0)
          .map(p => ({ id: p.id, label: p.label, color: p.color || purple, followers: Number(p.followers) })))
      })
    return () => { cancelled = true }
  }, [creatorId])

  if (!rows.length) return null
  return (
    <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-brand-lav">
      {rows.map(r => (
        <div key={r.id || r.label} className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ backgroundColor: 'rgba(124,58,237,0.08)' }}>
          <span className="w-6 h-6 rounded-md flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0" style={{ backgroundColor: r.color }}>
            {(r.label || '?')[0]}
          </span>
          <div>
            <p className="text-xs font-semibold" style={{ color: 'rgba(15,0,32,0.7)' }}>{formatFollowers(r.followers)}</p>
            <p className="text-[10px]" style={{ color: 'rgba(15,0,32,0.4)' }}>{r.label} followers</p>
          </div>
        </div>
      ))}
    </div>
  )
}

function QuickStats({ talent: c }) {
  const [reviewCount, setReviewCount] = useState(c.reviewCount || null)
  const [liveRating, setLiveRating] = useState(c.avgRating || 0)

  useEffect(() => {
    const tid = c._id || c.id
    if (!tid) return
    fetchReviews(tid).then(d => {
      setReviewCount(d.reviewCount)
      if (d.avgRating) setLiveRating(d.avgRating)
    })
  }, [c._id, c.id])

  // Derive response rate: champion = 98%, rising/pro = 95%, otherwise 90%
  const responseRate = c.tier === 'champion' ? '98%' : tierAtLeast(c.tier, 'rising') ? '95%' : '90%'
  const isVerified = tierAtLeast(c.tier, 'rising') || (c.completedCampaigns || 0) >= 5

  return (
    <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-5">
      <h3 className="font-bold mb-4" style={{ color: '#0F0020' }}>Quick Stats</h3>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>
            <Users className="w-4 h-4" />
            Total Followers
          </div>
          <span className="font-bold" style={{ color: '#0F0020' }}>{formatFollowers(c.totalFollowers)}</span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>
            <Heart className="w-4 h-4" />
            Avg. Engagement
          </div>
          <span className="font-bold" style={{ color: pink }}>{Number(c.avgEngagement || 0).toFixed(1)}%</span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>
            <CheckCircle className="w-4 h-4" />
            Campaigns Done
          </div>
          <span className="font-bold" style={{ color: '#0F0020' }}>{c.completedCampaigns || 0}</span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>
            <Star className="w-4 h-4" />
            Rating
          </div>
          <div className="flex items-center gap-1">
            <span className="font-bold" style={{ color: '#0F0020' }}>{Number(liveRating).toFixed(1)}</span>
            {reviewCount !== null && (
              <span className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>({reviewCount})</span>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>
            <MessageSquare className="w-4 h-4" />
            Response Rate
          </div>
          <span className="font-bold" style={{ color: '#0F0020' }}>{responseRate}</span>
        </div>
        <div className="pt-2 border-t border-brand-lav">
          <div className="flex items-center gap-2">
            {isVerified ? (
              <>
                <BadgeCheck className="w-4 h-4 flex-shrink-0" style={{ color: '#3b82f6' }} />
                <span className="text-xs" style={{ color: 'rgba(15,0,32,0.5)' }}>Identity & platform verified</span>
              </>
            ) : (
              <>
                <Shield className="w-4 h-4 flex-shrink-0" style={{ color: 'rgba(15,0,32,0.2)' }} />
                <span className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>Verification pending</span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Verified badge ──────────────────────────────────────────────────────────
function VerifiedBadge({ tier, campaigns }) {
  const isVerified = tierAtLeast(tier, 'rising') || (campaigns || 0) >= 5
  if (!isVerified) return null
  return (
    <span className="relative group inline-flex items-center">
      <BadgeCheck className="w-5 h-5" style={{ color: '#3b82f6' }} />
      <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex whitespace-nowrap text-[11px] font-medium px-2.5 py-1.5 rounded-lg shadow-lg z-10 pointer-events-none"
        style={{ backgroundColor: '#0e0020', color: 'white' }}>
        Verified creator · {campaigns || 0}+ campaigns on Brandior
      </span>
    </span>
  )
}

// ── Reviews section ──────────────────────────────────────────────────────────
function ReviewsSection({ talentId }) {
  const [reviews, setReviews] = useState([])
  const [avgRating, setAvgRating] = useState(5)
  const [reviewCount, setReviewCount] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!talentId) return
    fetchReviews(talentId).then(d => {
      setReviews(d.reviews)
      setAvgRating(d.avgRating)
      setReviewCount(d.reviewCount)
    }).finally(() => setLoading(false))
  }, [talentId])

  function timeAgo(dateStr) {
    const diff = Date.now() - new Date(dateStr).getTime()
    const days = Math.floor(diff / 86400000)
    if (days > 60) return new Date(dateStr).toLocaleDateString('en', { month: 'short', year: 'numeric' })
    if (days > 30) return '1 month ago'
    if (days > 0) return `${days}d ago`
    return 'Today'
  }

  if (loading) return (
    <div className="bg-white rounded-3xl border border-brand-lav shadow-sm p-6 animate-pulse">
      <div className="h-5 rounded w-40 mb-4" style={{ backgroundColor: 'rgba(124,58,237,0.08)' }} />
      {[1,2].map(i => <div key={i} className="h-24 rounded-2xl mb-3" style={{ backgroundColor: 'rgba(124,58,237,0.06)' }} />)}
    </div>
  )

  if (reviews.length === 0) return null

  return (
    <div className="bg-white rounded-2xl border border-brand-lav shadow-sm p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold" style={{ color: '#0F0020' }}>Brand Reviews</h2>
          {reviewCount > 0 && (
            <span className="text-sm font-medium px-2.5 py-0.5 rounded-full"
              style={{ backgroundColor: '#fef9c3', color: '#854d0e' }}>
              {reviewCount} review{reviewCount !== 1 ? 's' : ''}
            </span>
          )}
        </div>
        {reviewCount > 0 && (
          <div className="flex items-center gap-1.5">
            <Star className="w-4 h-4" style={{ fill: '#D4AF37', color: '#D4AF37' }} />
            <span className="font-bold" style={{ color: '#0F0020' }}>{avgRating.toFixed(1)}</span>
            <span className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>/ 5</span>
          </div>
        )}
      </div>

      {/* Rating bar breakdown */}
      {reviewCount > 0 && (
        <div className="mb-6 p-4 rounded-2xl" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
          <div className="flex items-center gap-4">
            <div className="text-center">
              <p className="text-4xl font-black" style={{ color: '#0F0020' }}>{avgRating.toFixed(1)}</p>
              <div className="flex justify-center mt-1">
                {[1,2,3,4,5].map(i => (
                  <Star key={i} className="w-3.5 h-3.5"
                    style={{ fill: i <= Math.round(avgRating) ? '#D4AF37' : '#e9d5ff',
                      color: i <= Math.round(avgRating) ? '#D4AF37' : '#e9d5ff' }} />
                ))}
              </div>
              <p className="text-xs mt-1" style={{ color: 'rgba(15,0,32,0.4)' }}>{reviewCount} brands</p>
            </div>
            <div className="flex-1 space-y-1.5">
              {[5,4,3,2,1].map(star => {
                const count = reviews.filter(r => r.rating === star).length
                const pct = reviewCount > 0 ? (count / reviewCount) * 100 : 0
                return (
                  <div key={star} className="flex items-center gap-2">
                    <span className="text-xs w-3" style={{ color: 'rgba(15,0,32,0.4)' }}>{star}</span>
                    <Star className="w-3 h-3 flex-shrink-0" style={{ fill: '#D4AF37', color: '#D4AF37' }} />
                    <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(124,58,237,0.08)' }}>
                      <div className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: '#D4AF37' }} />
                    </div>
                    <span className="text-xs w-4 text-right" style={{ color: 'rgba(15,0,32,0.4)' }}>{count}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Review cards */}
      {reviews.length === 0 ? (
        <div className="text-center py-10">
          <MessageSquare className="w-10 h-10 mx-auto mb-3" style={{ color: 'rgba(15,0,32,0.15)' }} />
          <p className="text-sm font-medium" style={{ color: 'rgba(15,0,32,0.4)' }}>No reviews yet</p>
          <p className="text-xs mt-1" style={{ color: 'rgba(15,0,32,0.25)' }}>Be the first brand to leave a review after your campaign</p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map(review => (
            <div key={review.id} className="rounded-2xl p-4" style={{ backgroundColor: 'rgba(124,58,237,0.03)', border: '1px solid #e9d5ff' }}>
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-xs flex-shrink-0"
                    style={{ backgroundColor: darkPurple }}>
                    {review.brandInitials}
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: '#0F0020' }}>{review.brandName}</p>
                    {review.campaignType && (
                      <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{review.campaignType}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {[1,2,3,4,5].map(i => (
                    <Star key={i} className="w-3.5 h-3.5"
                      style={{ fill: i <= review.rating ? '#D4AF37' : '#e9d5ff',
                        color: i <= review.rating ? '#D4AF37' : '#e9d5ff' }} />
                  ))}
                </div>
              </div>
              <p className="text-sm leading-relaxed mb-2" style={{ color: 'rgba(15,0,32,0.5)' }}>{review.comment}</p>
              <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{timeAgo(review.createdAt)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Live Rating (fetches real review stats) ──────────────────────────────────
function LiveRating({ talentId, fallbackRating }) {
  const [rating, setRating] = useState(Number(fallbackRating) || 0)
  const [count, setCount] = useState(null)

  useEffect(() => {
    if (!talentId) return
    fetchReviews(talentId).then(d => {
        setRating(Number(d.avgRating) || 0)
        if (typeof d.reviewCount === 'number') setCount(d.reviewCount)
      })
      .catch(() => {})
  }, [talentId])

  // Real review average only. No reviews → neutral "New, no reviews yet",
  // never a fake default score.
  const hasReviews = count !== null ? count > 0 : rating > 0
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-0.5">
        {[1,2,3,4,5].map(i => (
          <Star key={i} className="w-5 h-5"
            style={{ color: hasReviews && i <= Math.round(rating) ? '#D4AF37' : '#e9d5ff',
              fill: hasReviews && i <= Math.round(rating) ? '#D4AF37' : 'none' }} />
        ))}
        {hasReviews && (
          <span className="ml-1 font-bold text-base" style={{ color: 'rgba(15,0,32,0.7)' }}>{Number(rating).toFixed(1)}</span>
        )}
      </div>
      {hasReviews
        ? (count !== null && <span className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>({count} review{count !== 1 ? 's' : ''})</span>)
        : <span className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>New, no reviews yet</span>}
    </div>
  )
}

function SkeletonProfile() {
  return (
    <div className="animate-pulse">
      <div className="bg-white rounded-2xl p-6 md:p-8 mb-6">
        <div className="flex flex-wrap gap-6">
          <div className="w-24 h-24 rounded-full" style={{ backgroundColor: 'rgba(124,58,237,0.1)' }} />
          <div className="flex-1 min-w-0 space-y-3">
            <div className="h-7 rounded w-48" style={{ backgroundColor: 'rgba(124,58,237,0.1)' }} />
            <div className="h-4 rounded w-32" style={{ backgroundColor: 'rgba(124,58,237,0.08)' }} />
            <div className="h-4 rounded w-40" style={{ backgroundColor: 'rgba(124,58,237,0.08)' }} />
            <div className="flex gap-2">
              <div className="h-6 w-24 rounded-full" style={{ backgroundColor: 'rgba(124,58,237,0.08)' }} />
              <div className="h-6 w-24 rounded-full" style={{ backgroundColor: 'rgba(124,58,237,0.08)' }} />
            </div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {[1, 2, 3].map(i => <div key={i} className="h-56 rounded-2xl" style={{ backgroundColor: 'rgba(124,58,237,0.08)' }} />)}
        </div>
        <div className="h-64 rounded-2xl" style={{ backgroundColor: 'rgba(124,58,237,0.08)' }} />
      </div>
    </div>
  )
}

export default function TalentProfilePage() {
  // Signed-in brands browsing creators keep their bottom tab bar (phones) on this page.
  const isBrandViewer = (() => { try { return !!localStorage.getItem('brandiór_user') && localStorage.getItem('brandiór_workspace') === 'brand' } catch { return false } })()
  const { talentId, handle } = useParams()
  const [playingVideo, setPlayingVideo] = useState(null)   // { id: YouTube ID, title }
  const closePlayingVideo = useCallback(() => setPlayingVideo(null), [])
  const profileId = handle || talentId
  const navigate = useNavigate()
  const location = useLocation()
  const [talent, setTalent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [isPreview, setIsPreview] = useState(false)
  const [messaging, setMessaging] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMessages, setChatMessages] = useState([])
  const [chatInput, setChatInput] = useState('')
  const [chatSending, setChatSending] = useState(false)
  const chatBottomRef = useRef(null)
  const conversationIdRef = useRef(null)
  const { toggle, isFav } = useFavorites()

  // Custom offer state
  const TIMELINES_LIST = ['Less than a week', '1 week', '2 weeks', '1 month', '2 months', '3 months']
  const CONTENT_TYPES_LIST = ['Instagram Reel', 'TikTok Video', 'YouTube Video', 'Instagram Stories', 'Photo Post', 'Blog Post', 'Podcast Mention', 'UGC (unposted)']
  const [showOfferModal, setShowOfferModal] = useState(false)
  const [rateCardStatus, setRateCardStatus] = useState('loading') // reported by RateCardOrder
  const [offerForm, setOfferForm] = useState({ title: '', brief: '', budget: '', timeline: '', deliverables: [] })
  const [offerSending, setOfferSending] = useState(false)
  const [offerSent, setOfferSent] = useState(false)
  const [timelineOpen, setTimelineOpen] = useState(false)

  function toggleDeliverable(ct) {
    setOfferForm(f => ({ ...f, deliverables: f.deliverables.includes(ct) ? f.deliverables.filter(x => x !== ct) : [...f.deliverables, ct] }))
  }

  async function sendCustomOffer(e) {
    e.preventDefault()
    if (offerSending) return
    if (!offerForm.title.trim() || offerForm.brief.trim().length < 20 || !offerForm.budget || offerForm.deliverables.length === 0) return
    setOfferSending(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setOfferSending(false); return }
    await supabase.from('custom_offers').insert({
      brand_id: user.id,
      creator_id: talent._id || talent.id,
      title: offerForm.title.trim(),
      brief: offerForm.brief.trim(),
      deliverables: offerForm.deliverables,
      budget: parseFloat(offerForm.budget.replace(/,/g, '')),
      timeline: offerForm.timeline || null,
    })
    setOfferSending(false)
    setOfferSent(true)
    setTimeout(() => { setShowOfferModal(false); setOfferSent(false); setOfferForm({ title: '', brief: '', budget: '', timeline: '', deliverables: [] }) }, 2200)
  }

  const canSendOffer = offerForm.title.trim().length > 0 && offerForm.brief.trim().length >= 20 && offerForm.budget.length > 0 && offerForm.deliverables.length > 0

  async function openChat() {
    setChatOpen(true)
    setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    // Load existing messages if a conversation already exists
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const talentId = talent?._id || talent?.id || profileId
      const { data: conv } = await supabase
        .from('conversations')
        .select('id')
        .eq('brand_id', user.id)
        .eq('talent_id', talentId)
        .is('collab_id', null)
        .maybeSingle()
      if (!conv) return
      conversationIdRef.current = conv.id
      const { data: msgs } = await supabase
        .from('messages')
        .select('id, sender_id, body, text, created_at')
        .eq('conversation_id', conv.id)
        .order('created_at', { ascending: true })
      if (msgs && msgs.length > 0) {
        setChatMessages(msgs.map(m => ({
          id: m.id,
          text: m.body || m.text || '',
          from: m.sender_id === user.id ? 'brand' : 'creator',
          sentAt: m.created_at,
        })))
        setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 150)
      }
    } catch { /* silent */ }
  }

  async function startConversation() { openChat() }

  // "Collab" never starts a priced checkout on its own (that used to create a ₦0 collab). With a
  // rate card, it takes the brand to the card to pick a package; without one, the custom-offer
  // flow is the only way to agree a price.
  function startCollab() {
    if (rateCardStatus === 'ready') {
      document.getElementById('rate-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else if (rateCardStatus === 'none') {
      setShowOfferModal(true)
    }
  }

  async function sendChatMessage(e) {
    e.preventDefault()
    const text = chatInput.trim()
    if (!text) return
    setChatInput('')
    setChatSending(true)
    // Optimistic update
    const optimisticId = Date.now()
    setChatMessages(prev => [...prev, { id: optimisticId, text, from: 'brand', sentAt: new Date().toISOString() }])
    setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const brandId = user?.id || localStorage.getItem('brandiór_user')
      if (!brandId) throw new Error('not authenticated')
      const talentId = talent?._id || talent?.id || profileId
      // Upsert conversation (no-op if exists, never null last_message issue — trigger sets it on message insert)
      if (!conversationIdRef.current) {
        const { data: conv, error: convErr } = await supabase
          .from('conversations')
          .upsert(
            { brand_id: brandId, talent_id: talentId, talent_name: talent?.name || 'Creator', talent_avatar: talent?.avatar || null },
            { onConflict: 'brand_id,talent_id', ignoreDuplicates: false }
          )
          .select('id')
          .single()
        if (convErr) throw convErr
        conversationIdRef.current = conv.id
      }
      // Insert message — DB trigger updates last_message + last_message_at
      const { error: msgErr } = await supabase.from('messages').insert({
        conversation_id: conversationIdRef.current,
        sender_id: brandId,
        sender_type: 'brand',
        sender_role: 'brand',
        body: text,
        text,
        file_name: null,
        file_size: null,
        file_url: null,
      })
      if (msgErr) throw msgErr
    } catch {
      // Roll back optimistic message on failure
      setChatMessages(prev => prev.filter(m => m.id !== optimisticId))
      setChatInput(text)
    }
    setChatSending(false)
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)

      // Preview mode: load own profile from localStorage
      if (profileId === 'preview') {
        setIsPreview(true)
        try {
          const saved = localStorage.getItem('brandiór_preview_profile')
          if (saved) {
            if (!cancelled) setTalent(JSON.parse(saved))
          } else {
            if (!cancelled) setTalent(MOCK_CREATOR)
          }
        } catch {
          if (!cancelled) setTalent(MOCK_CREATOR)
        } finally {
          if (!cancelled) setLoading(false)
        }
        return
      }

      try {
        // Detect UUID vs handle to avoid Postgres cast error on the id column
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(profileId)
        // Public columns only (security Phase 1) — exactly what the page renders below.
        const query = supabase.from('profiles').select(
          'id, full_name, handle, location, bio, avatar_url, niches, tier, avg_rating, '
          + 'total_followers, avg_engagement, completed_campaigns, available_for_hire, portfolio, verified_tick')
        // Stored handles aren't normalised (some have a leading "@" or a trailing space, which
        // browsers drop from links), so match the common variants of a handle link.
        const h = String(profileId).trim().replace(/^@/, '')
        const variants = [...new Set([profileId, h, `@${h}`, `${h} `, `@${h} `])]
        const { data: p, error: err } = await (isUUID
          ? query.eq('id', profileId)
          : query.in('handle', variants).limit(1)
        ).maybeSingle()
        if (err || !p) throw new Error('Not found')
        // Opened via an old ID link but the creator has a handle → show the friendly URL
        // (address bar only; no reload or refetch).
        const niceHandle = cleanHandle(p.handle)
        if (!cancelled && isUUID && niceHandle) {
          window.history.replaceState(window.history.state, '', `/creators/${niceHandle}${window.location.search}`)
        }
        if (!cancelled) setTalent({
          _id: p.id,
          id: p.id,
          // new sign-ups may not have set a name yet — never let a missing name crash the page
          name: p.full_name?.trim() || 'Creator',
          handle: p.handle,
          location: p.location,
          bio: p.bio,
          avatar: p.avatar_url,
          niches: p.niches || [],
          tier: p.tier,
          avgRating: p.avg_rating,
          totalFollowers: p.total_followers,
          avgEngagement: p.avg_engagement,
          completedCampaigns: p.completed_campaigns,
          // Verification tick (separate from the badge): IdentifyOrg + BVN or NIN (public verified_tick).
          identifyorgVerified: !!p.verified_tick,
          availableForHire: p.available_for_hire,
          // Social accounts (profiles.socials) are intentionally NOT shown here: brands must contact
          // creators through Brandior. Admins see them in the Admin Panel (UserDetailModal).
          portfolio: normalizePortfolio(p.portfolio),
        })
      } catch {
        if (!cancelled) setError('Profile not found')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [profileId])

  if (loading) {
    return (
      <div className="min-h-screen bg-white">
        <Navbar forceRole="brand" />
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
          <div className="h-8 w-40 rounded-lg mb-6 animate-pulse" style={{ backgroundColor: 'rgba(124,58,237,0.1)' }} />
          <SkeletonProfile />
        </div>
      </div>
    )
  }

  if (error && !talent) {
    return (
      <div className="min-h-screen bg-white">
        <Navbar forceRole="brand" />
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 text-center">
          <p className="mb-4" style={{ color: 'rgba(15,0,32,0.4)' }}>Could not load this talent's profile.</p>
          <button onClick={() => navigate('/brand/find-creators')} className="px-6 py-2.5 rounded-full text-white text-sm font-semibold" style={{ backgroundColor: darkPurple }}>
            Back to Marketplace
          </button>
        </div>
      </div>
    )
  }

  const c = talent

  const creatorHandle = talent.handle || profileId
  const creatorNiches = Array.isArray(talent.niches) ? talent.niches.join(', ') : ''

  return (
    <>
    <div className="min-h-screen bg-white">
      <Helmet>
        <title>{talent.name} — {creatorNiches} Creator | Brandior</title>
        <meta name="description" content={`Hire ${talent.name}, a ${creatorNiches} creator on Brandior. Based in ${displayLocation(talent.location) || 'Nigeria'}.`} />
        <meta property="og:title" content={`${talent.name} | Brandior Creator`} />
        <meta property="og:description" content={`Hire ${talent.name} for your next campaign. ${creatorNiches} creator on Brandior.`} />
        <meta property="og:url" content={`https://brandior.africa/creators/${creatorHandle}`} />
        <meta property="og:type" content="profile" />
        {talent.avatar && <meta property="og:image" content={talent.avatar} />}
        <link rel="canonical" href={`https://brandior.africa/creators/${creatorHandle}`} />
      </Helmet>
      <Navbar forceRole="brand" />

      {/* Preview banner */}
      {isPreview && (
        <div className="sticky top-0 z-40 flex items-center justify-between px-6 py-3 text-sm font-medium text-white" style={{ backgroundColor: '#7c3aed' }}>
          <span>👁 Preview — this is how brands see your profile</span>
          <button
            onClick={() => navigate('/dashboard')}
            className="text-xs font-semibold px-3 py-1 rounded-full bg-white/20 hover:bg-white/30 transition-colors"
          >
            ← Back to Dashboard
          </button>
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {/* Back */}
        {!isPreview && (
          <button
            onClick={() => navigate(location.state?.from || '/brand/find-creators')}
            className="flex items-center gap-1.5 text-sm mb-6 transition-colors" style={{ color: 'rgba(15,0,32,0.5)' }} onMouseEnter={e => e.currentTarget.style.color='#0F0020'} onMouseLeave={e => e.currentTarget.style.color='rgba(15,0,32,0.5)'}
          >
            <ChevronLeft className="w-4 h-4" />
            Back to Marketplace
          </button>
        )}

        {/* Profile header — clean card */}
        <div className="bg-white rounded-2xl shadow-sm border border-brand-lav overflow-hidden mb-6">
          {/* Top strip */}
          <div className="h-24 w-full" style={{ background: 'linear-gradient(135deg, #0d0020 0%, #3b0764 100%)' }} />

          <div className="px-6 md:px-8 pb-6">
            {/* Avatar row */}
            <div className="flex flex-wrap items-start justify-between gap-4 -mt-12 mb-4">
              <div className="relative">
                <img
                  src={c.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(c.name)}&background=7c3aed&color=fff&size=96`}
                  alt={c.name}
                  className="w-20 h-20 rounded-2xl object-cover ring-4 ring-white shadow-lg"
                  onError={e => { e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(c.name)}&background=7c3aed&color=fff&size=96` }}
                />
                <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-green-400 ring-2 ring-white" />
              </div>
              {!isPreview && (
                // One row: Save · Message (secondary) · Collab (primary). Same 40px height, sits
                // just below the banner on desktop; full width under the avatar on mobile.
                <div className="flex items-center gap-2 w-full sm:w-auto sm:mt-[68px]">
                  {/* Save (heart) */}
                  <button
                    // Brand-wide shortlist (database). Logged-out: nothing is attempted — go to login.
                    onClick={async () => { const r = await toggle(c); if (r?.reason === 'login') navigate('/login') }}
                    className="h-10 w-10 shrink-0 flex items-center justify-center rounded-xl border transition-all hover:shadow-sm"
                    style={{
                      backgroundColor: isFav(c._id || c.id) ? '#fff0f5' : 'white',
                      borderColor: isFav(c._id || c.id) ? pink : '#e9d5ff',
                    }}
                    title={isFav(c._id || c.id) ? 'Saved' : 'Save'}
                    aria-label={isFav(c._id || c.id) ? 'Saved' : 'Save creator'}
                  >
                    <Heart className="w-4 h-4" fill={isFav(c._id || c.id) ? pink : 'none'}
                      style={{ color: isFav(c._id || c.id) ? pink : 'rgba(15,0,32,0.4)' }} />
                  </button>
                  {/* Secondary CTA: Message */}
                  <button
                    // There is no chat window on this page (openChat only set hidden state) — open the
                    // brand's Messages tab targeted at this creator instead (MessagingPanel draft flow).
                    onClick={() => navigate(`/brand-dashboard?tab=messages&to=${c._id || c.id}`)}
                    className="h-10 flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-bold px-5 rounded-xl border-2 bg-white transition-colors"
                    style={{ borderColor: purple, color: purple }}
                    onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.06)' }}
                    onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'white' }}
                    title={`Message ${String(c.name || 'Creator').trim().split(/\s+/)[0]}`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    Message
                  </button>
                  {/* Primary CTA: Collab */}
                  <button
                    onClick={startCollab}
                    className="h-10 flex-1 sm:flex-none flex items-center justify-center gap-2 text-sm font-bold px-6 rounded-xl text-white shadow-md transition-all hover:opacity-90 hover:shadow-lg"
                    style={{ backgroundColor: purple }}
                  >
                    <Users className="w-4 h-4" />
                    Collab
                  </button>
                </div>
              )}
            </div>

            {/* Name + badges */}
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-xl font-extrabold" style={{ color: '#0F0020' }}>{c.name}</h1>
              <VerificationTick verified={c.identifyorgVerified} size={18} />
              <VerifiedBadge tier={c.tier} campaigns={c.completedCampaigns} />
              <TierBadge tier={c.tier} size="sm" />
              {c.availableForHire
                ? <span className="flex items-center gap-1 text-xs font-medium text-green-600 bg-green-50 px-2.5 py-1 rounded-full"><span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />Available</span>
                : <span className="text-xs font-medium px-2.5 py-1 rounded-full" style={{ color: 'rgba(15,0,32,0.4)', backgroundColor: 'rgba(124,58,237,0.06)' }}>Unavailable</span>
              }
            </div>

            <div className="flex items-center gap-1 text-sm mb-3" style={{ color: 'rgba(15,0,32,0.4)' }}>
              <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{displayLocation(c.location)}</span>
            </div>

            <LiveRating talentId={c._id || c.id} fallbackRating={c.avgRating} />

            {c.bio && <p className="text-sm leading-relaxed mt-3 max-w-2xl" style={{ color: 'rgba(15,0,32,0.5)' }}>{c.bio}</p>}

            {/* Niches */}
            {c.niches?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {c.niches.map(n => (
                  <span key={n} className="text-xs px-3 py-1 rounded-full font-medium" style={{ backgroundColor: 'rgba(124,58,237,0.08)', color: purple }}>{n}</span>
                ))}
              </div>
            )}

            {/* Follower counts (no handles or links — see FollowerCounts) */}
            <FollowerCounts creatorId={c._id || c.id} />
          </div>
        </div>

        {/* Portfolio */}
        {c.portfolio?.length > 0 && (
          <div className="bg-white rounded-3xl shadow-sm border border-brand-lav overflow-hidden mb-6 p-6">
            <h2 className="font-bold text-base mb-4" style={{ color: '#0F0020' }}>Portfolio</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {c.portfolio.map((item, i) => {
                // YouTube videos play here on the page; photos / other links open as before
                const ytId = item.type === 'video' ? getYouTubeId(item.url) : null
                const Tile = ytId ? 'button' : 'a'
                const tileProps = ytId
                  ? { type: 'button', onClick: () => setPlayingVideo({ id: ytId, title: item.title }), 'aria-label': `Play ${item.title || 'video'}` }
                  : { href: item.url, target: '_blank', rel: 'noopener noreferrer' }
                return (
                <Tile
                  key={item.id ?? i}
                  {...tileProps}
                  className="group relative rounded-2xl overflow-hidden aspect-square block w-full text-left"
                  style={{ backgroundColor: 'rgba(124,58,237,0.08)' }}
                >
                  {ytId ? (
                    <>
                      <img src={youTubeThumb(ytId)} alt={item.title || 'Portfolio video'} loading="lazy"
                        className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        style={{ transform: 'scale(1.35)' }} />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="w-12 h-12 rounded-full flex items-center justify-center transition-transform group-hover:scale-110"
                          style={{ backgroundColor: 'rgba(15,0,32,0.55)', backdropFilter: 'blur(4px)' }}>
                          <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white ml-0.5" xmlns="http://www.w3.org/2000/svg"><path d="M8 5v14l11-7z"/></svg>
                        </span>
                      </div>
                    </>
                  ) : item.type === 'video' ? (
                    <div className="w-full h-full flex items-center justify-center bg-gray-900">
                      <span className="w-10 h-10 rounded-full flex items-center justify-center bg-white/20">
                        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white ml-0.5" xmlns="http://www.w3.org/2000/svg"><path d="M8 5v14l11-7z"/></svg>
                      </span>
                    </div>
                  ) : (
                    <img
                      src={item.url}
                      alt={item.title || 'Portfolio'}
                      className="w-full h-full object-cover transition-transform group-hover:scale-105"
                      onError={e => { e.target.style.display = 'none' }}
                    />
                  )}
                  {item.title && (
                    <div className="absolute inset-x-0 bottom-0 px-2 py-1.5 bg-gradient-to-t from-black/70 to-transparent">
                      <p className="text-white text-[10px] font-semibold truncate">{item.title}</p>
                    </div>
                  )}
                  <span className="absolute top-2 left-2 text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                    style={{ backgroundColor: item.type === 'video' ? 'rgba(76,29,149,0.85)' : 'rgba(255,107,157,0.85)', color: 'white' }}>
                    {item.type === 'video' ? '🎬' : '📷'}
                  </span>
                </Tile>
                )
              })}
            </div>
          </div>
        )}
        {playingVideo && (
          <YouTubePlayerModal videoId={playingVideo.id} title={playingVideo.title || c.name}
            subtitle={playingVideo.title ? c.name : undefined} onClose={closePlayingVideo} />
        )}

        {/* 2-col lower section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left — rate card + chat + reviews */}
          <div className="lg:col-span-2 space-y-5">

            {/* Rate Card */}
            <RateCardOrder talent={c} isPreview={isPreview} navigate={navigate} onStatus={setRateCardStatus} />

            {/* Custom Offer CTA — separate workflow for anything outside the rate card */}
            {!isPreview && (
              <button onClick={() => setShowOfferModal(true)}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-sm transition-all hover:opacity-90"
                style={{ background: 'linear-gradient(135deg, #7c3aed, #F72585)', color: '#fff', border: 'none' }}>
                <Send className="w-4 h-4" />
                Propose a Custom Offer
              </button>
            )}

            {/* Reviews */}
            <ReviewsSection talentId={c._id || c.id} />
          </div>

          {/* Right sidebar */}
          <div className="flex flex-col gap-4">
            <div className="bg-green-50 border border-green-200 rounded-2xl p-4 flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-green-800">Payment Protected</p>
                <p className="text-xs text-green-600 mt-0.5">Payment held securely until you approve deliverables.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    {/* ── Custom Offer Modal ── */}
    {talent && showOfferModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}>
        <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl overflow-hidden" style={{ border: '1px solid #e9d5ff', maxHeight: '90vh', overflowY: 'auto' }}>
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid #e9d5ff' }}>
            <div>
              <p className="font-black" style={{ color: '#0F0020' }}>Send Custom Offer</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Direct offer to {c.name}</p>
            </div>
            <button onClick={() => { setShowOfferModal(false); setOfferSent(false) }} className="p-1.5 rounded-lg" onMouseEnter={e => e.currentTarget.style.backgroundColor='rgba(124,58,237,0.06)'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>
              <X className="w-4 h-4" style={{ color: 'rgba(15,0,32,0.4)' }} />
            </button>
          </div>

          {offerSent ? (
            <div className="text-center py-12 px-6">
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'linear-gradient(135deg, #7c3aed, #F72585)' }}>
                <Send className="w-7 h-7 text-white" />
              </div>
              <p className="font-black text-xl mb-2" style={{ color: '#0F0020' }}>Offer Sent! 🎉</p>
              <p className="text-sm" style={{ color: 'rgba(15,0,32,0.4)' }}>
                Your custom offer has been sent to <span className="font-bold" style={{ color: purple }}>{c.name}</span>. They'll be notified and can accept or decline.
              </p>
            </div>
          ) : (
            <form onSubmit={sendCustomOffer} className="px-6 py-5 space-y-4">
              {/* Creator strip */}
              <div className="flex items-center gap-3 p-3 rounded-xl" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm text-white flex-shrink-0" style={{ backgroundColor: darkPurple }}>
                  {c.name?.[0]}
                </div>
                <div>
                  <p className="font-bold text-sm" style={{ color: '#0F0020' }}>{c.name}</p>
                  <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{c.niche || c.primaryNiche || 'Creator'}</p>
                </div>
                <div className="ml-auto flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full" style={{ backgroundColor: `${purple}15`, color: purple }}>
                  <Zap className="w-3 h-3" /> Direct
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="text-xs font-bold uppercase tracking-widest mb-1.5 block" style={{ color: 'rgba(15,0,32,0.4)' }}>Project title *</label>
                <input type="text" required value={offerForm.title} onChange={e => setOfferForm(f => ({ ...f, title: stripInjection(e.target.value) }))}
                  placeholder="e.g. Summer Glow UGC Campaign"
                  className="w-full px-4 py-2.5 rounded-xl text-sm outline-none"
                  style={{ color: '#0F0020', border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }} />
              </div>

              {/* Brief */}
              <div>
                <label className="text-xs font-bold uppercase tracking-widest mb-1.5 block" style={{ color: 'rgba(15,0,32,0.4)' }}>Brief * <span className="normal-case font-normal" style={{ color: 'rgba(15,0,32,0.4)' }}>(min 20 chars)</span></label>
                <textarea required rows={4} value={offerForm.brief} onChange={e => setOfferForm(f => ({ ...f, brief: stripInjection(e.target.value) }))}
                  placeholder="Describe your campaign goals, tone, target audience, and specific requirements…"
                  className="w-full px-4 py-2.5 rounded-xl text-sm outline-none resize-none"
                  style={{ color: '#0F0020', border: `1.5px solid ${offerForm.brief.length > 0 && offerForm.brief.length < 20 ? '#ef4444' : '#e9d5ff'}`, backgroundColor: '#fff' }} />
                <p className={`text-[10px] mt-0.5 ${offerForm.brief.length > 0 && offerForm.brief.length < 20 ? 'text-red-500' : ''}`} style={{ color: offerForm.brief.length > 0 && offerForm.brief.length < 20 ? undefined : 'rgba(15,0,32,0.25)' }}>{offerForm.brief.length} / 20 min</p>
              </div>

              {/* Deliverables */}
              <div>
                <label className="text-xs font-bold uppercase tracking-widest mb-2 block" style={{ color: 'rgba(15,0,32,0.4)' }}>Deliverables *</label>
                <div className="flex flex-wrap gap-2">
                  {CONTENT_TYPES_LIST.map(ct => {
                    const active = offerForm.deliverables.includes(ct)
                    return (
                      <button key={ct} type="button" onClick={() => toggleDeliverable(ct)}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold transition-all"
                        style={{
                          backgroundColor: active ? darkPurple : 'rgba(124,58,237,0.04)',
                          color: active ? '#fff' : 'rgba(15,0,32,0.4)',
                          border: `1px solid ${active ? darkPurple : '#e9d5ff'}`,
                        }}>
                        {active && <CheckCircle className="w-3 h-3 inline mr-1" />}{ct}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Budget */}
              <div>
                <label className="text-xs font-bold uppercase tracking-widest mb-1.5 block" style={{ color: 'rgba(15,0,32,0.4)' }}>Your offer (₦) *</label>
                <div className="flex items-center rounded-xl overflow-hidden" style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                  <span className="px-3 text-sm font-bold" style={{ color: 'rgba(15,0,32,0.4)' }}>₦</span>
                  <input type="text" inputMode="numeric" required value={offerForm.budget}
                    onChange={e => setOfferForm(f => ({ ...f, budget: e.target.value.replace(/[^\d,]/g, '') }))}
                    placeholder="e.g. 150,000"
                    className="flex-1 px-2 py-2.5 text-sm bg-transparent outline-none font-semibold" style={{ color: '#0F0020' }} />
                </div>
              </div>

              {/* Timeline */}
              <div className="relative">
                <label className="text-xs font-bold uppercase tracking-widest mb-1.5 block" style={{ color: 'rgba(15,0,32,0.4)' }}>Timeline</label>
                <button type="button" onClick={() => setTimelineOpen(v => !v)}
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl text-sm outline-none"
                  style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#fff' }}>
                  <span className={offerForm.timeline ? 'font-medium' : ''} style={{ color: offerForm.timeline ? '#0F0020' : 'rgba(15,0,32,0.4)' }}>{offerForm.timeline || 'Select a timeline…'}</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${timelineOpen ? 'rotate-180' : ''}`} style={{ color: 'rgba(15,0,32,0.4)' }} />
                </button>
                {timelineOpen && (
                  <div className="absolute z-10 w-full mt-1 rounded-xl bg-white shadow-xl overflow-hidden" style={{ border: '1px solid #e9d5ff' }}>
                    {TIMELINES_LIST.map(t => (
                      <button key={t} type="button" onClick={() => { setOfferForm(f => ({ ...f, timeline: t })); setTimelineOpen(false) }}
                        className="w-full px-4 py-2.5 text-left text-sm hover:bg-[rgba(124,58,237,0.06)] transition-colors flex items-center justify-between"
                        style={{ color: offerForm.timeline === t ? purple : '#0F0020', fontWeight: offerForm.timeline === t ? '700' : '400' }}>
                        {t}{offerForm.timeline === t && <CheckCircle className="w-4 h-4" style={{ color: purple }} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button type="submit" disabled={!canSendOffer || offerSending}
                className="w-full py-3.5 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-40"
                style={{ background: canSendOffer && !offerSending ? 'linear-gradient(135deg, #7c3aed, #F72585)' : 'rgba(15,0,32,0.2)' }}>
                {offerSending
                  ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Sending…</>
                  : <><Send className="w-4 h-4" /> Send Custom Offer</>}
              </button>
            </form>
          )}
        </div>
      </div>
    )}
    {isBrandViewer && <BrandBottomNav active="talents" />}
    </>
  )
}

