export default function LaunchBanner() {
  return (
    <div style={{
      width: '100%',
      background: 'linear-gradient(90deg, #1a0040 0%, #2d0060 50%, #1a0040 100%)',
      borderBottom: '1px solid rgba(124,58,237,0.25)',
      padding: '10px 16px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '10px',
      flexWrap: 'wrap',
    }}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', display: 'inline-block', flexShrink: 0 }} />
      <span style={{ fontSize: '0.75rem', fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#F0EBF8' }}>
        Brandior is now live —
      </span>
      <a href="https://app.brandior.africa/signup" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#c084fc', textDecoration: 'none', letterSpacing: '0.04em' }}>
        Create your free account →
      </a>
    </div>
  )
}
