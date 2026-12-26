import { useState, useEffect } from 'react'
import { getCreatorTier } from '../lib/creatorTiers'
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import {
  ChevronDown, ChevronUp, ChevronRight,
  Megaphone, Users, ArrowUpRight, Plus, Calendar, DollarSign,
  Search, Loader2, Clock, CheckCircle2, X, Trash2,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import Navbar from '../components/Navbar'
import BrandBottomNav from '../components/BrandBottomNav'
import { creatorPath } from '../utils/creatorPath'
import { useFavorites } from '../hooks/useFavorites'

// Pitches → creator profiles in two steps. job_applications.creator_id references auth.users,
// not profiles, so a `creator:profiles!creator_id(...)` join is rejected (PGRST200); and profiles
// has no `username` column (42703) — either error made the whole request fail.
const CREATOR_FIELDS = 'id, full_name, avatar_url, creator_avatar_url, handle, niches, tier, avg_rating, min_price'
async function withCreators(apps) {
  if (!apps?.length) return apps || []
  const ids = [...new Set(apps.map(a => a.creator_id).filter(Boolean))]
  const { data: profiles } = await supabase.from('profiles').select(CREATOR_FIELDS).in('id', ids)
  const byId = Object.fromEntries((profiles || []).map(p => [p.id, p]))
  return apps.map(a => ({ ...a, creator: byId[a.creator_id] || null }))
}
const creatorAvatar = (cr) => cr?.creator_avatar_url || cr?.avatar_url || null

const darkPurple = '#4c1d95'
const purple     = '#7c3aed'
const pink       = '#F72585'

const D_CARD   = '#17172a'
const D_BORDER = 'rgba(124,58,237,0.15)'
const D_TEXT   = '#f0eeff'
const D_MUTED  = 'rgba(240,238,255,0.4)'
const D_DIM    = 'rgba(240,238,255,0.2)'

function timeAgo(dateStr) {
  if (!dateStr) return ''
  const diff = Date.now() - new Date(dateStr).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function Spinner() {
  return <div className="w-6 h-6 rounded-full animate-spin flex-shrink-0" style={{ border: '2px solid rgba(124,58,237,0.2)', borderTopColor: purple }} />
}

function CampaignRowSkeleton() {
  return (
    <div className="rounded-2xl p-5 animate-pulse" style={{ backgroundColor: D_CARD, border: `1px solid ${D_BORDER}` }}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1 space-y-1.5">
          <div className="h-2.5 rounded-full w-28" style={{ backgroundColor: 'rgba(240,238,255,0.06)' }} />
          <div className="h-4 rounded-full w-56" style={{ backgroundColor: 'rgba(240,238,255,0.08)' }} />
        </div>
        <div className="h-5 w-14 rounded-full" style={{ backgroundColor: 'rgba(240,238,255,0.06)' }} />
      </div>
      <div className="flex gap-3 mb-4">
        <div className="h-2.5 rounded-full w-20" style={{ backgroundColor: 'rgba(240,238,255,0.06)' }} />
        <div className="h-2.5 rounded-full w-24" style={{ backgroundColor: 'rgba(240,238,255,0.06)' }} />
        <div className="h-2.5 rounded-full w-16" style={{ backgroundColor: 'rgba(240,238,255,0.06)' }} />
      </div>
      <div className="h-9 rounded-xl" style={{ backgroundColor: 'rgba(240,238,255,0.08)' }} />
    </div>
  )
}

// ── Delete campaign ───────────────────────────────────────────────────────────
// Same as the mobile app (PostedCampaignsScreen): a soft delete — status 'deleted'.
// The post disappears from Find Work and from the brand's lists; pitches, messages and
// any hires are kept, and an admin can restore it from the Job Posts screen.
const HIRE_STATUSES = ['hired', 'accepted', 'in_progress', 'completed']
const campaignHasHire = c => (c?.hires || []).some(a => HIRE_STATUSES.includes(a.status))

function DeleteCampaignModal({ campaign, onClose, onDeleted }) {
  const [busy, setBusy]   = useState(false)
  const [error, setError] = useState('')
  const hired = campaignHasHire(campaign)

  async function confirm() {
    setBusy(true); setError('')
    const { data, error: err } = await supabase
      .from('public_jobs').update({ status: 'deleted' }).eq('id', campaign.id).select('id')
    setBusy(false)
    if (err || !data?.length) { setError(err?.message || 'Could not delete this campaign. Please try again.'); return }
    onDeleted(campaign)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      style={{ backgroundColor: 'rgba(0,0,0,0.75)' }}
      onClick={() => !busy && onClose()}>
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl p-6 pb-10 sm:pb-6"
        style={{ backgroundColor: '#1a1a2e', border: '1px solid rgba(124,58,237,0.3)' }}
        onClick={e => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-labelledby="delete-campaign-title">
        <div style={{ width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(220,38,38,0.12)', marginBottom: 14 }}>
          <Trash2 size={20} style={{ color: '#f87171' }} />
        </div>
        <h3 id="delete-campaign-title" style={{ fontSize: 18, fontWeight: 900, color: D_TEXT, marginBottom: 4 }}>
          {hired ? 'Remove this listing?' : 'Delete this campaign?'}
        </h3>
        <p style={{ fontSize: 13, fontWeight: 600, color: '#c084fc', marginBottom: 12, overflowWrap: 'anywhere' }}>{campaign.campaign_name}</p>
        <p style={{ fontSize: 13, lineHeight: 1.55, color: D_MUTED, marginBottom: 18 }}>
          {hired
            ? 'You have already hired a creator from this campaign. The listing will be hidden, but your collab, messages and agreements are kept.'
            : 'It will be removed from Find Work and from your campaigns, and creators will no longer be able to pitch. Pitches you have already received are kept.'}
        </p>
        {error && (
          <div style={{ borderRadius: 12, padding: '12px 16px', marginBottom: 14, fontSize: 13, fontWeight: 600, backgroundColor: 'rgba(220,38,38,0.1)', color: '#fca5a5', border: '1px solid rgba(220,38,38,0.2)' }}>
            {error}
          </div>
        )}
        <button onClick={confirm} disabled={busy}
          style={{ width: '100%', padding: 14, borderRadius: 12, fontWeight: 700, color: '#fff', fontSize: 14, marginBottom: 8, border: 'none', cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.5 : 1, backgroundColor: '#dc2626' }}>
          {busy ? 'Deleting…' : hired ? 'Remove listing' : 'Delete campaign'}
        </button>
        <button onClick={onClose} disabled={busy}
          style={{ width: '100%', padding: 8, fontSize: 13, fontWeight: 600, color: D_MUTED, background: 'none', border: 'none', cursor: 'pointer', opacity: busy ? 0.4 : 1 }}>
          Cancel
        </button>
      </div>
    </div>
  )
}

// ── Campaign List ─────────────────────────────────────────────────────────────
function CampaignList() {
  const navigate = useNavigate()

  // Core data
  const [campaigns, setCampaigns] = useState([])
  const [loading,   setLoading]   = useState(true)
  const [toggling,  setToggling]  = useState(null)
  const [deleting,  setDeleting]  = useState(null)   // campaign pending delete confirmation

  // Filter + search
  const [activeFilter, setActiveFilter] = useState('all')
  const [searchQuery,  setSearchQuery]  = useState('')

  // Expand
  const [expandedId,  setExpandedId]  = useState(null)
  const [expandedApps, setExpandedApps] = useState([])
  const [loadingApps, setLoadingApps] = useState(false)

  // Hire modal (for expanded applicant rows)
  const [hireTarget,   setHireTarget]   = useState(null)
  const [hireAmount,   setHireAmount]   = useState('')
  const [hireDeadline, setHireDeadline] = useState('')
  const [hireNote,     setHireNote]     = useState('')
  const [hiring,       setHiring]       = useState(false)
  const [hireError,    setHireError]    = useState('')

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }
      const { data } = await supabase
        .from('public_jobs')
        .select('*, applications:job_applications(count), hires:job_applications(status)')
        .eq('brand_id', user.id)
        .neq('status', 'deleted')
        .order('created_at', { ascending: false })
      setCampaigns(data || [])
      setLoading(false)
    })()
  }, [])

  async function toggleStatus(e, campaign) {
    e.stopPropagation()
    setToggling(campaign.id)
    const newStatus = campaign.status === 'open' ? 'closed' : 'open'
    await supabase.from('public_jobs').update({ status: newStatus }).eq('id', campaign.id)
    setCampaigns(prev => prev.map(c => c.id === campaign.id ? { ...c, status: newStatus } : c))
    setToggling(null)
  }

  async function toggleExpand(campaign) {
    if (expandedId === campaign.id) {
      setExpandedId(null)
      setExpandedApps([])
      return
    }
    setExpandedId(campaign.id)
    setExpandedApps([])
    setLoadingApps(true)
    const { data: apps } = await supabase
      .from('job_applications')
      .select('*')
      .eq('job_id', campaign.id)
      .order('created_at', { ascending: false })
    setExpandedApps(await withCreators(apps))
    setLoadingApps(false)
  }

  async function handleHire() {
    if (!hireTarget || !hireAmount || hiring) return
    setHiring(true)
    setHireError('')
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not signed in')
      const amount = parseInt(hireAmount.replace(/[^0-9]/g, ''), 10)
      if (!amount) throw new Error('Enter a valid offer amount')
      const { data, error } = await supabase.functions.invoke('collab-hire', {
        body: {
          job_id:         hireTarget.campaign.id,
          application_id: hireTarget.app.id,
          content_type:   hireTarget.campaign.collab_type || 'Content',
          total_amount:   amount,
          brief: {
            collabTitle:  hireTarget.campaign.campaign_name || 'Collab',
            deadline:     hireDeadline || undefined,
            instructions: hireNote.trim() || undefined,
            brandName:    user?.user_metadata?.company_name || user?.user_metadata?.full_name || 'Brand',
            budget:       `₦${amount.toLocaleString()}`,
          },
        },
      })
      if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? 'Could not create offer')
      setExpandedApps(prev => prev.map(a => a.id === hireTarget.app.id ? { ...a, status: 'accepted' } : a))
      setHireTarget(null)
      navigate(`/brand-dashboard?newOrder=${data.collab_id}`)
    } catch (err) {
      setHireError(err.message || 'Could not hire creator. Please try again.')
    } finally {
      setHiring(false)
    }
  }

  const openCount    = campaigns.filter(c => c.status === 'open').length
  const closedCount  = campaigns.filter(c => c.status !== 'open').length
  const totalPitches = campaigns.reduce((sum, c) => sum + (c.applications?.[0]?.count ?? 0), 0)

  const filtered = (() => {
    let list = campaigns
    if (activeFilter === 'open')    list = list.filter(c => c.status === 'open')
    if (activeFilter === 'closed')  list = list.filter(c => c.status !== 'open')
    if (activeFilter === 'pitches') list = list.filter(c => (c.applications?.[0]?.count ?? 0) > 0)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      list = list.filter(c =>
        c.campaign_name?.toLowerCase().includes(q) ||
        c.collab_type?.toLowerCase().includes(q)
      )
    }
    return list
  })()

  return (
    <div>

      {/* Page header banner */}
      <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(130deg, #ede9fe 0%, #f5f0ff 45%, #fce7f3 100%)', borderRadius: 20, padding: '28px 28px 24px', marginBottom: 24 }}>
        {/* Decorative wave */}
        <svg viewBox="0 0 400 180" style={{ position: 'absolute', top: 0, right: 0, height: '100%', width: 'auto', opacity: 0.55, pointerEvents: 'none' }} xmlns="http://www.w3.org/2000/svg">
          <path d="M400,0 C320,40 260,0 240,80 C220,160 300,160 280,180 L400,180 Z" fill="#c084fc" fillOpacity="0.25" />
          <path d="M400,20 C360,60 310,30 300,100 C290,160 350,150 340,180 L400,180 Z" fill="#f9a8d4" fillOpacity="0.3" />
          <path d="M400,60 C390,90 370,70 365,120 C360,160 390,160 385,180 L400,180 Z" fill="#c084fc" fillOpacity="0.2" />
        </svg>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0, flex: '1 1 220px' }}>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: purple, marginBottom: 8 }}>My Campaigns</p>
            <h1 style={{ fontSize: 30, fontWeight: 900, color: '#0f0523', marginBottom: 6, lineHeight: 1.1 }}>My Campaigns</h1>
            <p style={{ fontSize: 14, color: 'rgba(15,5,35,0.5)' }}>Post campaigns and review creator applications.</p>
          </div>
          <button
            onClick={() => navigate('/brand/post-campaign')}
            style={{ backgroundColor: purple, color: '#fff', fontWeight: 700, fontSize: 14, padding: '11px 20px', borderRadius: 50, border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, whiteSpace: 'nowrap' }}>
            <Plus size={16} /> New Campaign
          </button>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[0, 1, 2].map(i => <CampaignRowSkeleton key={i} />)}
        </div>
      )}

      {!loading && (
        <>
          {/* Stat tiles — clickable filters */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" style={{ marginBottom: 20 }}>
            {[
              { label: 'Total Campaigns', value: campaigns.length, tileBg: '#f0eaff', iconBg: '#e9d5ff', iconColor: '#7c3aed', Icon: Megaphone,    filterKey: 'all'    },
              { label: 'Open',            value: openCount,         tileBg: '#f0fdf4', iconBg: '#bbf7d0', iconColor: '#16a34a', Icon: CheckCircle2, filterKey: 'open'   },
              { label: 'Closed',          value: closedCount,       tileBg: '#fff1f2', iconBg: '#fecdd3', iconColor: '#e11d48', Icon: X,            filterKey: 'closed' },
              { label: 'Total Pitches',   value: totalPitches,      tileBg: '#fff7ed', iconBg: '#fed7aa', iconColor: '#ea580c', Icon: Users,        filterKey: 'pitches' },
            ].map(({ label, value, tileBg, iconBg, iconColor, Icon, filterKey }) => {
              const isActive = activeFilter === filterKey
              return (
                <button
                  key={label}
                  onClick={() => setActiveFilter(filterKey)}
                  style={{ backgroundColor: tileBg, borderRadius: 16, padding: 16, display: 'flex', alignItems: 'center', gap: 12, border: isActive ? `2px solid ${iconColor}` : '2px solid transparent', cursor: 'pointer', textAlign: 'left', transition: 'border-color 0.15s, box-shadow 0.15s', boxShadow: isActive ? `0 0 0 3px ${iconColor}22` : 'none' }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={20} style={{ color: iconColor }} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 24, fontWeight: 900, color: '#0f0523', lineHeight: 1, marginBottom: 3 }}>{value}</p>
                    <p style={{ fontSize: 12, color: 'rgba(15,5,35,0.5)', lineHeight: 1.3 }}>{label}</p>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Search only */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, backgroundColor: '#fff', border: '1.5px solid #e9d5ff', borderRadius: 12, padding: '10px 14px', boxShadow: '0 1px 4px rgba(124,58,237,0.06)' }}>
              <Search size={15} style={{ color: 'rgba(15,5,35,0.3)', flexShrink: 0 }} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search campaigns…"
                style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', fontSize: 14, color: '#0f0523' }}
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} style={{ color: 'rgba(15,5,35,0.3)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 1, flexShrink: 0 }}>✕</button>
              )}
            </div>
          </div>

          {/* No campaigns at all */}
          {campaigns.length === 0 && (
            <div style={{ backgroundColor: D_CARD, border: `1px solid ${D_BORDER}`, borderRadius: 16, padding: '48px 24px', textAlign: 'center' }}>
              <div style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: 'rgba(124,58,237,0.12)', border: '1px solid rgba(124,58,237,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
                <Megaphone size={24} style={{ color: '#c084fc' }} />
              </div>
              <p style={{ fontWeight: 900, fontSize: 16, color: D_TEXT, marginBottom: 8 }}>No campaigns yet</p>
              <p style={{ fontSize: 13, color: D_MUTED, marginBottom: 24, lineHeight: 1.65 }}>
                Post a campaign and creators on Brandior<br />will discover it and pitch directly.
              </p>
              <button
                onClick={() => navigate('/brand/post-campaign')}
                style={{ backgroundColor: purple, color: '#fff', fontWeight: 700, fontSize: 14, padding: '10px 20px', borderRadius: 12, border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Plus size={16} /> Post a Campaign
              </button>
              <p style={{ fontSize: 13, color: D_MUTED, marginTop: 20 }}>
                Or{' '}
                <button
                  onClick={() => navigate('/brand/find-creators')}
                  style={{ background: 'none', border: 'none', padding: 0, color: '#c084fc', fontWeight: 700, fontSize: 13, textDecoration: 'underline', cursor: 'pointer' }}>
                  find a creator to hire now
                </button>
                .
              </p>
            </div>
          )}

          {/* Empty filtered state */}
          {campaigns.length > 0 && filtered.length === 0 && (
            <div style={{ backgroundColor: D_CARD, border: `1px solid ${D_BORDER}`, borderRadius: 16, padding: '36px 24px', textAlign: 'center' }}>
              <p style={{ fontWeight: 900, fontSize: 16, color: D_TEXT, marginBottom: 8 }}>No campaigns found</p>
              <p style={{ fontSize: 13, color: D_MUTED, marginBottom: 16 }}>
                {searchQuery ? 'No campaigns match your search.' : 'No campaigns in this filter.'}
              </p>
              <button
                onClick={() => { setActiveFilter('all'); setSearchQuery('') }}
                style={{ color: '#c084fc', background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>
                Clear filters
              </button>
            </div>
          )}

          {/* Campaign cards */}
          {filtered.length > 0 && (
            <div>
              {filtered.map(c => {
                const appCount   = c.applications?.[0]?.count ?? 0
                const isOpen     = c.status === 'open'
                const isExpanded = expandedId === c.id

                return (
                  <div key={c.id} style={{ backgroundColor: D_CARD, border: `1px solid ${isExpanded ? 'rgba(124,58,237,0.4)' : D_BORDER}`, borderRadius: 16, overflow: 'hidden', marginBottom: 10, transition: 'border-color 0.15s' }}>

                    {/* Card row — click to expand */}
                    <button
                      onClick={() => toggleExpand(c)}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: 16, textAlign: 'left', background: 'transparent', border: 'none', cursor: 'pointer', transition: 'background 0.1s' }}
                      onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(240,238,255,0.02)' }}
                      onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent' }}>

                      {/* Icon */}
                      <div style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(124,58,237,0.12)', border: '1px solid rgba(124,58,237,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Megaphone size={16} style={{ color: '#c084fc' }} />
                      </div>

                      {/* Campaign info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 5 }}>
                          <span style={{ fontWeight: 700, color: D_TEXT, fontSize: 15, minWidth: 0, overflowWrap: 'anywhere' }}>{c.campaign_name}</span>
                          <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20, backgroundColor: isOpen ? 'rgba(34,197,94,0.1)' : 'rgba(240,238,255,0.06)', color: isOpen ? '#4ade80' : D_MUTED, border: `1px solid ${isOpen ? 'rgba(34,197,94,0.2)' : 'rgba(240,238,255,0.08)'}` }}>
                            {isOpen ? 'Open' : 'Closed'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 3, fontSize: 12, color: D_MUTED }}>
                          {c.collab_type && <span>{c.collab_type}</span>}
                          {c.budget > 0 && <span style={{ color: '#c084fc', fontWeight: 600 }}>₦{Number(c.budget).toLocaleString()}</span>}
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Users size={11} /> {appCount} applicant{appCount !== 1 ? 's' : ''}
                          </span>
                          {c.timeline && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Clock size={11} /> {c.timeline}</span>}
                        </div>
                      </div>

                      {/* Right: timestamp + chevron */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span className="hidden sm:block" style={{ fontSize: 11, color: D_DIM }}>{timeAgo(c.created_at)}</span>
                        <div style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: isExpanded ? 'rgba(124,58,237,0.2)' : 'rgba(240,238,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {isExpanded
                            ? <ChevronUp size={14} style={{ color: '#c084fc' }} />
                            : <ChevronDown size={14} style={{ color: D_MUTED }} />
                          }
                        </div>
                      </div>
                    </button>

                    {/* Expanded panel */}
                    {isExpanded && (
                      <div style={{ borderTop: `1px solid ${D_BORDER}`, padding: '14px 16px 16px' }}>

                        {/* Panel header */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                          <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: D_DIM }}>
                            Applicants ({loadingApps ? '…' : expandedApps.length})
                          </p>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <button
                              onClick={e => toggleStatus(e, c)}
                              disabled={toggling === c.id}
                              style={{ fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 8, backgroundColor: 'transparent', border: `1px solid ${D_BORDER}`, color: D_MUTED, cursor: 'pointer', opacity: toggling === c.id ? 0.4 : 1 }}>
                              {toggling === c.id ? '…' : isOpen ? 'Close' : 'Reopen'}
                            </button>
                            <button
                              onClick={e => { e.stopPropagation(); setDeleting(c) }}
                              aria-label={`Delete ${c.campaign_name}`}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 8, backgroundColor: 'transparent', border: '1px solid rgba(248,113,113,0.3)', color: '#f87171', cursor: 'pointer' }}>
                              <Trash2 size={11} /> Delete
                            </button>
                            <button
                              onClick={e => { e.stopPropagation(); navigate(`/brand/my-campaigns/${c.id}/pitches`) }}
                              style={{ fontSize: 11, fontWeight: 700, color: '#c084fc', background: 'none', border: 'none', cursor: 'pointer' }}>
                              View all pitches →
                            </button>
                          </div>
                        </div>

                        {/* Applicant rows */}
                        {loadingApps ? (
                          <div className="flex items-center justify-center gap-2" style={{ padding: '16px 0', fontSize: 13, color: D_MUTED }}>
                            <Loader2 size={15} className="animate-spin" /> Loading applicants…
                          </div>
                        ) : expandedApps.length === 0 ? (
                          <p style={{ fontSize: 13, color: D_DIM, textAlign: 'center', padding: '16px 0' }}>No applications yet</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {expandedApps.map(app => {
                              const cr = app.creator || {}
                              const isHired = app.status === 'accepted'
                              const tierInfo = getCreatorTier(cr.tier)   // null = no tier yet
                              return (
                                <div key={app.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '10px 12px', borderRadius: 12, backgroundColor: 'rgba(240,238,255,0.03)', border: '1px solid rgba(240,238,255,0.07)' }}>
                                  {creatorAvatar(cr)
                                    ? <img src={creatorAvatar(cr)} alt={cr.full_name} style={{ width: 36, height: 36, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
                                    : <div style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: darkPurple, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontWeight: 700, fontSize: 14, color: '#fff' }}>
                                        {(cr.full_name || '?')[0]}
                                      </div>
                                  }
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <Link to={creatorPath({ ...cr, id: cr.id || app.creator_id })} style={{ fontSize: 13, fontWeight: 700, color: D_TEXT, marginBottom: 3, display: 'block' }}>{cr.full_name || 'Creator'}</Link>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                      {cr.niches?.[0] && <span style={{ fontSize: 11, color: D_MUTED }}>{cr.niches[0]}</span>}
                                      {tierInfo && (
                                        <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 20, backgroundColor: tierInfo.color + '1a', color: tierInfo.color }}>
                                          {tierInfo.label}
                                        </span>
                                      )}
                                    </div>
                                    {app.pitch?.trim() && (
                                      <p style={{ fontSize: 12, color: D_MUTED, marginTop: 4, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                        "{app.pitch.trim()}"
                                      </p>
                                    )}
                                    <Link to={`/brand/my-campaigns/${c.id}/pitches`} style={{ fontSize: 11, fontWeight: 700, color: '#c084fc', marginTop: 3, display: 'inline-block' }}>
                                      View pitch →
                                    </Link>
                                    <Link to={`/brand-dashboard?tab=messages&to=${cr.id || app.creator_id}&campaign=${c.id}`} style={{ fontSize: 11, fontWeight: 700, color: D_MUTED, marginTop: 3, marginLeft: 14, display: 'inline-block' }}>
                                      Message
                                    </Link>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                    {app.rate > 0 && <span style={{ fontSize: 13, fontWeight: 700, color: '#4ade80' }}>₦{Number(app.rate).toLocaleString()}</span>}
                                    {isHired ? (
                                      <span style={{ fontSize: 11, fontWeight: 700, padding: '5px 10px', borderRadius: 10, backgroundColor: 'rgba(34,197,94,0.1)', color: '#4ade80', border: '1px solid rgba(34,197,94,0.2)' }}>
                                        ✓ Hired
                                      </span>
                                    ) : (
                                      <button
                                        onClick={() => { setHireTarget({ app, creatorName: cr.full_name || 'Creator', campaign: c }); setHireAmount(app.rate ? String(app.rate) : ''); setHireDeadline(''); setHireNote(''); setHireError('') }}
                                        style={{ fontSize: 12, fontWeight: 700, padding: '5px 12px', borderRadius: 10, backgroundColor: purple, color: '#fff', border: 'none', cursor: 'pointer' }}>
                                        Hire
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Hire modal */}
      {hireTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          style={{ backgroundColor: 'rgba(0,0,0,0.75)' }}
          onClick={() => !hiring && setHireTarget(null)}>
          <div
            className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-6 pb-10 sm:pb-6"
            style={{ backgroundColor: '#1a1a2e', border: '1px solid rgba(124,58,237,0.3)' }}
            onClick={e => e.stopPropagation()}>
            <div className="w-9 h-1 rounded-full mx-auto mb-5" style={{ backgroundColor: 'rgba(240,238,255,0.15)' }} />
            <h3 style={{ fontSize: 18, fontWeight: 900, color: D_TEXT, marginBottom: 4 }}>Hire {hireTarget.creatorName}</h3>
            <p style={{ fontSize: 13, color: D_MUTED, marginBottom: 20 }}>{hireTarget.campaign?.campaign_name}</p>

            <label style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6, color: D_MUTED }}>
              Creator's rate
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderRadius: 12, padding: '12px 16px', marginBottom: 8, border: '1.5px solid rgba(124,58,237,0.3)', backgroundColor: '#111120' }}>
              <span style={{ fontWeight: 900, fontSize: 16, color: D_TEXT }}>₦</span>
              <input
                type="text" readOnly
                value={hireAmount ? Number(hireAmount).toLocaleString() : ''}
                style={{ flex: 1, fontSize: 14, background: 'transparent', outline: 'none', border: 'none', fontWeight: 600, color: D_TEXT }}
              />
            </div>
            <p style={{ fontSize: 12, color: D_MUTED, margin: '0 0 16px' }}>This is the rate {hireTarget.creatorName} applied with. You can only hire at their rate for now — a way to agree a different price is coming soon.</p>

            <label style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6, color: D_MUTED }}>Deadline</label>
            <input
              type="text" value={hireDeadline} onChange={e => setHireDeadline(e.target.value)}
              placeholder="e.g. 30 Jul 2026"
              style={{ width: '100%', borderRadius: 12, padding: '12px 16px', fontSize: 14, outline: 'none', marginBottom: 16, border: '1.5px solid rgba(124,58,237,0.25)', backgroundColor: '#111120', color: D_TEXT, boxSizing: 'border-box' }}
            />

            <label style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6, color: D_MUTED }}>
              Note to creator <span style={{ fontWeight: 500, color: D_DIM }}>(optional)</span>
            </label>
            <textarea
              value={hireNote} onChange={e => setHireNote(e.target.value)} rows={3}
              placeholder="Extra instructions or context for the creator…"
              style={{ width: '100%', borderRadius: 12, padding: '12px 16px', fontSize: 14, outline: 'none', resize: 'none', marginBottom: 16, border: '1.5px solid rgba(124,58,237,0.25)', backgroundColor: '#111120', color: D_TEXT, boxSizing: 'border-box' }}
            />

            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, borderRadius: 12, padding: 12, marginBottom: 16, backgroundColor: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.2)' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: '#10b981', flexShrink: 0, marginTop: 5 }} />
              <p style={{ fontSize: 12, color: '#10b981', margin: 0 }}>Payment is held in escrow. Funds are released only when you approve the creator's delivery.</p>
            </div>

            {hireError && (
              <div style={{ borderRadius: 12, padding: '12px 16px', marginBottom: 16, fontSize: 13, fontWeight: 600, backgroundColor: 'rgba(220,38,38,0.1)', color: '#fca5a5', border: '1px solid rgba(220,38,38,0.2)' }}>
                {hireError}
              </div>
            )}

            <button
              onClick={handleHire} disabled={hiring || !hireAmount}
              style={{ width: '100%', padding: 14, borderRadius: 12, fontWeight: 700, color: '#fff', fontSize: 14, marginBottom: 8, border: 'none', cursor: hiring || !hireAmount ? 'not-allowed' : 'pointer', opacity: hiring || !hireAmount ? 0.4 : 1, backgroundColor: purple }}>
              {hiring ? 'Creating offer…' : hireAmount ? `Proceed to Payment · ₦${Number(hireAmount).toLocaleString()}` : 'This creator didn\u2019t set a rate'}
            </button>
            <button
              onClick={() => setHireTarget(null)} disabled={hiring}
              style={{ width: '100%', padding: 8, fontSize: 13, fontWeight: 600, color: D_MUTED, background: 'none', border: 'none', cursor: 'pointer', opacity: hiring ? 0.4 : 1 }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {deleting && (
        <DeleteCampaignModal
          campaign={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={c => {
            setCampaigns(prev => prev.filter(x => x.id !== c.id))
            if (expandedId === c.id) { setExpandedId(null); setExpandedApps([]) }
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}

// ── Campaign Detail ───────────────────────────────────────────────────────────
function CampaignDetail({ id }) {
  const navigate = useNavigate()
  const [campaign, setCampaign] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(false)
  const [appCount, setAppCount] = useState(0)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase
        .from('public_jobs')
        .select('*, applications:job_applications(count), hires:job_applications(status)')
        .eq('id', id)
        .maybeSingle()
      if (data && data.status !== 'deleted') {
        setCampaign(data)
        setAppCount(data.applications?.[0]?.count ?? 0)
      }
      setLoading(false)
    })()
  }, [id])

  async function toggleStatus() {
    if (!campaign) return
    setToggling(true)
    const newStatus = campaign.status === 'open' ? 'closed' : 'open'
    await supabase.from('public_jobs').update({ status: newStatus }).eq('id', campaign.id)
    setCampaign(prev => ({ ...prev, status: newStatus }))
    setToggling(false)
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>

  if (!campaign) return (
    <div className="max-w-2xl mx-auto text-center py-20">
      <p className="font-semibold mb-4" style={{ color: 'rgba(15,0,32,0.5)' }}>Campaign not found.</p>
      <button onClick={() => navigate('/brand/my-campaigns')}
        className="text-sm font-bold" style={{ color: purple, background: 'none', border: 'none', cursor: 'pointer' }}>
        ← Back to My Campaigns
      </button>
    </div>
  )

  return (
    <div className="max-w-2xl mx-auto space-y-4">

      {/* Campaign header card */}
      <div className="rounded-2xl p-5 sm:p-6" style={{ background: 'linear-gradient(135deg, #1a0035, #3d0080)', border: '1px solid rgba(196,181,253,0.2)' }}>
        <div className="flex items-start justify-between gap-3 mb-1">
          <p className="text-xs font-bold uppercase tracking-widest" style={{ color: '#c084fc' }}>
            {[campaign.niche, campaign.collab_type].filter(Boolean).join(' · ')}
          </p>
          <span className="text-[11px] font-bold px-3 py-1 rounded-full flex-shrink-0"
            style={{ backgroundColor: campaign.status === 'open' ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.1)', color: campaign.status === 'open' ? '#86efac' : 'rgba(255,255,255,0.5)' }}>
            {campaign.status === 'open' ? 'Open' : 'Closed'}
          </span>
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-white mt-1 mb-3">{campaign.campaign_name}</h2>
        <div className="flex flex-wrap gap-4 text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>
          <span className="font-bold" style={{ color: '#c084fc' }}>₦{Number(campaign.budget).toLocaleString()}</span>
          <span>{campaign.timeline}</span>
          <span style={{ color: 'rgba(255,255,255,0.3)' }}>Posted {timeAgo(campaign.created_at)}</span>
        </div>
        <div className="flex items-center gap-2 mt-3 py-2 px-3 rounded-xl"
          style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
          <Users className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.5)' }} />
          <span className="text-sm font-black text-white">{appCount} {appCount === 1 ? 'pitch' : 'pitches'}</span>
        </div>
      </div>

      {/* Brief card */}
      {campaign.brief && (
        <div className="rounded-2xl p-5 sm:p-6" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.05)' }}>
          <p className="text-[10px] font-black uppercase tracking-widest mb-3" style={{ color: 'rgba(124,58,237,0.5)' }}>Campaign Brief</p>
          <p className="text-sm leading-relaxed" style={{ color: 'rgba(15,0,32,0.7)', whiteSpace: 'pre-wrap' }}>{campaign.brief}</p>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        <button
          onClick={() => navigate(`/brand/my-campaigns/${id}/pitches`)}
          className="flex-1 py-3 rounded-xl text-sm font-bold text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: purple }}>
          View Pitches ({appCount})
        </button>
        <button onClick={toggleStatus} disabled={toggling}
          className="px-5 py-3 rounded-xl text-sm font-semibold border transition-all disabled:opacity-40"
          style={{ borderColor: '#e9d5ff', color: purple, backgroundColor: '#fff' }}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(124,58,237,0.04)'}
          onMouseLeave={e => e.currentTarget.style.backgroundColor = '#fff'}>
          {toggling ? '…' : campaign.status === 'open' ? 'Close Campaign' : 'Reopen Campaign'}
        </button>
      </div>
      <button onClick={() => setDeleting(true)}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-colors"
        style={{ color: '#dc2626', backgroundColor: 'transparent', border: '1px solid #fecaca' }}
        onMouseEnter={e => e.currentTarget.style.backgroundColor = '#fef2f2'}
        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
        <Trash2 className="w-4 h-4" /> {campaignHasHire(campaign) ? 'Remove Listing' : 'Delete Campaign'}
      </button>

      {deleting && (
        <DeleteCampaignModal
          campaign={campaign}
          onClose={() => setDeleting(false)}
          onDeleted={() => navigate('/brand/my-campaigns', { replace: true })}
        />
      )}
    </div>
  )
}

const PIPELINE_FILTERS = [
  { key: 'All',         label: 'All' },
  { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'interview',   label: 'In Discussion' },
  { key: 'accepted',    label: 'Hired' },
  { key: 'rejected',    label: 'Declined' },
]
const APP_STATUS_COLOR = {
  pending:       '#6366f1',
  shortlisted:   '#FA8112',
  interview:     '#38bdf8',
  accepted:      '#22c55e',
  rejected:      '#ef4444',
}
const APP_STATUS_LABEL = {
  pending:       'New',
  shortlisted:   'Shortlisted',
  interview:     'In Discussion',
  accepted:      'Hired',
  rejected:      'Declined',
}

// ── Pitches ───────────────────────────────────────────────────────────────────
function CampaignPitches({ id }) {
  const navigate = useNavigate()
  const [campaign, setCampaign]           = useState(null)
  const [applicants, setApplicants]       = useState([])
  const [loading, setLoading]             = useState(true)
  const [activeFilter, setActiveFilter]   = useState('All')
  const [hireTarget, setHireTarget]       = useState(null)
  const [hireAmount, setHireAmount]       = useState('')
  const [hireDeadline, setHireDeadline]   = useState('')
  const [hireNote, setHireNote]           = useState('')
  const [hiring, setHiring]               = useState(false)
  const [hireError, setHireError]         = useState('')
  // Shortlist = the brand's private, brand-wide saved creators (brand_saved_creators) — not a
  // per-campaign application status, never visible to the creator, never changes job_applications.
  const { toggle: toggleSaved, isFav: isSaved } = useFavorites()

  useEffect(() => {
    ;(async () => {
      const [{ data: job }, { data: apps }] = await Promise.all([
        supabase.from('public_jobs').select('id, campaign_name, niche, collab_type, budget, status').eq('id', id).maybeSingle(),
        supabase.from('job_applications')
          .select('*')
          .eq('job_id', id)
          .order('created_at', { ascending: false }),
      ])
      setCampaign(job)
      setApplicants(await withCreators(apps))
      setLoading(false)
    })()
  }, [id])

  async function updateAppStatus(app, dbStatus) {
    setApplicants(prev => prev.map(a => a.id === app.id ? { ...a, status: dbStatus } : a))
    await supabase.from('job_applications').update({ status: dbStatus }).eq('id', app.id)
  }

  async function handleHire() {
    if (!hireTarget || !hireAmount || hiring) return
    setHiring(true)
    setHireError('')
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not signed in')
      const amount = parseInt(hireAmount.replace(/[^0-9]/g, ''), 10)
      if (!amount) throw new Error('Enter a valid offer amount')

      const { data, error } = await supabase.functions.invoke('collab-hire', {
        body: {
          job_id:         id,
          application_id: hireTarget.app.id,
          content_type:   campaign?.collab_type || 'Content',
          total_amount:   amount,
          brief: {
            collabTitle:  campaign?.campaign_name || 'Collab',
            deadline:     hireDeadline || undefined,
            instructions: hireNote.trim() || undefined,
            brandName:    user?.user_metadata?.company_name || user?.user_metadata?.full_name || 'Brand',
            budget:       `₦${amount.toLocaleString()}`,
          },
        },
      })
      if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? 'Could not create offer')

      await updateAppStatus(hireTarget.app, 'accepted')
      setHireTarget(null)
      navigate(`/brand-dashboard?newOrder=${data.collab_id}`)
    } catch (err) {
      setHireError(err.message || 'Could not hire creator. Please try again.')
    } finally {
      setHiring(false)
    }
  }

  // "Shortlisted" = creators this brand has saved (any campaign); other filters are application statuses
  const matchesFilter = (a, key) => key === 'shortlisted' ? isSaved(a.creator_id) : a.status === key
  const pipelineCounts = PIPELINE_FILTERS.reduce((acc, f) => {
    acc[f.key] = f.key === 'All'
      ? applicants.length
      : applicants.filter(a => matchesFilter(a, f.key)).length
    return acc
  }, {})

  const filtered = activeFilter === 'All'
    ? applicants
    : applicants.filter(a => matchesFilter(a, activeFilter))

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>

  return (
    <div className="max-w-2xl mx-auto">

      {/* Mini campaign context */}
      {campaign && (
        <div className="rounded-2xl p-4 mb-5 flex items-center justify-between gap-3"
          style={{ background: 'linear-gradient(135deg, #1a0035, #3d0080)', border: '1px solid rgba(196,181,253,0.2)' }}>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest mb-0.5" style={{ color: '#c084fc' }}>
              {[campaign.niche, campaign.collab_type].filter(Boolean).join(' · ')}
            </p>
            <h2 className="text-base font-black text-white leading-snug">{campaign.campaign_name}</h2>
            <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.45)' }}>₦{Number(campaign.budget).toLocaleString()}</p>
          </div>
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full flex-shrink-0"
            style={{ backgroundColor: campaign.status === 'open' ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.1)', color: campaign.status === 'open' ? '#86efac' : 'rgba(255,255,255,0.5)' }}>
            {campaign.status === 'open' ? 'Open' : 'Closed'}
          </span>
        </div>
      )}

      {/* Pipeline filter tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 mb-5" style={{ scrollbarWidth: 'none' }}>
        {PIPELINE_FILTERS.map(f => {
          const active = activeFilter === f.key
          const count  = pipelineCounts[f.key] ?? 0
          const col    = APP_STATUS_COLOR[f.key] ?? purple
          return (
            <button key={f.key}
              onClick={() => setActiveFilter(f.key)}
              className="flex-shrink-0 flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl transition-all"
              style={active
                ? { backgroundColor: col + '18', color: col, border: `1.5px solid ${col}` }
                : { backgroundColor: '#fff', color: 'rgba(15,0,32,0.5)', border: '1.5px solid #e9d5ff' }}>
              {f.label}
              {count > 0 && (
                <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full"
                  style={{ backgroundColor: active ? col + '30' : '#f3eeff', color: active ? col : purple }}>
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <p className="font-black text-sm mb-4" style={{ color: 'rgba(15,0,32,0.4)' }}>
        {filtered.length} pitch{filtered.length !== 1 ? 'es' : ''}{activeFilter !== 'All' ? ` · ${PIPELINE_FILTERS.find(f => f.key === activeFilter)?.label}` : ''}
      </p>

      {/* Empty state */}
      {filtered.length === 0 && (
        <div className="text-center py-16">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4"
            style={{ backgroundColor: 'rgba(124,58,237,0.07)', border: '1px solid #e9d5ff' }}>
            <Users className="w-6 h-6" style={{ color: purple }} />
          </div>
          <p className="font-black mb-1" style={{ color: '#0e0020' }}>
            {activeFilter === 'All' ? 'No pitches yet' : `No ${PIPELINE_FILTERS.find(f => f.key === activeFilter)?.label.toLowerCase()} pitches`}
          </p>
          <p className="text-sm" style={{ color: 'rgba(15,0,32,0.5)' }}>
            {activeFilter === 'All' ? 'Your campaign is live and visible to creators.' : 'Adjust the filter to see other pitches.'}
          </p>
        </div>
      )}

      {/* Pitch cards */}
      {filtered.length > 0 && (
        <div className="space-y-4">
          {filtered.map(app => {
            const c = app.creator || {}
            const tierInfo = getCreatorTier(c.tier)   // null = no tier yet
            const sc = APP_STATUS_COLOR[app.status] ?? '#6366f1'
            const sl = APP_STATUS_LABEL[app.status] ?? 'New'
            const isShortlisted = isSaved(app.creator_id)
            const isHired = app.status === 'accepted'
            return (
              <div key={app.id} className="rounded-2xl p-5" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.05)' }}>
                {/* Creator identity */}
                <div className="flex items-start gap-3 mb-3">
                  {creatorAvatar(c)
                    ? <img src={creatorAvatar(c)} alt={c.full_name} className="w-11 h-11 rounded-xl object-cover flex-shrink-0" />
                    : <div className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-white text-sm flex-shrink-0" style={{ backgroundColor: darkPurple }}>
                        {(c.full_name || '?')[0]}
                      </div>}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-bold text-sm" style={{ color: '#0e0020' }}>{c.full_name || 'Creator'}</span>
                      {tierInfo && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: tierInfo.color + '1a', color: tierInfo.color }}>
                          {tierInfo.label}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs" style={{ color: 'rgba(15,0,32,0.45)' }}>
                      {c.niches?.length > 0 && <span>{c.niches[0]}</span>}
                      {c.avg_rating > 0 && <span>★ {c.avg_rating}</span>}
                      {app.rate > 0 && <span style={{ color: '#16a34a', fontWeight: 700 }}>₦{Number(app.rate).toLocaleString()}</span>}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1"
                      style={{ backgroundColor: sc + '18', color: sc }}>
                      <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: sc }} />
                      {sl}
                    </span>
                    <span className="text-[10px]" style={{ color: 'rgba(15,0,32,0.35)' }}>{timeAgo(app.created_at)}</span>
                  </div>
                </div>

                {/* Pitch text */}
                {app.pitch?.trim() ? (
                  <p className="text-sm leading-relaxed mb-4 whitespace-pre-line"
                    style={{ color: 'rgba(15,0,32,0.65)', backgroundColor: 'rgba(124,58,237,0.04)', borderRadius: '0.625rem', padding: '0.625rem 0.875rem' }}>
                    "{app.pitch.trim()}"
                  </p>
                ) : (
                  <p className="text-xs mb-4 italic" style={{ color: 'rgba(15,0,32,0.35)' }}>No pitch message — this creator only sent their rate.</p>
                )}

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {!isHired && (
                    <button
                      onClick={() => toggleSaved({ id: app.creator_id })}
                      className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl transition-all"
                      style={isShortlisted
                        ? { backgroundColor: '#FA811210', color: '#FA8112', border: '1.5px solid #FA811240' }
                        : { backgroundColor: '#fff', color: 'rgba(15,0,32,0.5)', border: '1.5px solid #e9d5ff' }}>
                      {isShortlisted ? '★ Shortlisted' : '☆ Shortlist'}
                    </button>
                  )}

                  <Link to={creatorPath({ ...c, id: c.id || app.creator_id })}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl transition-opacity hover:opacity-80"
                    style={{ backgroundColor: '#f3eeff', color: darkPurple }}>
                    Profile <ArrowUpRight className="w-3 h-3" />
                  </Link>

                  <Link to={`/brand-dashboard?tab=messages&to=${c.id || app.creator_id}&campaign=${id}`}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl transition-opacity hover:opacity-80"
                    style={{ backgroundColor: '#fff', color: darkPurple, border: '1.5px solid #e9d5ff' }}>
                    Message
                  </Link>

                  {!isHired && (
                    <button
                      onClick={() => { setHireTarget({ app, creatorName: c.full_name || 'Creator' }); setHireAmount(app.rate ? String(app.rate) : ''); setHireError('') }}
                      className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl text-white ml-auto transition-opacity hover:opacity-90"
                      style={{ backgroundColor: '#22c55e' }}>
                      Hire →
                    </button>
                  )}

                  {isHired && (
                    <span className="ml-auto text-xs font-bold px-3 py-2 rounded-xl"
                      style={{ backgroundColor: '#dcfce7', color: '#16a34a' }}>
                      ✓ Hired
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Hire modal */}
      {hireTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
          onClick={() => !hiring && setHireTarget(null)}>
          <div
            className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-6 pb-10 sm:pb-6"
            style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff' }}
            onClick={e => e.stopPropagation()}>
            <div className="w-9 h-1 rounded-full mx-auto mb-5" style={{ backgroundColor: '#e9d5ff' }} />
            <h3 className="text-lg font-black mb-1" style={{ color: '#0e0020' }}>Hire {hireTarget.creatorName}</h3>
            <p className="text-sm mb-5" style={{ color: 'rgba(15,0,32,0.45)' }}>{campaign?.campaign_name}</p>

            <label className="text-xs font-bold uppercase tracking-wider block mb-1.5" style={{ color: 'rgba(15,0,32,0.4)' }}>
              Creator's rate
            </label>
            <div className="flex items-center gap-2 rounded-xl px-4 py-3 mb-2 transition-all"
              style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#faf9ff' }}>
              <span className="font-black text-base" style={{ color: '#0e0020' }}>₦</span>
              <input
                type="text" readOnly
                value={hireAmount ? Number(hireAmount).toLocaleString() : ''}
                className="flex-1 text-sm bg-transparent outline-none font-semibold"
                style={{ color: '#0e0020' }}
              />
            </div>
            <p className="text-xs mb-4" style={{ color: 'rgba(15,0,32,0.5)' }}>This is the rate {hireTarget.creatorName} applied with. You can only hire at their rate for now — a way to agree a different price is coming soon.</p>

            <label className="text-xs font-bold uppercase tracking-wider block mb-1.5" style={{ color: 'rgba(15,0,32,0.4)' }}>Deadline</label>
            <input
              type="text" value={hireDeadline} onChange={e => setHireDeadline(e.target.value)}
              placeholder="e.g. 30 Jul 2026"
              className="w-full rounded-xl px-4 py-3 text-sm outline-none mb-4 transition-all"
              style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#faf9ff', color: '#0e0020' }}
            />

            <label className="text-xs font-bold uppercase tracking-wider block mb-1.5" style={{ color: 'rgba(15,0,32,0.4)' }}>
              Note to creator <span style={{ color: 'rgba(15,0,32,0.3)', fontWeight: 500 }}>(optional)</span>
            </label>
            <textarea
              value={hireNote} onChange={e => setHireNote(e.target.value)} rows={3}
              placeholder="Extra instructions or context for the creator…"
              className="w-full rounded-xl px-4 py-3 text-sm outline-none resize-none mb-4 transition-all"
              style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#faf9ff', color: '#0e0020' }}
            />

            <div className="flex items-start gap-2.5 rounded-xl p-3 mb-4"
              style={{ backgroundColor: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.2)' }}>
              <span className="w-2 h-2 rounded-full bg-green-500 mt-1.5 flex-shrink-0" />
              <p className="text-xs" style={{ color: '#10b981' }}>Payment is held in escrow. Funds are released only when you approve the creator's delivery.</p>
            </div>

            {hireError && (
              <div className="rounded-xl px-4 py-3 mb-4 text-sm font-semibold"
                style={{ backgroundColor: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }}>
                {hireError}
              </div>
            )}

            <button
              onClick={handleHire} disabled={hiring || !hireAmount}
              className="w-full py-3.5 rounded-xl font-bold text-white text-sm mb-2 transition-opacity disabled:opacity-40 hover:opacity-90"
              style={{ backgroundColor: purple }}>
              {hiring ? 'Creating offer…' : hireAmount ? `Proceed to Payment · ₦${Number(hireAmount).toLocaleString()}` : 'This creator didn\u2019t set a rate'}
            </button>
            <button
              onClick={() => setHireTarget(null)} disabled={hiring}
              className="w-full py-2 text-sm font-semibold disabled:opacity-40 transition-opacity hover:opacity-70"
              style={{ color: 'rgba(15,0,32,0.4)', background: 'none', border: 'none', cursor: 'pointer' }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Page shell ────────────────────────────────────────────────────────────────
export default function BrandCampaignsPage() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const isPitches = id && location.pathname.endsWith('/pitches')

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#f3eeff' }}>
      <Navbar forceRole="brand" />

      <main className="max-w-screen-xl mx-auto px-4 sm:px-6 pb-24" style={{ paddingTop: 80 }}>

        {/* Breadcrumbs for detail / pitches views */}
        {id && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, fontSize: 13 }}>
            <button onClick={() => navigate('/brand/my-campaigns')} style={{ color: purple, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
              My Campaigns
            </button>
            <ChevronRight size={12} style={{ color: 'rgba(124,58,237,0.3)', flexShrink: 0 }} />
            <button onClick={() => navigate(`/brand/my-campaigns/${id}`)} style={{ color: isPitches ? purple : 'rgba(15,0,32,0.7)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
              Campaign
            </button>
            {isPitches && (
              <>
                <ChevronRight size={12} style={{ color: 'rgba(124,58,237,0.3)', flexShrink: 0 }} />
                <span style={{ color: 'rgba(15,0,32,0.7)', fontWeight: 600 }}>Pitches</span>
              </>
            )}
          </div>
        )}

        {!id && <CampaignList />}
        {id && !isPitches && <CampaignDetail id={id} />}
        {id && isPitches && <CampaignPitches id={id} />}
      </main>
      <BrandBottomNav active="my-campaigns" />
    </div>
  )
}
