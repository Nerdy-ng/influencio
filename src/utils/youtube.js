// YouTube helpers shared by the portfolio, marketplace cards and the landing showcase.

// 11-character video ID from any normal YouTube link (watch, youtu.be, embed, shorts), else null.
export function getYouTubeId(url) {
  if (!url || typeof url !== 'string') return null
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=)([A-Za-z0-9_-]{11})/,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
  ]
  for (const p of patterns) {
    const m = url.match(p)
    if (m) return m[1]
  }
  return null
}

// Still image YouTube serves for every video (no API key, no player load).
export const youTubeThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

// Embed URL. The iframe must also set referrerPolicy="strict-origin-when-cross-origin"
// (the site sends Referrer-Policy: no-referrer, which YouTube rejects with Error 153).
export const youTubeEmbed = (id, { autoplay = false } = {}) =>
  `https://www.youtube.com/embed/${id}?rel=0&playsinline=1${autoplay ? '&autoplay=1' : ''}`
