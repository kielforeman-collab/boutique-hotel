-- Audit #2 F6 low sweep.
-- No live Supabase project exists yet; this joins the clean-install
-- sequence (setup wizard concatenates migrations in filename order).

-- D5: yesterday check-in grace becomes a configurable admin option,
-- default on (preserves the previous hardcoded behaviour).
ALTER TABLE public.hotel_settings
  ADD COLUMN IF NOT EXISTS allow_yesterday_checkin_grace BOOLEAN NOT NULL DEFAULT TRUE;

-- Scheduled-messages cron: record when the concierge email actually went
-- out so a failed dispatch after the message insert can be retried on the
-- next cron run instead of being masked by the dedupe index.
ALTER TABLE public.booking_messages
  ADD COLUMN IF NOT EXISTS email_sent_at TIMESTAMPTZ;
