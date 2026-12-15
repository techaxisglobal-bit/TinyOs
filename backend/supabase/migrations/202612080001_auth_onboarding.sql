-- TinyOs Auth & Onboarding Migration
-- Adds profiles, memberships, invite short codes, revocation, parent kiosk PIN hashing,
-- organization country/owner metadata, and strict tenant/role RLS policies.

-- ============================================================================
-- 1. EXTEND ORGANIZATIONS, USERS, ROLES & INVITES
-- ============================================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'US';

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS parent_kiosk_pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS auto_lock_minutes INTEGER NOT NULL DEFAULT 5 CHECK (auto_lock_minutes >= 0);

ALTER TABLE public.roles
  ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS site_id UUID REFERENCES public.sites(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS classroom_ids UUID[] NOT NULL DEFAULT '{}'::uuid[];

CREATE OR REPLACE FUNCTION public.generate_short_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code TEXT := '';
  i INTEGER;
BEGIN
  FOR i IN 1..6 LOOP
    code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
  END LOOP;
  RETURN code;
END;
$$;

ALTER TABLE public.invites
  ADD COLUMN IF NOT EXISTS short_code TEXT,
  ADD COLUMN IF NOT EXISTS family_id UUID,
  ADD COLUMN IF NOT EXISTS child_name_hint TEXT,
  ADD COLUMN IF NOT EXISTS delivery_channel TEXT NOT NULL DEFAULT 'email' CHECK (delivery_channel IN ('email', 'sms', 'code')),
  ADD COLUMN IF NOT EXISTS recipient_phone TEXT,
  ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

ALTER TABLE public.invites
  ALTER COLUMN short_code SET DEFAULT public.generate_short_invite_code(),
  ALTER COLUMN email DROP NOT NULL;

UPDATE public.invites
SET short_code = COALESCE(short_code, upper(substr(token, 1, 6))),
    used_at = COALESCE(used_at, redeemed_at)
WHERE short_code IS NULL OR (redeemed_at IS NOT NULL AND used_at IS NULL);

CREATE UNIQUE INDEX IF NOT EXISTS idx_invites_short_code_unique
  ON public.invites (upper(short_code))
  WHERE short_code IS NOT NULL;

-- ============================================================================
-- 2. PROFILES & MEMBERSHIPS TABLES (Kept in sync with users & roles)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  phone TEXT,
  avatar TEXT,
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'es')),
  biometric_enabled BOOLEAN NOT NULL DEFAULT false,
  auto_lock_minutes INTEGER NOT NULL DEFAULT 5 CHECK (auto_lock_minutes >= 0),
  parent_kiosk_pin_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('parent', 'teacher', 'director')),
  is_owner BOOLEAN NOT NULL DEFAULT false,
  site_id UUID REFERENCES public.sites(id) ON DELETE SET NULL,
  classroom_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, organization_id, role)
);

-- Backfill profiles and memberships from existing users/roles rows
INSERT INTO public.profiles (id, organization_id, name, phone, avatar, locale, biometric_enabled, auto_lock_minutes, parent_kiosk_pin_hash)
SELECT id, organization_id, full_name, phone, avatar_url, locale, biometric_enabled, auto_lock_minutes, parent_kiosk_pin_hash
FROM public.users
ON CONFLICT (id) DO UPDATE SET
  organization_id = EXCLUDED.organization_id,
  name = EXCLUDED.name,
  phone = EXCLUDED.phone,
  avatar = EXCLUDED.avatar,
  locale = EXCLUDED.locale,
  biometric_enabled = EXCLUDED.biometric_enabled,
  auto_lock_minutes = EXCLUDED.auto_lock_minutes;

INSERT INTO public.memberships (user_id, organization_id, role, is_owner, site_id, classroom_ids, status)
SELECT r.user_id, r.organization_id, r.role, r.is_owner, r.site_id, r.classroom_ids, r.status
FROM public.roles r
ON CONFLICT (user_id, organization_id, role) DO NOTHING;

-- Sync triggers so legacy users/roles and new profiles/memberships remain unified
CREATE OR REPLACE FUNCTION public.sync_user_to_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  INSERT INTO public.profiles (id, organization_id, name, phone, avatar, locale, biometric_enabled, auto_lock_minutes, parent_kiosk_pin_hash)
  VALUES (NEW.id, NEW.organization_id, NEW.full_name, NEW.phone, NEW.avatar_url, NEW.locale, NEW.biometric_enabled, NEW.auto_lock_minutes, NEW.parent_kiosk_pin_hash)
  ON CONFLICT (id) DO UPDATE SET
    organization_id = EXCLUDED.organization_id,
    name = EXCLUDED.name,
    phone = EXCLUDED.phone,
    avatar = EXCLUDED.avatar,
    locale = EXCLUDED.locale,
    biometric_enabled = EXCLUDED.biometric_enabled,
    auto_lock_minutes = EXCLUDED.auto_lock_minutes,
    parent_kiosk_pin_hash = COALESCE(EXCLUDED.parent_kiosk_pin_hash, public.profiles.parent_kiosk_pin_hash),
    updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_user_to_profile ON public.users;
CREATE TRIGGER trg_sync_user_to_profile
  AFTER INSERT OR UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_user_to_profile();

CREATE OR REPLACE FUNCTION public.sync_role_to_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF (TG_OP = 'DELETE') THEN
    DELETE FROM public.memberships
    WHERE user_id = OLD.user_id AND organization_id = OLD.organization_id AND role = OLD.role;
    RETURN OLD;
  END IF;

  INSERT INTO public.memberships (user_id, organization_id, role, is_owner, site_id, classroom_ids, status)
  VALUES (NEW.user_id, NEW.organization_id, NEW.role, NEW.is_owner, NEW.site_id, NEW.classroom_ids, NEW.status)
  ON CONFLICT (user_id, organization_id, role) DO UPDATE SET
    is_owner = EXCLUDED.is_owner,
    site_id = EXCLUDED.site_id,
    classroom_ids = EXCLUDED.classroom_ids,
    status = EXCLUDED.status,
    updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_role_to_membership ON public.roles;
CREATE TRIGGER trg_sync_role_to_membership
  AFTER INSERT OR UPDATE OR DELETE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION public.sync_role_to_membership();

-- ============================================================================
-- 3. PARENT KIOSK PIN HASHING RPC (Keeps PIN separate & never plaintext)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_parent_kiosk_pin(p_pin TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_pin !~ '^\d{4,6}$' THEN
    RAISE EXCEPTION 'Kiosk PIN must be 4 to 6 digits';
  END IF;

  v_hash := extensions.crypt(p_pin, extensions.gen_salt('bf'));

  UPDATE public.users
  SET parent_kiosk_pin_hash = v_hash,
      updated_at = now()
  WHERE id = auth.uid();

  UPDATE public.profiles
  SET parent_kiosk_pin_hash = v_hash,
      updated_at = now()
  WHERE id = auth.uid();
END;
$$;

-- ============================================================================
-- 4. ROW LEVEL SECURITY FOR PROFILES & MEMBERSHIPS
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR organization_id IN (SELECT public.auth_org_ids())
  );

DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS memberships_select ON public.memberships;
CREATE POLICY memberships_select ON public.memberships
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director'])
  );

DROP POLICY IF EXISTS memberships_director_write ON public.memberships;
CREATE POLICY memberships_director_write ON public.memberships
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

