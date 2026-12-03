import { useState, useEffect, useCallback, useRef } from 'react'
import { Play, BadgeCheck } from 'lucide-react'
import { getSectionContent } from '../utils/cmsContent'
import { supabase } from '../lib/supabase'
import { getYouTubeId, youTubeThumb } from '../utils/youtube'
import YouTubePlayerModal from './YouTubePlayerModal'
import { creatorPath } from '../utils/creatorPath'

const APP_URL = 'https://app.brandior.africa'
const MIN_CARDS = 6

// Sample cards — only used to fill the strip until enough real creators have a featured video.
const sampleTalents = [
  { name: 'Amara Osei',   handle: '@amaraosei',  niche: 'Beauty & Skincare', location: 'Lagos, NG',   followers: '284K', engagement: '6.4%', verified: true,  initials: 'AO', accent: '#F72585' },
  { name: 'Jordan Malik', handle: '@jordanmalik', niche: 'Fitness & Health',  location: 'Accra, GH',   followers: '512K', engagement: '4.8%', verified: true,  initials: 'JM', accent: '#F72585' },
  { name: 'Priya Kapoor', handle: '@priyakapoor', niche: 'Food & Travel',     location: 'Nairobi, KE', followers: '97K',  engagement: '9.1%', verified: false, initials: 'PK', accent: '#D4AF37' },
  { name: 'Leon Dubois',  handle: '@leondubois',  niche: 'Tech & Gaming',     location: 'Nairobi, KE', followers: '1.2M', engagement: '3.2%', verified: true,  initials: 'LD', accent: '#F72585' },
  { name: 'Sofia Reyes',  handle: '@sofiareyes',  niche: 'Fashion & Style',   location: 'Accra, GH',   followers: '178K', engagement: '7.6%', verified: true,  initials: 'SR', accent: '#F72585' },
  { name: 'Kwame Asante', handle: '@kwameasante', niche: 'Comedy & Skits',    location: 'Kumasi, GH',  followers: '890K', engagement: '8.3%', verified: true,  initials: 'KA', accent: '#D4AF37' },
]

const ACCENTS = ['#F72585', '#D4AF37']

function formatCount(n) {
  if (!n || n <= 0) return null
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return String(n)
}

function initialsOf(name) {
  return String(name || 'C').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

// Real creators who chose a featured video on their portfolio (profiles.featured_video).
async function loadFeaturedCreators() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, handle, location, niches, identity_verified, total_followers, avg_engagement, featured_video, portfolio_hidden')
    .eq('has_creator_access', true)
    .not('featured_video', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(12)
  if (error || !data) return []
  return data
    .filter(p => !p.portfolio_hidden && p.full_name?.trim())
    .map((p, i) => {
      const videoId = getYouTubeId(p.featured_video)
      if (!videoId) return null
      const engagement = Number(p.avg_engagement) > 0 ? `${Number(p.avg_engagement).toFixed(1).replace(/\.0$/, '')}%` : null
      return {
        id: p.id,
        name: p.full_name.trim(),
        handle: p.handle ? `@${p.handle}` : '',   // display; creatorPath() strips the @
        niche: (p.niches || [])[0] || 'Creator',
        location: p.location || '',
        followers: formatCount(p.total_followers),
        engagement,
        verified: !!p.identity_verified,
        initials: initialsOf(p.full_name),
        accent: ACCENTS[i % ACCENTS.length],
        videoId,
      }
    })
    .filter(Boolean)
}

// Silent preview: allowed unless the visitor prefers reduced motion or has data-saver on.
function previewsAllowed() {
  if (typeof window === 'undefined') return false
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
  if (navigator.connection?.saveData) return false
  return typeof IntersectionObserver !== 'undefined'
}

function previewSrc(id) {
  const p = new URLSearchParams({
    autoplay: '1', mute: '1', loop: '1', playlist: id, controls: '0', playsinline: '1',
    modestbranding: '1', rel: '0', iv_load_policy: '3', disablekb: '1', fs: '0',
  })
  return `https://www.youtube-nocookie.com/embed/${id}?${p}`
}

function TalentCard({ c, onPlay }) {
  const playable = !!c.videoId
  const Wrapper = playable ? 'button' : 'div'
  const cardRef = useRef(null)
  const [inView, setInView] = useState(false)
  const [previewReady, setPreviewReady] = useState(false)

  // Only cards that are mostly on screen play their muted preview; off-screen ones unload.
  useEffect(() => {
    if (!playable || !previewsAllowed() || !cardRef.current) return
    const io = new IntersectionObserver(([entry]) => {
      setInView(entry.intersectionRatio >= 0.6)
    }, { threshold: [0, 0.6] })
    io.observe(cardRef.current)
    return () => io.disconnect()
  }, [playable])

  useEffect(() => { if (!inView) setPreviewReady(false) }, [inView])

  return (
    <Wrapper
      ref={cardRef}
      type={playable ? 'button' : undefined}
      onClick={playable ? () => onPlay(c) : undefined}
      aria-label={playable ? `Play ${c.name}'s featured video` : undefined}
      className="relative flex-shrink-0 rounded-2xl overflow-hidden group cursor-pointer text-left"
      style={{ width: '220px', height: '380px', backgroundColor: '#111' }}
    >
      {/* Featured video thumbnail / placeholder */}
      {playable && (
        <img
          src={youTubeThumb(c.videoId)}
          alt=""
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover"
          // hqdefault is 4:3 with black bars — scale slightly so the bars are cropped out
          style={{ transform: 'scale(1.35)' }}
        />
      )}

      {/* Muted, looping preview while the card is on screen. A 16:9 frame the card's height,
          centred: Shorts fill the card, widescreen videos are cropped to the middle.
          pointer-events:none keeps the click on the card (opens the full player with sound). */}
      {playable && inView && (
        <iframe
          src={previewSrc(c.videoId)}
          title=""
          aria-hidden="true"
          tabIndex={-1}
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setTimeout(() => setPreviewReady(true), 600)}
          className="absolute top-0 left-1/2 border-0 pointer-events-none transition-opacity duration-500"
          // 16:9 at the card's 380px height = 676px wide, centred over the 220px card
          style={{ width: '676px', height: '380px', transform: 'translateX(-50%) scale(1.04)', opacity: previewReady ? 1 : 0 }}
        />
      )}

      {!playable && (
        <div
          className="w-full h-full flex items-center justify-center"
          style={{ background: `linear-gradient(135deg, #111 60%, ${c.accent}18)` }}
        >
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-black text-white border-2"
            style={{ borderColor: c.accent, backgroundColor: `${c.accent}22` }}
          >
            {c.initials}
          </div>
        </div>
      )}

      {/* Gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />

      {/* Play button — on real videos it fades out while the silent preview plays (back on hover); on hover for samples */}
      <div className={`absolute inset-0 flex items-center justify-center transition-opacity duration-200 ${playable ? (previewReady ? 'opacity-0 group-hover:opacity-100' : 'opacity-90 group-hover:opacity-100') : 'opacity-0 group-hover:opacity-100'}`}>
        <div
          className="w-12 h-12 rounded-full flex items-center justify-center transition-transform group-hover:scale-110"
          style={{ backgroundColor: `${c.accent}cc` }}
        >
          <Play className="w-5 h-5 text-white fill-white ml-0.5" />
        </div>
      </div>

      {/* Top accent bar */}
      <div className="absolute top-0 left-0 right-0 h-0.5" style={{ backgroundColor: c.accent }} />

      {/* Info overlay */}
      <div className="absolute bottom-0 left-0 right-0 p-4">
        <div className="flex items-center gap-1 mb-0.5">
          <p className="text-white font-bold text-sm truncate">{c.name}</p>
          {c.verified && <BadgeCheck className="w-3.5 h-3.5 flex-shrink-0" style={{ color: c.accent }} />}
        </div>
        <p className="text-white/40 text-xs mb-2 truncate">{[c.handle, c.location].filter(Boolean).join(' · ')}</p>
        <span
          className="inline-block text-[10px] font-semibold rounded-full px-2 py-0.5 mb-3"
          style={{ color: c.accent, backgroundColor: `${c.accent}18`, border: `1px solid ${c.accent}33` }}
        >
          {c.niche}
        </span>
        {(c.followers || c.engagement) && (
          <div className="flex gap-4">
            {c.followers && (
              <div>
                <p className="text-white font-bold text-xs">{c.followers}</p>
                <p className="text-white/30 text-[9px] uppercase tracking-wide">Followers</p>
              </div>
            )}
            {c.engagement && (
              <div>
                <p className="text-xs font-bold" style={{ color: c.accent }}>{c.engagement}</p>
                <p className="text-white/30 text-[9px] uppercase tracking-wide">Eng. Rate</p>
              </div>
            )}
          </div>
        )}
      </div>
    </Wrapper>
  )
}

export default function TalentShowcase() {
  const [cms, setCms] = useState(() => getSectionContent('landing', 'showcase'))
  const [featured, setFeatured] = useState([])
  const [playing, setPlaying] = useState(null)
  const closeVideo = useCallback(() => setPlaying(null), [])

  useEffect(() => {
    const handler = e => {
      if (e.detail?.page === 'landing') setCms(getSectionContent('landing', 'showcase'))
    }
    window.addEventListener('brandiór:cms-update', handler)
    return () => window.removeEventListener('brandiór:cms-update', handler)
  }, [])

  useEffect(() => {
    let alive = true
    loadFeaturedCreators().then(list => { if (alive) setFeatured(list) }).catch(() => {})
    return () => { alive = false }
  }, [])

  // Real creators first; sample cards only fill the strip up to MIN_CARDS.
  const talents = [...featured, ...sampleTalents.slice(0, Math.max(0, MIN_CARDS - featured.length))]
  // duplicate for seamless infinite loop
  const allTalents = [...talents, ...talents]

  return (
    <section id="talents" className="py-28 overflow-hidden" style={{ background: 'linear-gradient(135deg, #f3eeff 0%, #e8d5ff 100%)' }}>
      <div className="max-w-7xl mx-auto px-6 mb-14">
        <div className="flex flex-col items-center">
          <div className="w-fit">
            <p className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: '#F72585' }}>
              {cms.section_label}
            </p>
            <h2 className="text-4xl lg:text-5xl font-black leading-tight" style={{ color: '#1a0030' }}>
              {cms.section_title} <span style={{ color: '#7c3aed' }}>{cms.section_title_highlight}</span>
            </h2>
          </div>
        </div>
        <p className="text-sm mt-3 whitespace-nowrap text-center" style={{ color: '#6b21a8' }}>
          {cms.section_subtitle}
        </p>
      </div>

      <div className="flex justify-center mb-10">
        <a href="/signup?role=brand&intent=hire"
          className="inline-flex items-center gap-2 px-8 py-4 rounded-full text-sm font-bold text-white transition-all hover:scale-105"
          style={{ backgroundColor: '#7c3aed', boxShadow: '0 8px 24px rgba(124,58,237,0.35)' }}>
          {cms.cta_text}
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M5 12h14M12 5l7 7-7 7"/>
          </svg>
        </a>
      </div>

      <div className="talent-scroll-container">
        <div className="talent-scroll-track">
          {allTalents.map((c, i) => (
            <TalentCard key={`${c.id || c.handle}-${i}`} c={c} onPlay={setPlaying} />
          ))}
        </div>
      </div>

      {playing && (
        <YouTubePlayerModal
          videoId={playing.videoId}
          title={playing.name}
          subtitle={[playing.niche, playing.location].filter(Boolean).join(' · ')}
          onClose={closeVideo}
        >
          <a href={`${APP_URL}${creatorPath(playing)}`}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold text-white"
            style={{ backgroundColor: '#7c3aed' }}>
            View {playing.name.split(' ')[0]}'s profile
          </a>
        </YouTubePlayerModal>
      )}
    </section>
  )
}
