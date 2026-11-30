-- IdentifyOrg Verified Creator Badge
-- Adds identifyorg_verified flag to profiles.
-- Safe to run multiple times (IF NOT EXISTS).

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS identifyorg_verified boolean NOT NULL DEFAULT false;
