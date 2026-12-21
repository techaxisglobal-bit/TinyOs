-- TinyOs Push Notifications System (Multi-Device Tokens + Event Metadata)
-- Safe and idempotent; depends only on core schema (202612060001) and notifications compatibility columns (202612110002).

-- 1. Multi-device Expo push token registry
CREATE TABLE IF NOT EXISTS public.push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  expo_push_token TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  device_name TEXT,
  app_version TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, expo_push_token)
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_user_active
  ON public.push_tokens(user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_push_tokens_org_active
  ON public.push_tokens(organization_id, is_active);

CREATE INDEX IF NOT EXISTS idx_push_tokens_token
  ON public.push_tokens(expo_push_token);

ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

-- Strict owner-only access: users may only view/register/deactivate their own device tokens.
DROP POLICY IF EXISTS push_tokens_select_own ON public.push_tokens;
CREATE POLICY push_tokens_select_own ON public.push_tokens
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS push_tokens_insert_own ON public.push_tokens;
CREATE POLICY push_tokens_insert_own ON public.push_tokens
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS push_tokens_update_own ON public.push_tokens;
CREATE POLICY push_tokens_update_own ON public.push_tokens
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS push_tokens_delete_own ON public.push_tokens;
CREATE POLICY push_tokens_delete_own ON public.push_tokens
  FOR DELETE USING (user_id = auth.uid());

-- 2. Notification event metadata column
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS event_key TEXT;

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications(user_id, created_at DESC);

-- Ensure self-service read and mark-read policies exist
DROP POLICY IF EXISTS notifications_select_self ON public.notifications;
CREATE POLICY notifications_select_self ON public.notifications
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 3. Backfill existing single-device tokens from public.users into public.push_tokens
INSERT INTO public.push_tokens (
  user_id,
  organization_id,
  expo_push_token,
  platform,
  is_active,
  last_seen_at
)
SELECT
  u.id,
  u.organization_id,
  u.expo_push_token,
  CASE
    WHEN u.expo_push_token ILIKE '%ios%' THEN 'ios'
    ELSE 'android'
  END,
  true,
  now()
FROM public.users u
WHERE u.expo_push_token IS NOT NULL
  AND length(trim(u.expo_push_token)) > 0
ON CONFLICT (user_id, expo_push_token) DO NOTHING;

-- 4. Keep updated_at current on push_tokens updates
CREATE OR REPLACE FUNCTION public.touch_push_tokens_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_push_tokens_updated_at ON public.push_tokens;
CREATE TRIGGER trg_push_tokens_updated_at
  BEFORE UPDATE ON public.push_tokens
  FOR EACH ROW EXECUTE FUNCTION public.touch_push_tokens_updated_at();
