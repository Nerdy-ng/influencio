// Welcome email for a newly registered user. Previously anyone could POST any address and have a
// Brandior-branded email sent to it (an open relay). Now: the caller must be signed in (Supabase access token,
// verified with Supabase Auth); the email goes only to that account's own address (any address in the body is
// ignored); only for accounts created within the last 24 hours; and the name is HTML-escaped. Configuration is
// read per request and a missing key fails closed (503).
const FROM = 'Brandior <support@brandior.africa>'
const NEW_ACCOUNT_MS = 24 * 60 * 60 * 1000

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

async function sendEmail(to, subject, html, apiKey, fetchFn = fetch) {
  const res = await fetchFn('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: FROM, to: [to], subject, html }),
  })
  if (!res.ok) throw new Error(`Resend responded ${res.status}`)
  return res.json()
}

function emailWrapper(headerBg, content) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="color-scheme" content="light"/>
  <style>
    :root { color-scheme: light only; }
    body { margin:0; padding:0; background:#f4f4f5; font-family:'Helvetica Neue',Arial,sans-serif; -webkit-text-size-adjust:100%; }
    @media only screen and (max-width:600px) {
      .card { padding: 28px 20px 24px !important; }
      h1 { font-size: 20px !important; }
    }
  </style>
</head>
<body bgcolor="#f4f4f5" style="background:#f4f4f5;margin:0;padding:0;">
  <table width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f4f5" style="background:#f4f4f5;padding:0 0 40px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
        <tr><td align="center" bgcolor="${headerBg}" style="background:${headerBg};padding:24px 20px;">
          <img src="https://www.brandior.africa/logo.png" alt="Brandior" width="140" style="display:block;height:auto;max-width:140px;"/>
        </td></tr>
        <tr><td class="card" bgcolor="#ffffff" style="background:#ffffff;padding:40px 36px 36px;">
          ${content}
        </td></tr>
        <tr><td align="center" bgcolor="#f4f4f5" style="padding-top:24px;">
          <p style="color:#9ca3af;font-size:12px;line-height:1.7;margin:0;">
            © 2026 Brandior · Made in Africa 🌍<br/>
            <a href="mailto:support@brandior.africa" style="color:#9ca3af;text-decoration:none;">support@brandior.africa</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

function talentWelcomeEmail(firstName) {
  return emailWrapper('#1a0040', `
    <h1 style="color:#1a0040;font-size:22px;font-weight:900;margin:0 0 16px;line-height:1.4;">
      Welcome to Brandior, ${firstName}! Your creator journey starts now. 🎉
    </h1>
    <p style="color:#374151;font-size:15px;line-height:1.8;margin:0 0 20px;">
      Your account is live. You're now part of Africa's fastest-growing creator marketplace — where real brands come to find real talent.
    </p>
    <p style="color:#FF6B9D;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 14px;">
      Get started in 3 steps
    </p>
    <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:26px;">
      <tr><td style="padding:10px 0;color:#374151;font-size:15px;line-height:1.6;vertical-align:top;">
        <span style="color:#FF6B9D;font-weight:900;">1.</span>&nbsp; <strong>Complete your profile</strong> — add your bio, niche, and social accounts so brands can find you
      </td></tr>
      <tr><td style="padding:10px 0;color:#374151;font-size:15px;line-height:1.6;vertical-align:top;">
        <span style="color:#FF6B9D;font-weight:900;">2.</span>&nbsp; <strong>Set your rates</strong> — tell brands what you charge for posts, reels, and videos
      </td></tr>
      <tr><td style="padding:10px 0;color:#374151;font-size:15px;line-height:1.6;vertical-align:top;">
        <span style="color:#FF6B9D;font-weight:900;">3.</span>&nbsp; <strong>Browse open campaigns</strong> — apply to brand jobs that match your audience
      </td></tr>
    </table>
    <table cellpadding="0" cellspacing="0" style="margin-bottom:26px;">
      <tr><td>
        <a href="https://app.brandior.africa/dashboard"
          style="background:#FF6B9D;color:#fff;font-size:14px;font-weight:700;padding:14px 28px;border-radius:100px;text-decoration:none;display:inline-block;">
          Go to My Dashboard →
        </a>
      </td></tr>
    </table>
    <p style="color:#374151;font-size:15px;line-height:1.8;margin:0;">
      Any questions? Reply to this email — we read everything.<br/><br/>
      <strong style="color:#FF6B9D;">The Brandior Team 💜</strong>
    </p>
  `)
}

function brandWelcomeEmail(firstName) {
  return emailWrapper('#1a0040', `
    <h1 style="color:#1a0040;font-size:22px;font-weight:900;margin:0 0 16px;line-height:1.4;">
      Welcome to Brandior, ${firstName}! Africa's top creators are ready for you. 🚀
    </h1>
    <p style="color:#374151;font-size:15px;line-height:1.8;margin:0 0 20px;">
      Your brand account is live. You can now discover, connect with, and run campaigns with verified African creators — all in one place.
    </p>
    <p style="color:#7c3aed;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 14px;">
      Get your first campaign running
    </p>
    <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:26px;">
      <tr><td style="padding:10px 0;color:#374151;font-size:15px;line-height:1.6;vertical-align:top;">
        <span style="color:#c084fc;font-weight:900;">1.</span>&nbsp; <strong>Browse the marketplace</strong> — search creators by niche, platform, and follower count
      </td></tr>
      <tr><td style="padding:10px 0;color:#374151;font-size:15px;line-height:1.6;vertical-align:top;">
        <span style="color:#c084fc;font-weight:900;">2.</span>&nbsp; <strong>Post a job</strong> — describe your campaign and let creators apply to you
      </td></tr>
      <tr><td style="padding:10px 0;color:#374151;font-size:15px;line-height:1.6;vertical-align:top;">
        <span style="color:#c084fc;font-weight:900;">3.</span>&nbsp; <strong>Pay securely</strong> — funds are held in escrow and released when work is approved
      </td></tr>
    </table>
    <table cellpadding="0" cellspacing="0" style="margin-bottom:26px;">
      <tr><td>
        <a href="https://app.brandior.africa/brand-dashboard"
          style="background:#7c3aed;color:#fff;font-size:14px;font-weight:700;padding:14px 28px;border-radius:100px;text-decoration:none;display:inline-block;">
          Go to My Dashboard →
        </a>
      </td></tr>
    </table>
    <p style="color:#374151;font-size:15px;line-height:1.8;margin:0;">
      Need help? Reply to this email — we're here.<br/><br/>
      <strong style="color:#c084fc;">The Brandior Team 💜</strong>
    </p>
  `)
}

/** Verifies the Supabase access token and returns the user ({ id, email, created_at }) or null. */
async function verifiedUser(authHeader, url, anonKey, fetchFn) {
  if (!authHeader?.startsWith('Bearer ')) return null
  try {
    const r = await fetchFn(`${url}/auth/v1/user`, { headers: { apikey: anonKey, Authorization: authHeader } })
    if (!r.ok) return null
    const u = await r.json()
    return u?.id && u?.email ? u : null
  } catch {
    return null
  }
}

export function createHandler({ env = process.env, fetchFn = fetch, now = () => Date.now() } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
    const url = env.SUPABASE_URL, anonKey = env.SUPABASE_ANON_KEY, resendKey = env.RESEND_API_KEY
    if (!url || !anonKey || !resendKey) return res.status(503).json({ error: 'not_configured' })

    const user = await verifiedUser(req.headers?.authorization, url, anonKey, fetchFn)
    if (!user) return res.status(401).json({ error: 'unauthorized' })
    if (!user.email_confirmed_at && !user.confirmed_at) return res.status(403).json({ error: 'email_not_confirmed' })
    if (!user.created_at || now() - new Date(user.created_at).getTime() > NEW_ACCOUNT_MS) {
      return res.status(409).json({ error: 'welcome_window_closed' })
    }

    try {
      const { name, role } = req.body ?? {}
      if (role !== 'talent' && role !== 'brand') return res.status(400).json({ error: 'role must be talent or brand' })
      const firstName = escapeHtml(String(name ?? '').trim().split(/\s+/)[0]?.slice(0, 40) || 'there')
      const isTalent = role === 'talent'

      const html = isTalent ? talentWelcomeEmail(firstName) : brandWelcomeEmail(firstName)
      const subject = isTalent
        ? `Welcome to Brandior, ${firstName} — your dashboard is ready 🎉`
        : `Welcome to Brandior, ${firstName} — find your first creator 🚀`

      await sendEmail(user.email, subject, html, resendKey, fetchFn)
      return res.status(200).json({ ok: true })
    } catch (err) {
      console.error('[send-welcome-email] error:', err)
      return res.status(500).json({ error: 'Could not send the email' })
    }
  }
}

export default createHandler()
