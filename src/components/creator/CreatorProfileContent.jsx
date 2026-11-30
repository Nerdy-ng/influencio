import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { getOrCreatePhylloUser, getPhylloSDKToken, openPhylloConnect, PHYLLO_PLATFORMS } from '../../lib/phyllo'
import {
  Save, Camera, Upload, CheckCircle, Edit3, Star,
  Tag, MapPin, Globe, Users, BadgeCheck, Link2,
} from 'lucide-react'

const stripInjection = (s) => String(s ?? '').replace(/[<>{}\''`]/g, '')
const pink = '#F72585'
const gold = '#D4AF37'
const purple = '#7c3aed'
const darkPurple = '#4c1d95'

const PlatformIcons = {
  Instagram: () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none"><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig)"/><circle cx="12" cy="12" r="4.5" stroke="white" strokeWidth="1.8" fill="none"/><circle cx="17.5" cy="6.5" r="1.2" fill="white"/><defs><linearGradient id="ig" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse"><stop stopColor="#F9CE34"/><stop offset="0.35" stopColor="#EE2A7B"/><stop offset="1" stopColor="#6228D7"/></linearGradient></defs></svg>
  ),
  TikTok: () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5"><path fill="#69C9D0" d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.32 6.32 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.94a8.2 8.2 0 004.79 1.53V7.02a4.85 4.85 0 01-1.02-.33z"/></svg>
  ),
  YouTube: () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#FF0000"><path d="M23.5 6.2a3 3 0 00-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 00.5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 002.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 002.1-2.1C24 15.9 24 12 24 12s0-3.9-.5-5.8zM9.75 15.5v-7l6.25 3.5-6.25 3.5z"/></svg>
  ),
  'Twitter/X': () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#000000"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
  ),
  Facebook: () => (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#1877F2"><path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.791-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/></svg>
  ),
}

const emptyProfile = {
  name: '', nickname: '', email: '', handle: '', location: '',
  niches: [], website: '', talentTypes: [], bio: '', initials: '?', avatar: '',
  hashtags: [], contentStyles: [], availableForHire: true, tier: null, rating: 4.2,
  pricing: { type: 'negotiable', rates: [] },
  portfolio: [], featuredVideo: '',
  socials: [
    { platform: 'Instagram', handle: '', followers: '', engagement: '', connected: false, color: '#E1306C' },
    { platform: 'TikTok',    handle: '', followers: '', engagement: '', connected: false, color: '#010101' },
    { platform: 'YouTube',   handle: '', followers: '', engagement: '', connected: false, color: '#FF0000' },
    { platform: 'Twitter/X', handle: '', followers: '', engagement: '', connected: false, color: '#1DA1F2' },
    { platform: 'Facebook',  handle: '', followers: '', engagement: '', connected: false, color: '#1877F2' },
  ],
}

function ProfileSetupBanner({ completion }) {
  if (completion >= 100) return null
  return (
    <div className="rounded-2xl p-5 mb-6 flex items-center gap-4"
      style={{ background: `linear-gradient(135deg, ${darkPurple}90, #2d0060)`, border: `1px solid ${purple}30` }}>
      <div className="flex-1">
        <p className="font-bold text-white text-sm mb-1">Complete your profile to start earning</p>
        <p className="text-white/50 text-xs mb-3">Brands are {100 - completion}% more likely to contact talents with full profiles.</p>
        <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.1)' }}>
          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${completion}%`, backgroundColor: purple }} />
        </div>
        <p className="text-white/40 text-[10px] mt-1">{completion}% complete</p>
      </div>
      <div className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 font-black text-lg"
        style={{ backgroundColor: `${purple}20`, border: `2px solid ${purple}40`, color: purple }}>
        {completion}%
      </div>
    </div>
  )
}

export default function CreatorProfileContent() {
  const navigate = useNavigate()
  const [profile, setProfile] = useState(emptyProfile)
  const [saved, setSaved] = useState(false)
  const [connecting, setConnecting] = useState(null)
  const [loading, setLoading] = useState(true)
  const avatarFileRef = useRef(null)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLoading(false); return }
      const m = user.user_metadata || {}
      setProfile(p => ({
        ...p,
        email:            user.email || p.email,
        nickname:         m.full_name || m.nickname || p.nickname,
        handle:           m.handle || p.handle,
        bio:              m.bio || p.bio,
        location:         m.location || p.location,
        niches:           m.niches || p.niches,
        website:          m.website || p.website,
        hashtags:         m.hashtags || p.hashtags,
        contentStyles:    m.contentStyles || p.contentStyles,
        availableForHire: m.availableForHire ?? p.availableForHire,
        talentTypes:      m.talentTypes || p.talentTypes,
        pricing:          m.pricing ? { ...m.pricing, rates: (m.pricing.rates || []).map(r => ({ ...r, group: r.group || 'Platform' })) } : p.pricing,
        socials:          m.socials || p.socials,
      }))
      const { data: profileRow } = await supabase.from('profiles').select('portfolio, avatar_url, creator_avatar_url, tier').eq('id', user.id).single()
      if (profileRow) {
        setProfile(p => ({
          ...p,
          portfolio: profileRow.portfolio?.length ? profileRow.portfolio : p.portfolio,
          avatar:    profileRow.avatar_url || profileRow.creator_avatar_url || m.avatar || p.avatar,
          tier:      profileRow.tier || null,
        }))
      }
      setLoading(false)
    })
  }, [])

  function calcCompletion(p) {
    const fields = [p.nickname, p.handle, p.location, p.bio, p.website]
    const filled = fields.filter(Boolean).length
    const socialFilled = p.socials.filter(s => s.handle).length
    const hashScore  = p.hashtags.length  > 0 ? 1 : 0
    const talentScore = p.talentTypes.length > 0 ? 1 : 0
    const nicheScore  = p.niches.length   > 0 ? 1 : 0
    return Math.round(((filled + Math.min(socialFilled, 2) + hashScore + talentScore + nicheScore) / 11) * 100)
  }

  async function handleSave() {
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await supabase.auth.updateUser({
      data: {
        full_name: profile.nickname, nickname: profile.nickname, handle: profile.handle,
        bio: profile.bio, location: profile.location, niches: profile.niches,
        website: profile.website, hashtags: profile.hashtags, contentStyles: profile.contentStyles,
        availableForHire: profile.availableForHire, talentTypes: profile.talentTypes,
        pricing: profile.pricing, socials: profile.socials,
      }
    })
    const rates = profile.pricing?.rates || []
    const minPrice = rates.map(r => Number(r.amount)).filter(n => n > 0).reduce((min, n) => n < min ? n : min, Infinity)
    await supabase.from('profiles').upsert({
      id: user.id, handle: profile.handle, full_name: profile.nickname,
      bio: profile.bio, location: profile.location, niches: profile.niches || [],
      platforms: (profile.socials || []).map(s => s.platform).filter(Boolean),
      content_types: profile.contentStyles || [], talent_types: profile.talentTypes || [],
      hashtags: profile.hashtags || [], website: profile.website,
      available_for_hire: profile.availableForHire, pricing: profile.pricing || {},
      socials: profile.socials || [], min_price: isFinite(minPrice) ? minPrice : 0,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id' })
  }

  async function handleAvatarFile(file) {
    if (!file || !file.type.startsWith('image/')) return
    const previewUrl = URL.createObjectURL(file)
    setProfile(p => ({ ...p, avatar: previewUrl }))
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const ext = file.name.split('.').pop()
      const path = `${user.id}/${Date.now()}.${ext}`
      const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true })
      if (error) return
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path)
      setProfile(p => ({ ...p, avatar: publicUrl }))
      await supabase.auth.updateUser({ data: { avatar: publicUrl } })
      await supabase.from('profiles').upsert({ id: user.id, avatar_url: publicUrl, creator_avatar_url: publicUrl, updated_at: new Date().toISOString() }, { onConflict: 'id' })
    } catch { /* keep preview */ }
  }

  async function connectSocial(i) {
    const platform = profile.socials[i].platform
    const platformId = PHYLLO_PLATFORMS[platform]
    if (!platformId) return
    setConnecting(i)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not logged in')
      const phylloUserId = await getOrCreatePhylloUser(user.id, profile.nickname || user.email)
      const token = await getPhylloSDKToken(phylloUserId)
      openPhylloConnect({
        token, userId: phylloUserId, platformId,
        onConnected: async ({ accountId }) => {
          const res = await fetch(`/api/phyllo-account-data?user_id=${phylloUserId}&account_id=${accountId}`)
          const data = await res.json()
          const followers = data.followers
            ? data.followers >= 1000000 ? (data.followers / 1000000).toFixed(1) + 'M'
              : data.followers >= 1000 ? (data.followers / 1000).toFixed(1) + 'K'
              : String(data.followers)
            : ''
          const engagement = data.engagement_rate ? (data.engagement_rate * 100).toFixed(1) + '%' : ''
          setProfile(p => { const s = [...p.socials]; s[i] = { ...s[i], handle: data.handle || '', followers, engagement, connected: true }; return { ...p, socials: s } })
          setConnecting(null)
        },
        onDisconnected: () => { setProfile(p => { const s = [...p.socials]; s[i] = { ...s[i], handle: '', followers: '', engagement: '', connected: false }; return { ...p, socials: s } }); setConnecting(null) },
        onExit: () => setConnecting(null),
      })
    } catch (err) { console.error('[Phyllo] connectSocial error:', err); setConnecting(null) }
  }

  function disconnectSocial(i) {
    setProfile(p => { const s = [...p.socials]; s[i] = { ...s[i], handle: '', followers: '', engagement: '', connected: false }; return { ...p, socials: s } })
  }

  if (loading) return <div className="flex justify-center py-20"><div className="w-6 h-6 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" /></div>

  const completion = calcCompletion(profile)

  return (
    <div className="space-y-5">
      <ProfileSetupBanner completion={completion} />

      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-5 items-start">

      {/* Header card */}
      <div className="rounded-2xl overflow-hidden shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
        <div className="h-32 relative group cursor-pointer"
          style={{ background: 'linear-gradient(135deg, #1a0030 0%, #3b0764 60%, #c084fc 100%)' }}>
          <div className="absolute inset-0 opacity-10"
            style={{ backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
            <span className="flex items-center gap-2 text-white text-xs font-semibold"><Upload className="w-4 h-4" /> Upload cover</span>
          </div>
        </div>

        <div className="px-6 pb-6">
          <div className="flex items-end justify-between -mt-10 mb-4">
            <div className="relative group cursor-pointer" onClick={() => avatarFileRef.current?.click()}>
              {profile.avatar ? (
                <img src={profile.avatar} alt={profile.nickname || 'Profile'}
                  className="w-20 h-20 rounded-2xl border-4 border-white shadow-xl object-cover" />
              ) : (
                <div className="w-20 h-20 rounded-2xl border-4 border-white shadow-xl flex items-center justify-center text-white font-black text-2xl"
                  style={{ backgroundColor: profile.nickname ? pink : '#e9d5ff', color: profile.nickname ? 'white' : '#c084fc' }}>
                  {profile.initials !== '?' ? profile.initials : (
                    <svg viewBox="0 0 24 24" className="w-9 h-9" style={{ fill: profile.nickname ? 'white' : '#c084fc' }}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>
                  )}
                </div>
              )}
              <div className="absolute inset-0 rounded-2xl flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/50">
                <Camera className="w-5 h-5 text-white mb-0.5" />
                <span className="text-[9px] font-bold text-white text-center leading-tight px-1">Upload photo</span>
              </div>
              <input ref={avatarFileRef} type="file" accept="image/jpeg,image/png,image/webp,image/jpg" className="hidden"
                onChange={e => handleAvatarFile(e.target.files?.[0])} />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-green-500 ring-2 ring-white shadow-sm" />
            </div>
            <div className="flex items-center gap-2 pb-1">
              {completion >= 100 && (
                <span className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full"
                  style={{ backgroundColor: `${gold}15`, color: gold }}>
                  <CheckCircle className="w-3 h-3" /> Profile Complete
                </span>
              )}
              <button onClick={handleSave}
                className="flex items-center gap-1.5 text-sm font-bold px-5 py-2.5 rounded-full text-white transition-all"
                style={{ backgroundColor: saved ? '#16a34a' : darkPurple }}>
                {saved ? <><CheckCircle className="w-4 h-4" /> Saved!</> : <><Save className="w-4 h-4" /> Save Profile</>}
              </button>
            </div>
          </div>

          <p className="text-[10px] mb-4 -mt-2" style={{ color: 'rgba(15,0,32,0.35)' }}>
            Upload a real photo of yourself — no logos, AI-generated or stock images.
          </p>

          <div className="mb-4">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h2 className="text-xl font-black text-brand-dark">{profile.nickname || <span className="text-brand-dark/25 font-normal italic text-base">No name set</span>}</h2>
              {profile.handle && <span className="text-sm text-brand-dark/40">{profile.handle}</span>}
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1"
                style={{
                  backgroundColor: profile.availableForHire ? '#22c55e18' : 'rgba(15,0,32,0.4)12',
                  color: profile.availableForHire ? '#16a34a' : 'rgba(15,0,32,0.4)',
                  border: `1px solid ${profile.availableForHire ? '#22c55e40' : '#e5e7eb'}`,
                }}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: profile.availableForHire ? '#22c55e' : 'rgba(15,0,32,0.4)' }} />
                {profile.availableForHire ? 'Available for hire' : 'Not available'}
              </span>
            </div>
            <div className="flex items-center gap-3 flex-wrap text-xs text-brand-dark/50 mb-3">
              <span className="flex items-center gap-1">
                {[1,2,3,4,5].map(i => (
                  <Star key={i} className="w-3.5 h-3.5" style={{ color: i <= Math.round(profile.rating) ? '#D4AF37' : '#e5e7eb' }} fill={i <= Math.round(profile.rating) ? '#D4AF37' : 'none'} />
                ))}
                <span className="font-bold text-brand-dark ml-0.5">{profile.rating.toFixed(1)}</span>
                <span className="text-brand-dark/30">/ 5</span>
              </span>
              {profile.niches.length > 0 && profile.niches.map(n => (
                <span key={n} className="flex items-center gap-1"><Tag className="w-3 h-3" />{n}</span>
              ))}
              {profile.location && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{profile.location}</span>}
              {profile.website && (
                <a href={profile.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:underline" style={{ color: purple }}>
                  <Globe className="w-3 h-3" />{profile.website.replace(/^https?:\/\//, '')}
                </a>
              )}
            </div>
            {(profile.talentTypes.length > 0 || profile.contentStyles.length > 0) && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                {profile.talentTypes.map(t => (
                  <span key={t} className="text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: darkPurple, color: 'white' }}>{t}</span>
                ))}
                {profile.contentStyles.map(s => (
                  <span key={s} className="text-[11px] font-medium px-2.5 py-1 rounded-full" style={{ backgroundColor: `${purple}15`, color: darkPurple, border: `1px solid ${purple}30` }}>{s}</span>
                ))}
              </div>
            )}
            {profile.bio
              ? <p className="text-sm text-brand-dark/60 leading-relaxed">{profile.bio}</p>
              : (
                <button onClick={() => navigate('/creator/settings')}
                  className="text-xs font-semibold flex items-center gap-1" style={{ color: purple }}>
                  <Edit3 className="w-3 h-3" /> Add bio in Profile Settings
                </button>
              )}
            {profile.hashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {profile.hashtags.map(h => (
                  <span key={h} className="text-[11px] text-brand-dark/40">#{h}</span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Social Media */}
      <div className="rounded-2xl p-6 shadow-sm" style={{ border: '1px solid #e9d5ff', backgroundColor: 'white' }}>
        <div className="flex items-center justify-between mb-5">
          <p className="font-bold text-brand-dark">Social Media</p>
          <p className="text-[10px] text-brand-dark/30">Connect to import followers & engagement</p>
        </div>
        <div className="space-y-3">
          {profile.socials.map((s, i) => {
            const Icon = PlatformIcons[s.platform]
            const isConnecting = connecting === i
            return (
              <div key={i} className="rounded-2xl p-4 flex items-center gap-4 transition-all"
                style={{
                  backgroundColor: s.connected ? `${s.color}08` : 'rgba(124,58,237,0.04)',
                  border: s.connected ? `1px solid ${s.color}30` : '1px solid #e9d5ff',
                }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: s.connected ? `${s.color}15` : '#ede9fe' }}>
                  <Icon />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-brand-dark font-semibold text-sm">{s.platform}</p>
                  {s.connected ? (
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      <span className="text-xs text-brand-dark/50">{s.handle}</span>
                      <span className="flex items-center gap-1 text-xs font-bold" style={{ color: s.color }}>
                        <Users className="w-3 h-3" /> {s.followers}
                      </span>
                      <span className="text-xs text-brand-dark/40">{s.engagement} eng.</span>
                    </div>
                  ) : (
                    <p className="text-brand-dark/30 text-xs mt-0.5">Not connected</p>
                  )}
                </div>
                {s.connected ? (
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <BadgeCheck className="w-4 h-4" style={{ color: s.color }} />
                    <button onClick={() => disconnectSocial(i)}
                      className="text-[10px] font-semibold text-brand-dark/30 hover:text-red-400 transition-colors">
                      Disconnect
                    </button>
                  </div>
                ) : (
                  <button onClick={() => connectSocial(i)} disabled={isConnecting}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-full text-white flex-shrink-0 disabled:opacity-60"
                    style={{ backgroundColor: s.color }}>
                    {isConnecting
                      ? <span className="w-3 h-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      : <Link2 className="w-3 h-3" />}
                    {isConnecting ? 'Connecting…' : 'Connect'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      </div>{/* end lg:grid */}
    </div>
  )
}
