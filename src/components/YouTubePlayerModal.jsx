import { useEffect } from 'react'
import { X } from 'lucide-react'
import { youTubeEmbed } from '../utils/youtube'

// Plays a YouTube video in an on-page overlay. Closes on ✕, backdrop click or Escape.
// `children` renders under the player (e.g. a "View profile" button).
export default function YouTubePlayerModal({ videoId, title, subtitle, onClose, children }) {
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10,0,25,0.85)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Video'}
    >
      <div className="w-full max-w-3xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3 gap-3">
          <div className="min-w-0">
            {title && <p className="text-white font-bold truncate">{title}</p>}
            {subtitle && <p className="text-white/50 text-xs truncate">{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="Close video"
            className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-white"
            style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="w-full rounded-2xl overflow-hidden bg-black" style={{ aspectRatio: '16/9' }}>
          <iframe
            src={youTubeEmbed(videoId, { autoplay: true })}
            // the site sends Referrer-Policy: no-referrer; YouTube needs a referrer (Error 153)
            referrerPolicy="strict-origin-when-cross-origin"
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            title={title || 'YouTube video'}
          />
        </div>
        {children && <div className="flex justify-center mt-4">{children}</div>}
      </div>
    </div>
  )
}
