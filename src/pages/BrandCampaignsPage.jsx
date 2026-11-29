import { useState, useEffect } from 'react'
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import {
  ChevronLeft, ChevronDown, ChevronUp, ChevronRight,
  Megaphone, Users, ArrowUpRight, Plus, Calendar, DollarSign,
  Search, Loader2, Clock, CheckCircle2, X,
  LayoutDashboard, ShoppingBag, ArrowLeftRight, LogOut, Menu,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

const darkPurple = '#4c1d95'
const purple     = '#7c3aed'
const pink       = '#F72585'

// Dark dashboard palette
const D_BG      = '#0a0a14'
const D_SIDE    = '#111120'
const D_CARD    = '#17172a'
const D_BORDER  = 'rgba(124,58,237,0.15)'
const D_TEXT    = '#f0eeff'
const D_MUTED   = 'rgba(240,238,255,0.4)'
const D_DIM     = 'rgba(240,238,255,0.2)'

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

// ── Campaign List ─────────────────────────────────────────────────────────────
function CampaignList() {
  const navigate = useNavigate()

  // Core data
  const [campaigns, setCampaigns] = useState([])
  const [loading,   setLoading]   = useState(true)
  const [toggling,  setToggling]  = useState(null)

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
        .select('*, applications:job_applications(count)')
        .eq('brand_id', user.id)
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
    const { data } = await supabase
      .from('job_applications')
      .select('*, creator:profiles!creator_id(id, full_name, avatar_url, username, niches, tier, avg_rating, min_price)')
      .eq('job_id', campaign.id)
      .order('created_at', { ascending: false })
    setExpandedApps(data || [])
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
    if (activeFilter === 'open')   list = list.filter(c => c.status === 'open')
    if (activeFilter === 'closed') list = list.filter(c => c.status !== 'open')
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

      {/* Page header */}
      <div className="flex items-start justify-between" style={{ marginBottom: 24, gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 900, color: D_TEXT, marginBottom: 6, lineHeight: 1.1 }}>
            My <span style={{ color: '#c084fc' }}>Campaigns</span>
          </h1>
          <p style={{ fontSize: 14, color: D_MUTED }}>Post campaigns and review creator applications</p>
        </div>
        <button
          onClick={() => navigate('/brand/post-campaign')}
          style={{ backgroundColor: purple, color: '#fff', fontWeight: 700, fontSize: 14, padding: '10px 18px', borderRadius: 12, border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <Plus size={16} /> New Campaign
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[0, 1, 2].map(i => <CampaignRowSkeleton key={i} />)}
        </div>
      )}

      {!loading && (
        <>
          {/* Stat tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" style={{ marginBottom: 20 }}>
            {[
              { label: 'Total Campaigns', value: campaigns.length, iconBg: 'rgba(124,58,237,0.15)', iconColor: '#c084fc', Icon: Megaphone    },
              { label: 'Open',            value: openCount,         iconBg: 'rgba(34,197,94,0.12)',  iconColor: '#4ade80',  Icon: CheckCircle2 },
              { label: 'Closed',          value: closedCount,       iconBg: 'rgba(240,238,255,0.06)', iconColor: D_MUTED,  Icon: X            },
              { label: 'Total Pitches',   value: totalPitches,      iconBg: 'rgba(251,191,36,0.1)',  iconColor: '#fbbf24',  Icon: Users        },
            ].map(({ label, value, iconBg, iconColor, Icon }) => (
              <div key={label} style={{ backgroundColor: D_CARD, border: `1px solid ${D_BORDER}`, borderRadius: 16, padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 42, height: 42, borderRadius: 10, backgroundColor: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon size={18} style={{ color: iconColor }} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: 22, fontWeight: 900, color: D_TEXT, lineHeight: 1, marginBottom: 4 }}>{value}</p>
                  <p style={{ fontSize: 11, color: D_MUTED, lineHeight: 1.3 }}>{label}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Filter tabs + search */}
          <div className="flex flex-wrap items-center gap-2" style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, backgroundColor: D_CARD, border: `1px solid ${D_BORDER}`, borderRadius: 12, padding: 4, flexShrink: 0 }}>
              {[
                { key: 'all',    label: 'All',    count: campaigns.length },
                { key: 'open',   label: 'Active', count: openCount        },
                { key: 'closed', label: 'Closed', count: closedCount      },
              ].map(f => {
                const active = activeFilter === f.key
                return (
                  <button key={f.key}
                    onClick={() => setActiveFilter(f.key)}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', backgroundColor: active ? purple : 'transparent', color: active ? '#fff' : D_MUTED, fontWeight: active ? 700 : 500, fontSize: 13, transition: 'all 0.15s' }}>
                    {f.label}
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '1px 6px', borderRadius: 20, backgroundColor: active ? 'rgba(255,255,255,0.2)' : 'rgba(240,238,255,0.08)', color: active ? '#fff' : D_DIM }}>
                      {f.count}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="flex-1 min-w-[160px]" style={{ display: 'flex', alignItems: 'center', gap: 8, backgroundColor: D_CARD, border: `1px solid ${D_BORDER}`, borderRadius: 10, padding: '8px 12px' }}>
              <Search size={14} style={{ color: D_DIM, flexShrink: 0 }} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search campaigns…"
                style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', fontSize: 13, color: D_TEXT }}
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} style={{ color: D_DIM, background: 'none', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 1, flexShrink: 0 }}>✕</button>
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
                          <span style={{ fontWeight: 700, color: D_TEXT, fontSize: 15 }}>{c.campaign_name}</span>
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
                              const tierColors = {
                                'fast-rising': { color: '#4ade80', bg: 'rgba(34,197,94,0.1)'   },
                                'next-rated':  { color: '#c084fc', bg: 'rgba(124,58,237,0.1)' },
                                'top-rated':   { color: '#fbbf24', bg: 'rgba(251,191,36,0.1)' },
                              }
                              const tc = tierColors[cr.tier] || tierColors['fast-rising']
                              return (
                                <div key={app.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 12, backgroundColor: 'rgba(240,238,255,0.03)', border: '1px solid rgba(240,238,255,0.07)' }}>
                                  {cr.avatar_url
                                    ? <img src={cr.avatar_url} alt={cr.full_name} style={{ width: 36, height: 36, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
                                    : <div style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: darkPurple, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontWeight: 700, fontSize: 14, color: '#fff' }}>
                                        {(cr.full_name || '?')[0]}
                                      </div>
                                  }
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <p style={{ fontSize: 13, fontWeight: 700, color: D_TEXT, marginBottom: 3 }}>{cr.full_name || 'Creator'}</p>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                      {cr.niches?.[0] && <span style={{ fontSize: 11, color: D_MUTED }}>{cr.niches[0]}</span>}
                                      {cr.tier && (
                                        <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 20, backgroundColor: tc.bg, color: tc.color }}>
                                          {cr.tier.replace('-', ' ')}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                    {app.rate > 0 && <span style={{ fontSize: 13, fontWeight: 700, color: '#4ade80' }}>₦{Number(app.rate).toLocaleString()}</span>}
                                    {isHired ? (
                                      <span style={{ fontSize: 11, fontWeight: 700, padding: '5px 10px', borderRadius: 10, backgroundColor: 'rgba(34,197,94,0.1)', color: '#4ade80', border: '1px solid rgba(34,197,94,0.2)' }}>
                                        ✓ Hired
                                      </span>
                                    ) : (
                                      <button
                                        onClick={() => { setHireTarget({ app, creatorName: cr.full_name || 'Creator', campaign: c }); setHireAmount(c.budget ? String(c.budget) : ''); setHireDeadline(''); setHireNote(''); setHireError('') }}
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
              Offer amount <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderRadius: 12, padding: '12px 16px', marginBottom: 16, border: '1.5px solid rgba(124,58,237,0.3)', backgroundColor: D_SIDE }}>
              <span style={{ fontWeight: 900, fontSize: 16, color: D_TEXT }}>₦</span>
              <input
                type="text" inputMode="numeric"
                value={hireAmount ? Number(hireAmount).toLocaleString() : ''}
                onChange={e => setHireAmount(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="e.g. 150,000"
                style={{ flex: 1, fontSize: 14, background: 'transparent', outline: 'none', border: 'none', fontWeight: 600, color: D_TEXT }}
              />
            </div>

            <label style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6, color: D_MUTED }}>Deadline</label>
            <input
              type="text" value={hireDeadline} onChange={e => setHireDeadline(e.target.value)}
              placeholder="e.g. 30 Jul 2026"
              style={{ width: '100%', borderRadius: 12, padding: '12px 16px', fontSize: 14, outline: 'none', marginBottom: 16, border: '1.5px solid rgba(124,58,237,0.25)', backgroundColor: D_SIDE, color: D_TEXT, boxSizing: 'border-box' }}
            />

            <label style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6, color: D_MUTED }}>
              Note to creator <span style={{ fontWeight: 500, color: D_DIM }}>(optional)</span>
            </label>
            <textarea
              value={hireNote} onChange={e => setHireNote(e.target.value)} rows={3}
              placeholder="Extra instructions or context for the creator…"
              style={{ width: '100%', borderRadius: 12, padding: '12px 16px', fontSize: 14, outline: 'none', resize: 'none', marginBottom: 16, border: '1.5px solid rgba(124,58,237,0.25)', backgroundColor: D_SIDE, color: D_TEXT, boxSizing: 'border-box' }}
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
              {hiring ? 'Creating offer…' : hireAmount ? `Proceed to Payment · ₦${Number(hireAmount).toLocaleString()}` : 'Enter an amount to continue'}
            </button>
            <button
              onClick={() => setHireTarget(null)} disabled={hiring}
              style={{ width: '100%', padding: 8, fontSize: 13, fontWeight: 600, color: D_MUTED, background: 'none', border: 'none', cursor: 'pointer', opacity: hiring ? 0.4 : 1 }}>
              Cancel
            </button>
          </div>
        </div>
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

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase
        .from('public_jobs')
        .select('*, applications:job_applications(count)')
        .eq('id', id)
        .maybeSingle()
      if (data) {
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

  useEffect(() => {
    ;(async () => {
      const [{ data: job }, { data: apps }] = await Promise.all([
        supabase.from('public_jobs').select('id, campaign_name, niche, collab_type, budget, status').eq('id', id).maybeSingle(),
        supabase.from('job_applications')
          .select('*, creator:profiles!creator_id(id, full_name, avatar_url, username, niches, tier, avg_rating, min_price)')
          .eq('job_id', id)
          .order('created_at', { ascending: false }),
      ])
      setCampaign(job)
      setApplicants(apps || [])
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

  const pipelineCounts = PIPELINE_FILTERS.reduce((acc, f) => {
    acc[f.key] = f.key === 'All'
      ? applicants.length
      : applicants.filter(a => a.status === f.key).length
    return acc
  }, {})

  const filtered = activeFilter === 'All'
    ? applicants
    : applicants.filter(a => a.status === activeFilter)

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
            const tierColors = {
              'fast-rising': { bg: '#f0fdf4', color: '#16a34a' },
              'next-rated':  { bg: '#f5f3ff', color: purple },
              'top-rated':   { bg: '#fefce8', color: '#d97706' },
            }
            const tc = tierColors[c.tier] || tierColors['fast-rising']
            const sc = APP_STATUS_COLOR[app.status] ?? '#6366f1'
            const sl = APP_STATUS_LABEL[app.status] ?? 'New'
            const isShortlisted = app.status === 'shortlisted'
            const isHired = app.status === 'accepted'
            return (
              <div key={app.id} className="rounded-2xl p-5" style={{ backgroundColor: '#fff', border: '1px solid #e9d5ff', boxShadow: '0 2px 12px rgba(124,58,237,0.05)' }}>
                {/* Creator identity */}
                <div className="flex items-start gap-3 mb-3">
                  {c.avatar_url
                    ? <img src={c.avatar_url} alt={c.full_name} className="w-11 h-11 rounded-xl object-cover flex-shrink-0" />
                    : <div className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-white text-sm flex-shrink-0" style={{ backgroundColor: darkPurple }}>
                        {(c.full_name || '?')[0]}
                      </div>}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-bold text-sm" style={{ color: '#0e0020' }}>{c.full_name || 'Creator'}</span>
                      {c.username && <span className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>@{c.username}</span>}
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: tc.bg, color: tc.color }}>
                        {(c.tier || 'fast-rising').replace('-', ' ')}
                      </span>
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
                <p className="text-sm leading-relaxed mb-4"
                  style={{ color: 'rgba(15,0,32,0.65)', backgroundColor: 'rgba(124,58,237,0.04)', borderRadius: '0.625rem', padding: '0.625rem 0.875rem' }}>
                  "{app.pitch}"
                </p>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {!isHired && (
                    <button
                      onClick={() => updateAppStatus(app, isShortlisted ? 'pending' : 'shortlisted')}
                      className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl transition-all"
                      style={isShortlisted
                        ? { backgroundColor: '#FA811210', color: '#FA8112', border: '1.5px solid #FA811240' }
                        : { backgroundColor: '#fff', color: 'rgba(15,0,32,0.5)', border: '1.5px solid #e9d5ff' }}>
                      {isShortlisted ? '★ Shortlisted' : '☆ Shortlist'}
                    </button>
                  )}

                  <Link to={`/creators/${c.username || c.id}`}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl transition-opacity hover:opacity-80"
                    style={{ backgroundColor: '#f3eeff', color: darkPurple }}>
                    Profile <ArrowUpRight className="w-3 h-3" />
                  </Link>

                  {!isHired && (
                    <button
                      onClick={() => { setHireTarget({ app, creatorName: c.full_name || 'Creator' }); setHireAmount(campaign?.budget ? String(campaign.budget) : ''); setHireError('') }}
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
              Offer amount <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div className="flex items-center gap-2 rounded-xl px-4 py-3 mb-4 transition-all"
              style={{ border: '1.5px solid #e9d5ff', backgroundColor: '#faf9ff' }}>
              <span className="font-black text-base" style={{ color: '#0e0020' }}>₦</span>
              <input
                type="text" inputMode="numeric"
                value={hireAmount ? Number(hireAmount).toLocaleString() : ''}
                onChange={e => setHireAmount(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="e.g. 150,000"
                className="flex-1 text-sm bg-transparent outline-none font-semibold"
                style={{ color: '#0e0020' }}
              />
            </div>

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
              {hiring ? 'Creating offer…' : hireAmount ? `Proceed to Payment · ₦${Number(hireAmount).toLocaleString()}` : 'Enter an amount to continue'}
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
const SIDEBAR_NAV = [
  { icon: LayoutDashboard, label: 'Dashboard',     href: '/brand-dashboard'           },
  { icon: Search,          label: 'Find Creators', href: '/brand/find-creators'       },
  { icon: Megaphone,       label: 'Campaigns',     href: '/brand/my-campaigns'        },
  { icon: ShoppingBag,     label: 'Collabs',       href: '/brand-dashboard?tab=collabs'  },
  { icon: ArrowLeftRight,  label: 'Transactions',  href: '/brand-dashboard?tab=payments' },
]

export default function BrandCampaignsPage() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const isPitches = id && location.pathname.endsWith('/pitches')

  const SidebarContent = (
    <div style={{ width: 240, flexShrink: 0, backgroundColor: D_SIDE, borderRight: `1px solid ${D_BORDER}`, display: 'flex', flexDirection: 'column', height: '100%' }}>

      {/* Logo */}
      <div style={{ padding: '20px 16px', borderBottom: `1px solid ${D_BORDER}`, display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 32, height: 32, backgroundColor: purple, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <span style={{ color: '#fff', fontWeight: 900, fontSize: 14 }}>B</span>
        </div>
        <span style={{ color: D_TEXT, fontWeight: 700, fontSize: 17 }}>Brandior</span>
        <span style={{ marginLeft: 'auto', backgroundColor: 'rgba(124,58,237,0.2)', color: '#c084fc', fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, flexShrink: 0 }}>Brand</span>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '12px 8px', overflowY: 'auto' }}>
        {SIDEBAR_NAV.map(({ icon: Icon, label, href }) => {
          const active = href === '/brand/my-campaigns'
            ? location.pathname.startsWith('/brand/my-campaigns')
            : location.pathname === href
          return (
            <Link
              key={href}
              to={href}
              onClick={() => setSidebarOpen(false)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, marginBottom: 2, color: active ? '#c084fc' : D_MUTED, backgroundColor: active ? 'rgba(124,58,237,0.12)' : 'transparent', fontWeight: active ? 700 : 500, fontSize: 14, textDecoration: 'none', transition: 'all 0.15s' }}
              onMouseEnter={e => { if (!active) { e.currentTarget.style.backgroundColor = 'rgba(240,238,255,0.04)'; e.currentTarget.style.color = D_TEXT } }}
              onMouseLeave={e => { if (!active) { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = D_MUTED } }}>
              <Icon size={17} />
              {label}
            </Link>
          )
        })}
      </nav>

      {/* Sign out */}
      <div style={{ padding: '12px 8px', borderTop: `1px solid ${D_BORDER}` }}>
        <button
          onClick={async () => { await supabase.auth.signOut(); navigate('/login') }}
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, width: '100%', color: 'rgba(239,68,68,0.6)', backgroundColor: 'transparent', border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 500, transition: 'all 0.15s' }}
          onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.06)'; e.currentTarget.style.color = '#f87171' }}
          onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'rgba(239,68,68,0.6)' }}>
          <LogOut size={17} />
          Sign out
        </button>
      </div>
    </div>
  )

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', backgroundColor: D_BG }}>

      {/* Desktop sidebar */}
      <div className="hidden lg:flex" style={{ height: '100%' }}>
        {SidebarContent}
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="lg:hidden" style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex' }}>
          <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} onClick={() => setSidebarOpen(false)} />
          <div style={{ position: 'relative', zIndex: 10, height: '100%' }}>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>

        {/* Mobile top bar */}
        <div className="lg:hidden" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: `1px solid ${D_BORDER}`, backgroundColor: D_SIDE, flexShrink: 0 }}>
          <button onClick={() => setSidebarOpen(true)} style={{ color: D_MUTED, background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
            <Menu size={22} />
          </button>
          <span style={{ color: D_TEXT, fontWeight: 700, fontSize: 16 }}>Brandior</span>
          <ChevronRight size={13} style={{ color: 'rgba(240,238,255,0.25)' }} />
          <span style={{ color: '#c084fc', fontSize: 13, fontWeight: 600 }}>Campaigns</span>
        </div>

        {/* Content */}
        <main style={{ flex: 1, overflowY: 'auto', padding: '28px 24px 80px' }}>

          {/* Breadcrumbs for detail / pitches views */}
          {id && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, fontSize: 13 }}>
              <button onClick={() => navigate('/brand/my-campaigns')} style={{ color: purple, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                My Campaigns
              </button>
              <ChevronRight size={12} style={{ color: 'rgba(240,238,255,0.25)', flexShrink: 0 }} />
              <button onClick={() => navigate(`/brand/my-campaigns/${id}`)} style={{ color: isPitches ? purple : D_TEXT, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                Campaign
              </button>
              {isPitches && (
                <>
                  <ChevronRight size={12} style={{ color: 'rgba(240,238,255,0.25)', flexShrink: 0 }} />
                  <span style={{ color: D_TEXT, fontWeight: 600 }}>Pitches</span>
                </>
              )}
            </div>
          )}

          {!id && <CampaignList />}
          {id && !isPitches && <CampaignDetail id={id} />}
          {id && isPitches && <CampaignPitches id={id} />}
        </main>
      </div>
    </div>
  )
}
