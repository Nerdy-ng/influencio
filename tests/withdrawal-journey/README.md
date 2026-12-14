# Withdrawal-only KYC journey test (isolated only)

This test runs the website's real `src/lib/withdrawalVerification.js` against an **isolated** Postgres + PostgREST. Never point it at production.

The isolated database must have the live definitions of `request_withdrawal`, `my_withdrawal_verification_status`, `creator_can_start_verification` and their helpers (brandior-mobile migration `20261211090000`).

```
ISO_REST=http://127.0.0.1:<postgrest-port> ISO_JWT_SECRET=<local secret> \
ISO_PG="-h 127.0.0.1 -p <pg-port> -U supabase_admin -d <db>" \
deno test --no-check --allow-all --import-map=import_map.json journey.test.ts
```

| Test | Checks |
|---|---|
| J01–J03 | Brands, creators with no earnings and creators whose earnings are still on hold can never start KYC |
| J04 | Earnings past the 7-day hold: KYC stays closed until Withdraw is pressed. Then the request opens for 7 days, BVN comes first and stage order is enforced. Pressing again reuses the same request |
| J05–J06 | Restricted and suspended creators are refused |
| J07 | A fully verified creator goes straight to the withdraw form |
| J08–J09 | Lowercase `talent` is treated as a creator; signed-out visitors are refused |
| J10 | Balances, verification records and earnings are unchanged |
