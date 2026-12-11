-- Audit #2 F5a (B9 / Dec 7 A5): shared Postgres rate-limit store.
--
-- The rate limiter was a per-instance in-memory Map keyed on spoofable
-- x-forwarded-for, and it had become load-bearing for voucher
-- validate/purchase, waitlist, pre-checkin, and messaging. On Vercel each
-- instance counted separately, so the effective limit scaled with instance
-- count. D4 decision: Postgres table via Supabase (no new vendor, works in
-- Local Dev Mode through the adapter).
--
-- Fixed-window counters: one row per key, window anchored at first hit,
-- count increments atomically via INSERT ... ON CONFLICT DO UPDATE.
-- Expired rows are reclaimed in place on next hit and swept daily by
-- purge_expired_rate_limits() from the pre-arrival cron.

CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL DEFAULT now()
);

-- Deny-by-default: no policies, service-role RPC access only.
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS api_rate_limits_expires_at_idx
  ON public.api_rate_limits (expires_at);

CREATE OR REPLACE FUNCTION public.check_and_increment_rate_limit(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_row public.api_rate_limits%ROWTYPE;
BEGIN
  INSERT INTO public.api_rate_limits AS rl (key, window_start, request_count, expires_at)
  VALUES (p_key, v_now, 1, v_now + make_interval(secs => p_window_seconds))
  ON CONFLICT (key) DO UPDATE SET
    window_start = CASE WHEN rl.expires_at <= v_now THEN v_now ELSE rl.window_start END,
    request_count = CASE WHEN rl.expires_at <= v_now THEN 1 ELSE rl.request_count + 1 END,
    expires_at = CASE
      WHEN rl.expires_at <= v_now THEN v_now + make_interval(secs => p_window_seconds)
      ELSE rl.expires_at
    END
  RETURNING * INTO v_row;

  IF v_row.request_count > p_max THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'retry_after_seconds',
        GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_row.expires_at - v_now)))::integer)
    );
  END IF;

  RETURN jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_increment_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_rate_limit(text, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.purge_expired_rate_limits()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM public.api_rate_limits WHERE expires_at <= now();
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_rate_limits() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_rate_limits() TO service_role;
