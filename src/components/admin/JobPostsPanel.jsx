import { useEffect, useState } from 'react'
import { Search, RotateCcw, Briefcase, Trash2, Lock, Unlock, Undo2, X, Users, Calendar, Plus, Pencil, BadgeCheck } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { getAdminToken } from '../../lib/adminAuth'
import { fetchPlatformMinimums, formatNaira } from '../../lib/platformMinimums'

// Job posts (public_jobs) moderation. All reads/writes go through the
// admin-job-moderate edge function — the admin panel has no Supabase session.
// "Delete" = status 'deleted' (soft): hidden from Find Work, pitches kept, restorable.

const FILTERS = [
  { key: 'all',     label: 'All',     color: '#475569' },
  { key: 'open',    label: 'Open',    color: '#16a34a' },
  { key: 'closed',  label: 'Closed',  color: '#d97706' },
  { key: 'deleted', label: 'Deleted', color: '#dc2626' },
]
const STATUS_STYLE = {
  open:    { backgroundColor: '#dcfce7', color: '#16a34a' },
  closed:  { backgroundColor: '#fef3c7', color: '#d97706' },
  deleted: { backgroundColor: '#fee2e2', color: '#dc2626' },
}
const ACTION_COPY = {
  deleted: { title: 'Delete job post', verb: 'Delete', color: '#dc2626',
    body: 'The post will be hidden from Find Work and the brand\'s live campaigns. Pitches already sent are kept, and you can restore the post later.' },
  closed:  { title: 'Close job post', verb: 'Close', color: '#d97706',
    body: 'Creators will no longer see the post or be able to pitch. The brand can still see it.' },
  open:    { title: 'Reopen job post', verb: 'Reopen', color: '#16a34a',
    body: 'The post will be visible on Find Work again and creators can pitch.' },
}

async function callFn(body) {
  const { data, error } = await supabase.functions.invoke('admin-job-moderate', {
    body, headers: { 'x-admin-token': getAdminToken() },
  })
  if (error) {
    // Non-2xx: surface the function's own message (e.g. "Budget must be at least ₦25,000.")
    const detail = await error.context?.json?.().catch(() => null)
    throw new Error(detail?.error || error.message || 'Request failed')
  }
  if (!data?.ok) throw new Error(data?.error || 'Request failed')
  return data
}

// Same options and rules as the brand's own Post a Campaign form (BrandDashboard → PostCampaignTab)
const NICHES = ['Fashion', 'Beauty', 'Tech', 'Food', 'Fitness', 'Lifestyle', 'Comedy', 'Travel', 'Fintech', 'Business', 'Voiceover', 'Gaming']
const COLLAB_TYPES = ['UGC', 'Instagram Reel', 'TikTok', 'YouTube', 'Twitter/X', 'Podcast', 'Blog', 'Other']

const fmtMoney = n => `₦${Number(n || 0).toLocaleString()}`
const fmtDate  = iso => iso ? new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export default function JobPostsPanel({ showToast }) {
  const [jobs, setJobs]       = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')
  const [filter, setFilter]   = useState('open')
  const [search, setSearch]   = useState('')
  const [confirm, setConfirm] = useState(null)   // { job, status }
  const [reason, setReason]   = useState('')
  const [busy, setBusy]       = useState(false)
  const [editor, setEditor]   = useState(null)   // { mode: 'create' } | { mode: 'edit', job }

  async function load() {
    setLoading(true); setError('')
    try { setJobs((await callFn({ action: 'list' })).jobs || []) }
    catch (e) { setError(e.message) }
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  const term = search.toLowerCase().trim()
  const filtered = jobs.filter(j =>
    (filter === 'all' || j.status === filter) &&
    (!term || [j.campaign_name, j.brand_name, j.niche, j.collab_type, j.id].some(f => (f || '').toLowerCase().includes(term)))
  )
  const counts = Object.fromEntries(FILTERS.map(f => [f.key, f.key === 'all' ? jobs.length : jobs.filter(j => j.status === f.key).length]))

  async function applyStatus() {
    if (!confirm) return
    setBusy(true)
    try {
      await callFn({ action: 'set_status', job_id: confirm.job.id, status: confirm.status, reason: reason.trim() })
      setJobs(prev => prev.map(j => j.id === confirm.job.id ? { ...j, status: confirm.status } : j))
      const done = confirm.status === 'deleted' ? 'deleted' : confirm.status === 'closed' ? 'closed' : confirm.job.status === 'deleted' ? 'restored' : 'reopened'
      showToast?.(`"${confirm.job.campaign_name}" ${done}.`)
      setConfirm(null); setReason('')
    } catch (e) {
      showToast?.(`Could not update job post: ${e.message}`, 'error')
    }
    setBusy(false)
  }

  function ActionButtons({ job }) {
    const btn = 'flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors'
    if (job.status === 'deleted') return (
      <button className={btn} style={{ backgroundColor: '#dcfce7', color: '#16a34a' }} onClick={() => setConfirm({ job, status: 'open' })}>
        <Undo2 className="w-3.5 h-3.5" /> Restore
      </button>
    )
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        <button className={btn} style={{ backgroundColor: '#eef2ff', color: '#4f46e5' }} onClick={() => setEditor({ mode: 'edit', job })}>
          <Pencil className="w-3.5 h-3.5" /> Edit
        </button>
        {job.status === 'open'
          ? <button className={btn} style={{ backgroundColor: '#fef3c7', color: '#d97706' }} onClick={() => setConfirm({ job, status: 'closed' })}><Lock className="w-3.5 h-3.5" /> Close</button>
          : <button className={btn} style={{ backgroundColor: '#dcfce7', color: '#16a34a' }} onClick={() => setConfirm({ job, status: 'open' })}><Unlock className="w-3.5 h-3.5" /> Reopen</button>}
        <button className={btn} style={{ backgroundColor: '#fee2e2', color: '#dc2626' }} onClick={() => setConfirm({ job, status: 'deleted' })}>
          <Trash2 className="w-3.5 h-3.5" /> Delete
        </button>
      </div>
    )
  }

  const copy = confirm ? ACTION_COPY[confirm.status] : null
  const isRestore = confirm?.status === 'open' && confirm?.job.status === 'deleted'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Job Posts</h2>
          <p className="text-sm text-gray-500 mt-0.5">Campaigns brands have posted on Find Work</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button onClick={load} disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
            <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={() => setEditor({ mode: 'create' })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700">
            <Plus className="w-3.5 h-3.5" /> New job post
          </button>
        </div>
      </div>

      <div className="flex gap-1.5 flex-wrap">
        {FILTERS.map(f => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
            style={filter === f.key ? { backgroundColor: f.color, color: '#fff' } : { backgroundColor: '#f1f5f9', color: '#64748b' }}>
            {f.label}
            <span className="text-xs px-1.5 py-0.5 rounded-full"
              style={filter === f.key ? { backgroundColor: 'rgba(255,255,255,0.25)', color: '#fff' } : { backgroundColor: '#e2e8f0', color: '#64748b' }}>
              {counts[f.key]}
            </span>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input type="text" placeholder="Search by title, brand, niche or post ID…"
            value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-lg text-base sm:text-sm border border-gray-200 outline-none focus:border-indigo-400" />
        </div>
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          Could not load job posts: {error}. <button onClick={load} className="underline font-semibold">Try again</button>
        </div>
      ) : loading ? (
        <p className="text-sm text-gray-400 text-center py-10">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-gray-100">
          <Briefcase className="w-10 h-10 mx-auto mb-2 text-gray-200" />
          <p className="text-sm text-gray-400">No job posts</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(j => (
            <div key={j.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-gray-900" style={{ overflowWrap: 'anywhere' }}>{j.campaign_name || 'Untitled'}</p>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full capitalize" style={STATUS_STYLE[j.status] || { backgroundColor: '#f1f5f9', color: '#64748b' }}>{j.status}</span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">{j.brand_name}{j.collab_type ? ` · ${j.collab_type}` : ''}{j.niche ? ` · ${j.niche}` : ''}</p>
                <div className="flex items-center gap-x-4 gap-y-1 flex-wrap mt-1.5 text-xs text-gray-500">
                  <span className="font-semibold text-gray-800">{fmtMoney(j.budget)}</span>
                  <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {j.pitch_count} {j.pitch_count === 1 ? 'pitch' : 'pitches'}</span>
                  <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> Posted {fmtDate(j.created_at)}</span>
                  <span className="font-mono text-gray-400">{j.id.slice(0, 8)}</span>
                </div>
              </div>
              <ActionButtons job={j} />
            </div>
          ))}
        </div>
      )}

      {editor && (
        <JobPostEditor editor={editor} onClose={() => setEditor(null)}
          onSaved={(job, mode) => {
            setJobs(prev => mode === 'create' ? [job, ...prev] : prev.map(j => j.id === job.id ? { ...j, ...job } : j))
            setEditor(null)
            showToast?.(mode === 'create' ? `"${job.campaign_name}" posted for ${job.brand_name}.` : `"${job.campaign_name}" updated.`)
          }} />
      )}

      {confirm && copy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(15,23,42,0.5)' }}
          onClick={() => !busy && setConfirm(null)}>
          <div className="w-full max-w-md bg-white rounded-2xl p-6 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-gray-900">{isRestore ? 'Restore job post' : copy.title}</h3>
              <button onClick={() => setConfirm(null)} disabled={busy} aria-label="Close"><X className="w-4 h-4 text-gray-400" /></button>
            </div>
            <p className="text-sm font-semibold text-gray-800">{confirm.job.campaign_name}</p>
            <p className="text-xs text-gray-500 mb-3">{confirm.job.brand_name} · {confirm.job.pitch_count} {confirm.job.pitch_count === 1 ? 'pitch' : 'pitches'}</p>
            <p className="text-sm text-gray-600 mb-4">{isRestore ? 'The post will be visible on Find Work again and creators can pitch.' : copy.body}</p>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Reason (saved to the audit log)</label>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} maxLength={500}
              placeholder={confirm.status === 'deleted' ? 'e.g. Spam, misleading budget, violates guidelines' : 'Optional'}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-base sm:text-sm outline-none focus:border-indigo-400 resize-none mb-4" />
            <div className="flex gap-2">
              <button onClick={() => setConfirm(null)} disabled={busy}
                className="flex-1 py-2.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
              <button onClick={applyStatus} disabled={busy}
                className="flex-1 py-2.5 rounded-lg text-sm font-bold text-white disabled:opacity-60"
                style={{ backgroundColor: isRestore ? '#16a34a' : copy.color }}>
                {busy ? 'Saving…' : isRestore ? 'Restore' : copy.verb}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Create a job post for a brand (or Brandior's official account), or edit an existing one.
// Same fields and rules as the brand's own form; the server validates again.
function JobPostEditor({ editor, onClose, onSaved }) {
  const isEdit = editor.mode === 'edit'
  const j = editor.job || {}
  const [brands, setBrands]   = useState([])
  const [officialFound, setOfficialFound] = useState(true)
  const [brandQ, setBrandQ]   = useState('')
  const [brandId, setBrandId] = useState(j.brand_id || '')
  const [f, setF] = useState({
    campaign_name: j.campaign_name || '', niche: j.niche || '', collab_type: j.collab_type || 'UGC',
    brief: j.brief || '', budget: j.budget ? String(j.budget) : '', timeline: j.timeline || '',
  })
  const [saving, setSaving] = useState(false)
  const [err, setErr]       = useState('')
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))

  useEffect(() => {
    if (isEdit) return
    callFn({ action: 'brands' }).then(d => {
      setBrands(d.brands || []); setOfficialFound(!!d.official_found)
      const official = (d.brands || []).find(b => b.official)
      if (official) setBrandId(official.id)
    }).catch(e => setErr(`Could not load brands: ${e.message}`))
  }, [isEdit])

  const q = brandQ.toLowerCase().trim()
  const shown = brands.filter(b => !q || b.name.toLowerCase().includes(q) || b.id.startsWith(q))
  const chosen = brands.find(b => b.id === brandId)

  async function save() {
    setErr('')
    if (!isEdit && !brandId) { setErr('Choose which brand this is posted as.'); return }
    if (!f.campaign_name.trim()) { setErr('Campaign title is required.'); return }
    if (!f.niche) { setErr('Please choose a niche.'); return }
    if (!f.brief.trim()) { setErr('Brief is required.'); return }
    const { booking: minimum } = await fetchPlatformMinimums()
    if (!f.budget || Number(f.budget) < minimum) { setErr(`Budget must be at least ${formatNaira(minimum)}.`); return }
    if (!f.timeline.trim()) { setErr('Timeline is required.'); return }
    setSaving(true)
    try {
      const fields = { ...f, budget: Number(f.budget) }
      const d = isEdit
        ? await callFn({ action: 'update', job_id: j.id, fields })
        : await callFn({ action: 'create', brand_id: brandId, fields })
      onSaved(isEdit ? { ...j, ...d.job } : d.job, editor.mode)
    } catch (e) { setErr(e.message) }
    setSaving(false)
  }

  const inp = 'w-full rounded-lg border border-gray-200 px-3 py-2 text-base sm:text-sm outline-none focus:border-indigo-400'
  const lbl = 'block text-xs font-semibold text-gray-500 mb-1'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(15,23,42,0.5)' }}
      onClick={() => !saving && onClose()}>
      <div className="w-full max-w-lg bg-white rounded-2xl p-6 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit job post' : 'New job post'}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-gray-900">{isEdit ? 'Edit job post' : 'New job post'}</h3>
          <button onClick={onClose} disabled={saving} aria-label="Close"><X className="w-4 h-4 text-gray-400" /></button>
        </div>

        <div className="space-y-3">
          {isEdit ? (
            <p className="text-xs text-gray-500">Posted as <span className="font-semibold text-gray-800">{j.brand_name}</span></p>
          ) : (
            <div>
              <label className={lbl}>Post as</label>
              {!officialFound && (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mb-2">
                  The official Brandior account (campaigns@brandior.africa) hasn't signed up yet — it will appear here once it does.
                </p>
              )}
              <input value={brandQ} onChange={e => setBrandQ(e.target.value)} placeholder="Search brands…" className={`${inp} mb-1.5`} />
              <div className="max-h-40 overflow-y-auto rounded-lg border border-gray-100 divide-y divide-gray-50">
                {shown.length === 0 && <p className="text-xs text-gray-400 px-3 py-2">{brands.length ? 'No match' : 'Loading…'}</p>}
                {shown.map(b => (
                  <button key={b.id} type="button" onClick={() => setBrandId(b.id)}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50"
                    style={b.id === brandId ? { backgroundColor: '#eef2ff' } : undefined}>
                    <span className="flex-1 min-w-0 truncate font-medium text-gray-800">{b.name}</span>
                    {b.official && <span className="flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded-full"><BadgeCheck className="w-3 h-3" /> Official</span>}
                    <span className="font-mono text-[10px] text-gray-400">{b.id.slice(0, 8)}</span>
                  </button>
                ))}
              </div>
              {chosen && <p className="text-[11px] text-gray-500 mt-1">Pitches will go to <span className="font-semibold">{chosen.name}</span>{chosen.official ? '' : ' — they\'ll get a notification'}.</p>}
            </div>
          )}

          <div><label className={lbl}>Campaign title</label>
            <input value={f.campaign_name} onChange={e => set('campaign_name', e.target.value)} maxLength={140} placeholder="e.g. Ramadan campaign — Instagram Reel" className={inp} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Niche</label>
              <select value={f.niche} onChange={e => set('niche', e.target.value)} className={inp}>
                <option value="">Choose…</option>{NICHES.map(n => <option key={n}>{n}</option>)}
              </select></div>
            <div><label className={lbl}>Collab type</label>
              <select value={f.collab_type} onChange={e => set('collab_type', e.target.value)} className={inp}>
                {COLLAB_TYPES.map(t => <option key={t}>{t}</option>)}
              </select></div>
          </div>
          <div><label className={lbl}>Brief</label>
            <textarea value={f.brief} onChange={e => set('brief', e.target.value)} rows={4} maxLength={5000}
              placeholder="What's needed: product, key messages, dos/don'ts, hashtags, deliverables…" className={`${inp} resize-none`} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Budget (₦)</label>
              <input value={f.budget} onChange={e => set('budget', e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" placeholder="50000" className={inp} /></div>
            <div><label className={lbl}>Deadline / timeline</label>
              <input value={f.timeline} onChange={e => set('timeline', e.target.value)} maxLength={100} placeholder="e.g. 7 days" className={inp} /></div>
          </div>
          {err && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{err}</p>}
        </div>

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} disabled={saving} className="flex-1 py-2.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
          <button onClick={save} disabled={saving} className="flex-1 py-2.5 rounded-lg text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60">
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Post job'}
          </button>
        </div>
      </div>
    </div>
  )
}
