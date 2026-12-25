import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { SOCIAL_PLATFORMS, toSocialMap, cleanHandle, filledSocialCount, filledPlatformNames } from '../../lib/socials'
import { safeUrl } from '../../utils/sanitize'
import {
  Save, Camera, Upload, CheckCircle, Edit3, Star,
  Tag, MapPin, Globe, ExternalLink,
} from 'lucide-react'
import { getMyPrivateProfile } from '../../lib/profile'
import { displayLocation } from '../../lib/creatorFilterLogic'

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
  hashtags: [], contentStyles: [], availableForHire: true, tier: null, rating: 0, reviewCount: 0,
  pricing: { type: 'negotiable', rates: [] },
  portfolio: [], featuredVideo: '',
  // Manual handles, same shape the mobile app saves — see lib/socials.js
  socials: toSocialMap(null),
}

// Icons keyed by SOCIAL_PLATFORMS[].key
const SocialIcon = {
  instagram: PlatformIcons.Instagram,
  tiktok:    PlatformIcons.TikTok,
  youtube:   PlatformIcons.YouTube,
  twitter:   PlatformIcons['Twitter/X'],
  facebook:  PlatformIcons.Facebook,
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
  const [saveError, setSaveError] = useState('')
  const [loading, setLoading] = useState(true)
  // Keys in profiles.socials this page doesn't edit (e.g. legacy `role`) — preserved on save
  const socialsExtra = useRef({})
  const avatarFileRef = useRef(null)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setLoading(false); return }
      const m = user.user_metadata || {}
      setProfile(p => ({
        ...p,
        email:            user.email || p.email,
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
        socials:          toSocialMap(m.socials),
      }))
      // profiles.socials is the shared source of truth (mobile app writes it too)
      // Public fields from the table; own socials (owner-only) via get_my_private_profile()
      const [{ data: profilePub }, { data: profilePriv }] = await Promise.all([
        supabase.from('profiles').select('full_name, portfolio, avatar_url, creator_avatar_url, tier, avg_rating, review_count').eq('id', user.id).single(),
        getMyPrivateProfile(),
      ])
      const profileRow = profilePub ? { ...profilePub, socials: profilePriv?.socials ?? null } : null
      // Display name: profiles.full_name is canonical. Auth metadata (which Google sign-in
      // rewrites) is only a fallback when the profile name is empty.
      setProfile(p => ({ ...p, nickname: profileRow?.full_name?.trim() || m.full_name || m.name || m.nickname || p.nickname }))
      if (profileRow) {
        const rawSocials = profileRow.socials
        if (rawSocials && typeof rawSocials === 'object' && !Array.isArray(rawSocials)) {
          const known = new Set(SOCIAL_PLATFORMS.map(p => p.key))
          socialsExtra.current = Object.fromEntries(Object.entries(rawSocials).filter(([k]) => !known.has(k)))
        }
        setProfile(p => {
          const fromDb = toSocialMap(rawSocials)
          const hasDb = Object.values(fromDb).some(Boolean)
          return {
            ...p,
            portfolio: profileRow.portfolio?.length ? profileRow.portfolio : p.portfolio,
            avatar:    profileRow.avatar_url || profileRow.creator_avatar_url || m.avatar || p.avatar,
            tier:      profileRow.tier || null,
            rating:      Number(profileRow.avg_rating) || 0,
            reviewCount: Number(profileRow.review_count) || 0,
            socials:   hasDb ? fromDb : p.socials,
          }
        })
      }
      setLoading(false)
    })
  }, [])

  function calcCompletion(p) {
    const fields = [p.nickname, p.handle, p.location, p.bio, p.website]
    const filled = fields.filter(Boolean).length
    const socialFilled = filledSocialCount(p.socials)
    const hashScore  = p.hashtags.length  > 0 ? 1 : 0
    const talentScore = p.talentTypes.length > 0 ? 1 : 0
    const nicheScore  = p.niches.length   > 0 ? 1 : 0
    return Math.round(((filled + Math.min(socialFilled, 2) + hashScore + talentScore + nicheScore) / 11) * 100)
  }

  function setSocial(key, value) {
    setProfile(p => ({ ...p, socials: { ...p.socials, [key]: value } }))
  }

  async function handleSave() {
    setSaveError('')
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    // Normalise pasted links / @handles to bare handles before saving
    const handles = Object.fromEntries(SOCIAL_PLATFORMS.map(p => [p.key, cleanHandle(profile.socials[p.key])]))
    const socials = { ...socialsExtra.current, ...handles }
    setProfile(p => ({ ...p, socials: handles }))
    // This page only edits social handles (name/bio/location/pricing live in Profile Settings).
    // Write ONLY socials + platforms so stale auth metadata can't overwrite fields the
    // mobile app or the Settings page saved to profiles.
    const { error } = await supabase.from('profiles').update({
      socials,
      platforms: filledPlatformNames(handles),
      updated_at: new Date().toISOString(),
    }).eq('id', user.id)
    if (!error) await supabase.auth.updateUser({ data: { socials: handles } })
    if (error) { setSaveError('Could not save your profile. Please try again.'); return }
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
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
              {/* Job score: real review average, or a neutral new-creator state */}
              <span className="flex items-center gap-1">
                {profile.reviewCount > 0 ? (
                  <>
                    {[1,2,3,4,5].map(i => (
                      <Star key={i} className="w-3.5 h-3.5" style={{ color: i <= Math.round(profile.rating) ? '#D4AF37' : '#e5e7eb' }} fill={i <= Math.round(profile.rating) ? '#D4AF37' : 'none'} />
                    ))}
                    <span className="font-bold text-brand-dark ml-0.5">{profile.rating.toFixed(1)}</span>
                    <span className="text-brand-dark/30">({profile.reviewCount} review{profile.reviewCount === 1 ? '' : 's'})</span>
                  </>
                ) : (
                  <>
                    {[1,2,3,4,5].map(i => (
                      <Star key={i} className="w-3.5 h-3.5" style={{ color: '#D4AF37' }} fill="#D4AF37" />
                    ))}
                    <span className="text-brand-dark/30 ml-0.5">New, no reviews yet</span>
                  </>
                )}
              </span>
              {profile.niches.length > 0 && profile.niches.map(n => (
                <span key={n} className="flex items-center gap-1"><Tag className="w-3 h-3" />{n}</span>
              ))}
              {displayLocation(profile.location) && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{displayLocation(profile.location)}</span>}
              {safeUrl(profile.website) && (
                <a href={safeUrl(profile.website)} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:underline" style={{ color: purple }}>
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
        <div className="mb-5">
          <p className="font-bold text-brand-dark">Social Media</p>
          <p className="text-xs text-brand-dark/40 mt-0.5">Add your usernames so brands can find your pages. Then tap Save Profile.</p>
        </div>
        <div className="space-y-3">
          {SOCIAL_PLATFORMS.map(p => {
            const Icon = SocialIcon[p.key]
            const value = profile.socials[p.key] || ''
            const handle = cleanHandle(value)
            return (
              <div key={p.key} className="rounded-2xl p-3 sm:p-4 flex items-center gap-3 transition-all"
                style={{
                  backgroundColor: handle ? `${p.color}08` : 'rgba(124,58,237,0.04)',
                  border: handle ? `1px solid ${p.color}30` : '1px solid #e9d5ff',
                }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: handle ? `${p.color}15` : '#ede9fe' }}>
                  <Icon />
                </div>
                <div className="flex-1 min-w-0">
                  <label htmlFor={`social-${p.key}`} className="block text-brand-dark font-semibold text-sm">{p.label}</label>
                  <div className="flex items-center mt-1 rounded-lg bg-white" style={{ border: '1px solid #e9d5ff' }}>
                    <span className="pl-2.5 text-xs text-brand-dark/40 whitespace-nowrap select-none hidden min-[380px]:inline">{p.prefix}</span>
                    <input
                      id={`social-${p.key}`}
                      value={value}
                      onChange={e => setSocial(p.key, stripInjection(e.target.value))}
                      placeholder="username"
                      autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url"
                      maxLength={120}
                      className="flex-1 min-w-0 bg-transparent outline-none py-2 pl-1 pr-2.5 text-base sm:text-sm text-brand-dark placeholder:text-brand-dark/25"
                    />
                  </div>
                </div>
                {handle && (
                  <a href={p.base + handle} target="_blank" rel="noreferrer" aria-label={`Open ${p.label} profile`}
                    className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 hover:bg-black/5">
                    <ExternalLink className="w-4 h-4" style={{ color: p.color }} />
                  </a>
                )}
              </div>
            )
          })}
        </div>
        {saveError && <p className="text-xs text-red-500 mt-3">{saveError}</p>}
        <button onClick={handleSave}
          className="mt-4 w-full flex items-center justify-center gap-1.5 text-sm font-bold px-5 py-2.5 rounded-full text-white transition-all"
          style={{ backgroundColor: saved ? '#16a34a' : darkPurple }}>
          {saved ? <><CheckCircle className="w-4 h-4" /> Saved!</> : <><Save className="w-4 h-4" /> Save Profile</>}
        </button>
      </div>

      </div>{/* end lg:grid */}
    </div>
  )
}
