import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Zap, MessageCircle, CheckCircle, Clock, Send,
  Plus, Wallet, CreditCard, Shield, Loader2,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useVerificationUnlocked, VERIFICATION_LOCKED_TEXT } from '../../lib/verificationAccess'
import { openRubiesCheckout, checkoutOutcome } from '../../lib/rubiesCheckout'
import { getMyPrivateProfile } from '../../lib/profile'
import { attachBrandCompanyNames } from '../../lib/brandNames'

const pink   = '#F72585'
const purple = '#7c3aed'
const darkPurple = '#4c1d95'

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

export default function MyPitchesTab() {
  const verificationUnlocked = useVerificationUnlocked()   // verification opens after the first completed collab
  const navigate = useNavigate()
  const [tab, setTab]             = useState(0)
  const [pitches, setPitches]     = useState([])
  const [loading, setLoading]     = useState(true)

  const [packSize, setPackSize]         = useState(10)
  const [packPrice, setPackPrice]       = useState(500)
  const [pitchLimit, setPitchLimit]     = useState(10)
  const [monthCount, setMonthCount]     = useState(0)
  const [extraPitches, setExtraPitches] = useState(0)
  const [walletBal, setWalletBal]       = useState(0)
  const [hasRubies, setHasRubies]       = useState(false)
  const [kycVerified, setKycVerified]   = useState(false)
  const [balLoading, setBalLoading]     = useState(true)

  const [buyOpen, setBuyOpen]               = useState(false)
  const [buying, setBuying]                 = useState(false)
  const [buyingCard, setBuyingCard]         = useState(false)
  const [cardProcessing, setCardProcessing] = useState(false)
  const [buyError, setBuyError]             = useState('')

  async function loadBalance(uid) {
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0)
    const [settingsRes, profileRes, countRes] = await Promise.all([
      supabase.from('site_settings').select('value').eq('key', 'app_config').single(),
      getMyPrivateProfile(),  // own owner-only fields via RPC (security Phase 1)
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
            .select('id, full_name')
            .in('id', brandIds)
          // company name only once the brand has paid this creator (lib/brandNames)
          if (brands) { await attachBrandCompanyNames(brands); brandMap = Object.fromEntries(brands.map(b => [b.id, b])) }
        }
        jobMap = Object.fromEntries(jobs.map(j => [j.id, { ...j, _brand: brandMap[j.brand_id] ?? {} }]))
      }
    }

    setPitches(apps.map(a => {
      const job   = jobMap[a.job_id] ?? {}
      const brand = job._brand ?? {}
      const bname = brand.company_name || brand.full_name || 'Brand'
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

  async function handleBuyCard() {
    setBuyingCard(true)
    setBuyError('')
    try {
      const { data, error } = await supabase.functions.invoke('rubies-fund-pitches')
      if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? 'Failed to set up payment')
      if (!data.inline) throw new Error('Payment setup failed. Please try again.')
      setBuyOpen(false)
      // Rubies checkout (inline-checkout.js / webpayCheckout) with Rubies' inline block unchanged. Pitches are
      // added when Rubies confirms the payment (webhook), so refresh the balance a few times.
      await openRubiesCheckout(data.inline, async (response) => {
        if (checkoutOutcome(response) === 'not_completed') { setBuyError("The payment wasn't completed, so you haven't been charged."); return }
        setCardProcessing(true)
        const { data: { user } } = await supabase.auth.getUser()
        for (const wait of [3000, 7000, 15000]) {
          await new Promise(r => setTimeout(r, wait))
          if (user) await loadBalance(user.id)
        }
        setCardProcessing(false)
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
            <button onClick={() => navigate('/creator/find-work')}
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
                    onClick={() => navigate('/dashboard?tab=messages')}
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
              <>
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: '#fef3c718' }}>
                  <Shield className="w-6 h-6" style={{ color: '#d97706' }} />
                </div>
                <h3 className="text-lg font-black mb-1" style={{ color: '#0F0020' }}>{verificationUnlocked === false ? 'Not available yet' : 'Verification Required'}</h3>
                <p className="text-xs mb-6" style={{ color: 'rgba(15,0,32,0.5)', lineHeight: 1.6 }}>
                  {verificationUnlocked === false
                    ? 'Pitch credits need a verified wallet. ' + VERIFICATION_LOCKED_TEXT
                    : 'You need to complete identity verification before buying pitch credits. This keeps the platform safe for everyone.'}
                </p>
                {verificationUnlocked !== false && (
                <button
                  onClick={() => { setBuyOpen(false); navigate('/creator/payout-settings') }}
                  className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-black text-white mb-3"
                  style={{ backgroundColor: purple }}>
                  <Shield className="w-4 h-4" /> Complete Verification
                </button>
                )}
                <button
                  onClick={() => setBuyOpen(false)}
                  className="w-full py-3 rounded-2xl text-sm font-semibold"
                  style={{ color: 'rgba(15,0,32,0.4)' }}>
                  Later
                </button>
              </>
            ) : (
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
