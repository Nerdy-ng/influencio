# Vercel: isolating Preview from Production

Status: **configuration guide; nothing has been changed in Vercel.** Applies to the three Vercel projects built
from this repository: `brandior` and `influencio` (the web app, repository root) and `brandior-waitlist`
(`waitlist/`).

## What was observed (2026-12-05)

- Every pushed branch gets a Preview deployment in all three projects; `main` deploys to **Production**
  automatically. Merging a PR into `main` is therefore a production release.
- Preview URLs are protected by **Vercel Authentication** (anonymous requests to `/`, `/admin`, `/admin/login`
  redirect to Vercel sign-in). Members of the Vercel team can open them.
- Which Supabase project a Preview uses could not be confirmed from outside (the build reads
  `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` at build time; there is no hard-coded fallback). If those
  variables are set for "All Environments", **Previews talk to the production database** with real sessions:
  a team member signing in on a Preview acts on production data (the server-side checks still apply, but it is
  production).
- Serverless functions under `api/` receive whatever server variables are scoped to the environment. If
  `SUPABASE_SERVICE_ROLE_KEY` is available to Preview, preview code runs with full production database rights.

## Required configuration

### 1. A separate Supabase project for previews

Create (or reuse) a staging Supabase project with the schema but no production data, and give Preview its own
values. Never point Preview at production.

### 2. Environment variable scopes (Project → Settings → Environment Variables)

| Variable | Used by | Production | Preview | Development |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | web app, waitlist (browser) | production project | **staging project** | local / staging |
| `VITE_SUPABASE_ANON_KEY` | web app, waitlist (browser) | production anon key | **staging anon key** | local / staging |
| `VITE_TURNSTILE_SITE_KEY` | web app login CAPTCHA | production site key | Cloudflare test site key (`1x00000000000000000000AA`) | test key |
| `SUPABASE_URL` | `api/*`, `waitlist/api/*` | production | **staging** | local |
| `SUPABASE_ANON_KEY` | `api/send-notification-email`, `api/send-welcome-email`, waitlist | production | **staging** | local |
| `SUPABASE_SERVICE_ROLE_KEY` | `api/analyze-dispute`, waitlist | production | **staging only, or unset** | unset |
| `ANTHROPIC_API_KEY` | `api/analyze-dispute` | production key | **unset** (or a separate low-limit key) | unset |
| `RESEND_API_KEY` | email functions | production key | **unset** (or a Resend test key that cannot send to real recipients) | unset |
| `SEND_SECRET` | waitlist `send-sallah` | set (required) | set, different value | set |
| `PHYLLO_CLIENT_ID` / `PHYLLO_CLIENT_SECRET` / `PHYLLO_ENV` | `api/phyllo-*` | production | **sandbox credentials** (`PHYLLO_ENV=sandbox`) | sandbox |
| `TIKTOK_ACCESS_TOKEN` | waitlist `tiktok-event` | production | **unset** | unset |
| `VITE_PAYSTACK_PUBLIC_KEY` | nothing (Brandior is Rubies-only) | **remove** | **remove** | remove |

Rules: a production secret is never scoped to Preview or Development; every variable a Preview needs has its own
Preview-only value; after changing scopes, redeploy the Preview so the new values are built in.

### 3. Deployment Protection (Project → Settings → Deployment Protection)

- Keep **Vercel Authentication** on for Preview deployments ("Standard Protection").
- Do not create "Shareable Links" or protection bypass tokens for payment-related previews.
- Optional: enable it for automatically generated production deployment URLs as well (custom domains stay
  public).

### 4. Production releases happen on merge

- Production Branch: `main` (unchanged). Because merging deploys, merge the payment-architecture website PR only
  at the step the backend deployment plan names (B4/B6), or temporarily set **Ignored Build Step** for
  Production during that window and release manually.
- Use **Instant Rollback** (Deployments → previous production deployment → Promote) if a release must be undone.

## How to verify after configuring

1. Open a fresh Preview deployment (signed in to Vercel). In the browser console:
   `performance.getEntriesByType('resource').map(r => r.name).filter(n => n.includes('supabase'))` — every
   Supabase host must be the **staging** project, never `ruepnwhgehcwfeekkpjb`.
2. In Vercel, Project → Settings → Environment Variables, filter by "Preview": `SUPABASE_SERVICE_ROLE_KEY`,
   `ANTHROPIC_API_KEY`, `RESEND_API_KEY` and `TIKTOK_ACCESS_TOKEN` must be absent or staging/test values.
3. Open the Preview URL in a private window: it must redirect to Vercel sign-in.
4. Repeat for all three projects.
