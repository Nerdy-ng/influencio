-- payout_account_registrations: authoritative server-set record of verified payout accounts.
--
-- registered_at is set by DEFAULT NOW() at INSERT time and is immutable — no UPDATE policy.
-- Only the service role (resolve-bank-account edge function) can INSERT rows.
-- Authenticated users (creators) can only SELECT and DELETE their own rows.
--
-- grandfathered = true marks accounts that pre-existed this security feature so they bypass
-- the 24-hour cooling-off period without requiring a fabricated backdated timestamp.

CREATE TABLE IF NOT EXISTS payout_account_registrations (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  account_number  TEXT        NOT NULL,
  bank_code       TEXT        NOT NULL DEFAULT '',
  bank_name       TEXT        NOT NULL DEFAULT '',
  account_name    TEXT        NOT NULL DEFAULT '',
  registered_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  grandfathered   BOOLEAN     NOT NULL DEFAULT FALSE,
  CONSTRAINT uq_payout_account_registration UNIQUE (user_id, account_number)
);

ALTER TABLE payout_account_registrations ENABLE ROW LEVEL SECURITY;

-- Creators can read their own registrations (e.g. to show lock status in UI)
DROP POLICY IF EXISTS "payout_account_registrations_read_own" ON payout_account_registrations;
CREATE POLICY "payout_account_registrations_read_own"
  ON payout_account_registrations FOR SELECT
  USING (auth.uid() = user_id);

-- Creators can delete their own registrations (account removal from payout settings)
DROP POLICY IF EXISTS "payout_account_registrations_delete_own" ON payout_account_registrations;
CREATE POLICY "payout_account_registrations_delete_own"
  ON payout_account_registrations FOR DELETE
  USING (auth.uid() = user_id);

-- No INSERT policy for authenticated users — only service role (resolve-bank-account) can INSERT.
-- No UPDATE policy at all — registered_at and grandfathered are immutable after creation.


-- ── Backfill existing accounts as grandfathered ───────────────────────────────
-- registered_at is accurate (this migration's execution time), not fabricated.
-- grandfathered = true exempts them from the 24-hour cooling-off period.
INSERT INTO payout_account_registrations (user_id, account_number, bank_code, bank_name, account_name, grandfathered)
SELECT
  p.id                              AS user_id,
  acc->>'accountNumber'             AS account_number,
  COALESCE(acc->>'bankCode',    '') AS bank_code,
  COALESCE(acc->>'bankName',    '') AS bank_name,
  COALESCE(acc->>'accountName', '') AS account_name,
  true                              AS grandfathered
FROM profiles p,
     jsonb_array_elements(p.payout_accounts) AS acc
WHERE jsonb_typeof(p.payout_accounts) = 'array'
  AND (acc->>'accountNumber') IS NOT NULL
  AND (acc->>'accountNumber') <> ''
ON CONFLICT (user_id, account_number) DO NOTHING;


-- ── Update payout_requests INSERT RLS ─────────────────────────────────────────
-- Enforce that the account being requested was registered server-side AND is
-- either grandfathered or at least 24 hours old.
--
-- Column note: admin_features.sql references creator_id, but all production code
-- (TalentDashboard.jsx, TransactionsTab.jsx, rubies-webhook) uses user_id. Using
-- user_id here, consistent with every INSERT and query in the codebase.
DROP POLICY IF EXISTS "payout_requests_insert" ON payout_requests;
CREATE POLICY "payout_requests_insert"
  ON payout_requests FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM payout_account_registrations par
      WHERE par.user_id        = auth.uid()
        AND par.account_number = payout_requests.account_number
        AND (
          par.grandfathered = true
          OR par.registered_at <= NOW() - INTERVAL '24 hours'
        )
    )
  );
