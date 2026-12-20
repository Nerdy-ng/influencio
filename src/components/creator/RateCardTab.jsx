import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { Plus, X, Save, CheckCircle } from 'lucide-react'
import { usePlatformMinimums } from '../../lib/platformMinimums'

const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '')
const purple = '#7c3aed'
const darkPurple = '#4c1d95'

const INIT_CONTENT_TYPES = [
  { id: 'influencer', label: 'Influencer Post', color: '#F72585', desc: 'You post on your channels', enabled: true },
  { id: 'ugc',        label: 'UGC Content',     color: '#7c3aed', desc: 'Brand receives content to post', enabled: true },
]
const INIT_DURATIONS = [
  { id: 'd1', label: 'Up to 30s',   price: 0  },
  { id: 'd2', label: '31s – 60s',   price: 0  },
  { id: 'd3', label: '1 – 3 mins',  price: 0  },
  { id: 'd4', label: '3 – 10 mins', price: 0  },
  { id: 'd5', label: '10+ mins',    price: 0 },
]
const INIT_PLATFORMS = [
  { id: 'instagram', label: 'Instagram', color: '#E4405F', reach: 'Reels, Stories, Feed',  enabled: true,  fee: 0, followers: 0 },
  { id: 'tiktok',    label: 'TikTok',    color: '#010101', reach: 'Short-form video',       enabled: true,  fee: 0, followers: 0 },
  { id: 'youtube',   label: 'YouTube',   color: '#FF0000', reach: 'Videos & Shorts',        enabled: true,  fee: 0, followers: 0 },
  { id: 'x',         label: 'X (Twitter)', color: '#1DA1F2', reach: 'Posts & threads',     enabled: false, fee: 0, followers: 0 },
  { id: 'facebook',  label: 'Facebook',  color: '#1877F2', reach: 'Feed, Reels, Stories',  enabled: false, fee: 0, followers: 0 },
]
const INIT_ADDONS = []
const fmt = n => '₦' + Number(n || 0).toLocaleString()
const parseNum = s => { const n = parseInt(String(s).replace(/[^0-9]/g, ''), 10); return isNaN(n) ? 0 : n }

function RCSection({ label, hint, children }) {
  return (
    <div>
      <p className="text-sm font-black mb-0.5" style={{ color: darkPurple }}>{label}</p>
      <p className="text-xs mb-3" style={{ color: 'rgba(15,0,32,0.4)' }}>{hint}</p>
      {children}
    </div>
  )
}

export default function RateCardTab() {
  const [types,       setTypes]       = useState(INIT_CONTENT_TYPES)
  const [durations,   setDurations]   = useState(INIT_DURATIONS)
  const [platforms,   setPlatforms]   = useState(INIT_PLATFORMS)
  const [addons,      setAddons]      = useState(INIT_ADDONS)
  const [isPublic,    setIsPublic]    = useState(true)
  const [saving,      setSaving]      = useState(false)
  const [saved,       setSaved]       = useState(false)
  const [loading,     setLoading]     = useState(true)
  // The minimum creator rate in force now: the same as the minimum for a new collab (Finance → Minimum Amounts).
  const MIN_RATE = usePlatformMinimums().creator_rate
  const [showCustom,  setShowCustom]  = useState(false)
  const [customName,  setCustomName]  = useState('')
  const [customPrice, setCustomPrice] = useState('')
  const [saveError,   setSaveError]   = useState('')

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

  const startingFrom = durations[0]?.price || 0
  const enabledPlatforms = platforms.filter(p => p.enabled)

  async function handleSave() {
    // Nothing is pre-filled, so make sure the creator has set every price brands can pick
    // (otherwise a brand could select a ₦0 option on the hire page).
    if (durations.some(d => !(d.price > 0))) { setSaveError('Set a price for every video length.'); return }
    if (types.some(t => t.id === 'influencer' && t.enabled) && platforms.some(p => p.enabled && !(p.fee > 0))) {
      setSaveError('Set a posting fee for every platform you have ticked.'); return
    }
    // Influencer posts: brands need to know the audience size, so every ticked platform needs a follower count.
    if (types.some(t => t.id === 'influencer' && t.enabled) && platforms.some(p => p.enabled && !(p.followers > 0))) {
      setSaveError('Add your follower count for every platform you have ticked.'); return
    }
    setSaveError('')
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
    <div className="space-y-6 pb-20">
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
        <p className="text-4xl font-black text-white">{startingFrom > 0 ? fmt(startingFrom) : 'Not set'}</p>
        <p className="text-sm text-white/75 mt-1">+ platform posting fees on top</p>
        <p className="text-xs text-white/80 mt-2 font-medium">Platform min {fmt(MIN_RATE)} · {enabledPlatforms.length} posting platforms</p>
      </div>
      {durations.some(d => d.price > 0 && d.price < MIN_RATE) && (
        <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5" data-testid="below-minimum-rate">
          Some of your prices are below the {fmt(MIN_RATE)} minimum creator rate. Please raise them to at least {fmt(MIN_RATE)}.
        </p>
      )}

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
            <div key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3"
              style={{ borderBottom: i < platforms.length - 1 ? '1px solid #e9d5ff' : 'none' }}>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: p.color + '18' }}>
                <span className="text-xs font-black" style={{ color: p.color }}>{p.label[0]}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold" style={{ color: p.enabled ? p.color : 'rgba(15,0,32,0.5)' }}>{p.label}</p>
                <p className="text-xs" style={{ color: 'rgba(15,0,32,0.4)' }}>{p.reach}</p>
              </div>
              <input type="checkbox" checked={p.enabled}
                onChange={() => setPlatforms(prev => prev.map(r => r.id === p.id ? { ...r, enabled: !r.enabled } : r))}
                className="w-4 h-4 accent-purple-600 flex-shrink-0" />
              {p.enabled && (
                <div className="w-full flex items-center gap-2 pl-11">
                  <div className="flex flex-col items-end gap-0.5 flex-1">
                    <span className="text-[10px]" style={{ color: 'rgba(15,0,32,0.4)' }}>Followers</span>
                    <div className="flex items-center gap-1 rounded-lg px-2 py-1 w-full" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                      <input type="text" inputMode="numeric"
                        value={(p.followers ?? 0) > 0 ? (p.followers ?? 0).toLocaleString() : ''}
                        onChange={e => setPlatforms(prev => prev.map(r => r.id === p.id ? { ...r, followers: parseNum(stripInjection(e.target.value)) } : r))}
                        className="w-full text-sm font-bold bg-transparent focus:outline-none text-right"
                        style={{ color: 'rgba(15,0,32,0.6)' }}
                        placeholder="0" />
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-0.5 flex-1">
                    <span className="text-[10px]" style={{ color: 'rgba(15,0,32,0.4)' }}>Posting fee</span>
                    <div className="flex items-center gap-1 rounded-lg px-2 py-1 w-full" style={{ backgroundColor: 'rgba(124,58,237,0.04)' }}>
                      <span className="text-xs font-bold flex-shrink-0" style={{ color: p.color }}>+₦</span>
                      <input type="text" inputMode="numeric"
                        value={p.fee > 0 ? p.fee.toLocaleString() : ''}
                        onChange={e => setPlatforms(prev => prev.map(r => r.id === p.id ? { ...r, fee: parseNum(stripInjection(e.target.value)) } : r))}
                        className="w-full text-sm font-bold bg-transparent focus:outline-none text-right"
                        style={{ color: p.color }}
                        placeholder="0" />
                    </div>
                  </div>
                </div>
              )}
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
      {saveError && <p className="text-sm font-semibold text-center" style={{ color: '#dc2626' }}>{saveError}</p>}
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
