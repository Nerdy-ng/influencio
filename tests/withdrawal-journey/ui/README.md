# Withdrawal journey: UI test with every backend call mocked

This test runs the real website in Chromium. Every Supabase call is answered by a mock, and anything that tries to reach a real Supabase or Brandior host fails the run. No real BVN, NIN, KYC, payment or payout is possible.

```
VITE_SUPABASE_URL=https://mock-supabase.invalid VITE_SUPABASE_ANON_KEY=mock vite --port 5219 --strictPort --host 127.0.0.1
# in a separate folder (not a website dependency): npm i playwright-core@1.49.1
CHROME_EXE="<path to Chrome for Testing>" node journey-ui.mjs
```

| Test | Checks |
|---|---|
| U1 | Wallet page: ₦0 card with no text; opening it makes no KYC call and no withdrawal request |
| U2 / U3 | Withdraw with no earnings, or with earnings in the 7-day hold, shows a message only (with the hold date) |
| U4 / U5 | Restricted creator → "Withdrawals are paused"; brand → "Withdrawal unavailable"; no KYC |
| U6 | Eligible and unverified: the full flow. Deadline shown; BVN and NIN first (a missing legal name is refused before any call); the IdentifyOrg check runs only after that, in a new tab; once verified the withdraw form opens. No payout is submitted |
| U7 | A verified creator goes straight to the withdraw form |
| U8 | Settings, payout settings, profile, workspace switch and pitches make no KYC call; the pitch-pack modal is card-only until verified |
