import { Component } from 'react'

function isChunkError(error) {
  const msg = error?.message ?? ''
  return (
    error?.name === 'ChunkLoadError' ||
    msg.includes('dynamically imported module') ||
    msg.includes('Loading chunk') ||
    msg.includes('Failed to fetch') ||
    msg.includes('error loading')
  )
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught:', error, info)
    // Stale JS chunk after a new Vercel deploy — reload silently to get fresh files.
    if (isChunkError(error)) {
      window.location.reload()
      return
    }
    // Minified React invariant (e.g. #310 "element type undefined") often means a stale
    // inter-chunk import after a fresh deploy. Reload once; the sessionStorage flag stops loops.
    if (error?.message?.includes('Minified React error') && !sessionStorage.getItem('_render_error_reload')) {
      sessionStorage.setItem('_render_error_reload', '1')
      window.location.reload()
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center px-6" style={{ backgroundColor: '#f3eeff' }}>
          <div className="text-center max-w-sm">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ backgroundColor: '#ede9fe' }}>
              <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="#7c3aed" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <line x1="12" y1="8" x2="12" y2="12"/>
                <line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">We hit a snag</h2>
            <p className="text-gray-500 text-sm mb-6">This page didn't load correctly. It's usually temporary — try reloading.</p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => this.setState({ hasError: false, error: null })}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white transition-all"
                style={{ backgroundColor: '#4c1d95' }}
              >
                Try again
              </button>
              <button
                onClick={() => window.location.reload()}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold transition-all"
                style={{ backgroundColor: '#ede9fe', color: '#4c1d95' }}
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
