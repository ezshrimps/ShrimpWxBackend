-- Run this in Supabase → SQL Editor

-- 1. wx_users: one row per WeChat user
CREATE TABLE IF NOT EXISTS wx_users (
  id         SERIAL PRIMARY KEY,
  open_id    TEXT UNIQUE NOT NULL,
  credits    INTEGER NOT NULL DEFAULT 50,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. wx_activation_codes: redeemable codes you create manually
CREATE TABLE IF NOT EXISTS wx_activation_codes (
  id           SERIAL PRIMARY KEY,
  code         TEXT UNIQUE NOT NULL,
  credits      INTEGER NOT NULL DEFAULT 50,
  redeemed_by  TEXT REFERENCES wx_users(open_id),
  redeemed_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Example: insert an activation code worth 100 credits
-- INSERT INTO wx_activation_codes (code, credits) VALUES ('SHRIMP2024', 100);
