import { useEffect, useState } from 'react'
import { Search, RotateCcw, Briefcase, Trash2, Lock, Unlock, Undo2, X, Users, Calendar } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { getAdminToken } from '../../lib/adminAuth'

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
  if (error || !data?.ok) throw new Error(data?.error || error?.message || 'Request failed')
  return data
}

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
        <button onClick={load} disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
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
