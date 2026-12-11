-- TinyOs Part F: Complete Childcare Schema, Server-Side Registration/Invite Triggers,
-- SECURITY DEFINER Helpers, Row Level Security (RLS), Storage Buckets (avatars, gallery),
-- and Realtime (messages, notifications).
-- Designed to coexist cleanly with existing organizations/users/roles/attendance_records tables.

-- ============================================================================
-- 1. ROLE ENUM & CENTERS
-- ============================================================================

DO $$
BEGIN
  CREATE TYPE public.user_role AS ENUM ('parent', 'teacher', 'center_admin');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  country TEXT NOT NULL DEFAULT 'US',
  timezone TEXT NOT NULL DEFAULT 'America/Chicago',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Keep centers backfilled and synced 1:1 with organizations (same primary key UUID)
INSERT INTO public.centers (id, name, slug, country, timezone, created_at, updated_at)
SELECT
  o.id,
  o.name,
  o.slug,
  COALESCE(o.country, 'US'),
  o.timezone,
  o.created_at,
  o.updated_at
FROM public.organizations o
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  slug = EXCLUDED.slug,
  country = EXCLUDED.country,
  timezone = EXCLUDED.timezone,
  updated_at = EXCLUDED.updated_at;

CREATE OR REPLACE FUNCTION public.sync_org_to_center()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.centers (id, name, slug, country, timezone, created_at, updated_at)
  VALUES (NEW.id, NEW.name, NEW.slug, COALESCE(NEW.country, 'US'), NEW.timezone, NEW.created_at, NEW.updated_at)
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    slug = EXCLUDED.slug,
    country = EXCLUDED.country,
    timezone = EXCLUDED.timezone,
    updated_at = EXCLUDED.updated_at;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_org_to_center ON public.organizations;
CREATE TRIGGER trg_sync_org_to_center
  AFTER INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.sync_org_to_center();

-- ============================================================================
-- 2. PROFILES & CENTER MEMBERS
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS role public.user_role NOT NULL DEFAULT 'parent'::public.user_role,
  ADD COLUMN IF NOT EXISTS center_id UUID REFERENCES public.centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT false;

-- Backfill profiles Part F columns from existing profiles/users/roles rows
UPDATE public.profiles p
SET
  full_name = COALESCE(p.full_name, p.name, u.full_name, ''),
  email = COALESCE(p.email, u.email),
  avatar_url = COALESCE(p.avatar_url, p.avatar, u.avatar_url),
  center_id = COALESCE(p.center_id, p.organization_id, u.organization_id),
  role = COALESCE(
    (
      SELECT
        CASE r.role
          WHEN 'director' THEN 'center_admin'::public.user_role
          WHEN 'teacher' THEN 'teacher'::public.user_role
          ELSE 'parent'::public.user_role
        END
      FROM public.roles r
      WHERE r.user_id = p.id
        AND r.status = 'active'
      ORDER BY CASE r.role WHEN 'director' THEN 1 WHEN 'teacher' THEN 2 ELSE 3 END
      LIMIT 1
    ),
    p.role,
    'parent'::public.user_role
  ),
  onboarding_completed = COALESCE(p.onboarding_completed, false) OR (u.consent_signed_at IS NOT NULL)
FROM public.users u
WHERE u.id = p.id;

CREATE TABLE IF NOT EXISTS public.center_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'parent'::public.user_role,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, center_id)
);

INSERT INTO public.center_members (user_id, center_id, role)
SELECT
  r.user_id,
  r.organization_id,
  CASE r.role
    WHEN 'director' THEN 'center_admin'::public.user_role
    WHEN 'teacher' THEN 'teacher'::public.user_role
    ELSE 'parent'::public.user_role
  END
FROM public.roles r
WHERE r.status = 'active'
ON CONFLICT (user_id, center_id) DO UPDATE SET
  role = EXCLUDED.role,
  updated_at = now();

-- ============================================================================
-- 3. EXTEND EXISTING TABLES & CREATE NEW PART F CHILDCARE TABLES
-- ============================================================================

-- Classrooms: ensure center_id compatibility alongside organization_id
ALTER TABLE public.classrooms
  ADD COLUMN IF NOT EXISTS center_id UUID REFERENCES public.centers(id) ON DELETE CASCADE;

UPDATE public.classrooms
SET center_id = organization_id
WHERE center_id IS NULL;

-- Children: add center_id, name, date_of_birth, photo compatibility columns
ALTER TABLE public.children
  ADD COLUMN IF NOT EXISTS center_id UUID REFERENCES public.centers(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS photo TEXT;

UPDATE public.children
SET
  center_id = COALESCE(center_id, organization_id),
  name = COALESCE(name, trim(first_name || ' ' || last_name)),
  date_of_birth = COALESCE(date_of_birth, dob),
  photo = COALESCE(photo, avatar_path)
WHERE center_id IS NULL OR name IS NULL OR date_of_birth IS NULL;

-- Child guardians (parent <-> child links)
CREATE TABLE IF NOT EXISTS public.child_guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id UUID NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  parent_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'Parent',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (child_id, parent_id)
);

INSERT INTO public.child_guardians (child_id, parent_id, relationship, is_primary)
SELECT g.child_id, g.user_id, g.relationship, g.is_primary
FROM public.guardians g
ON CONFLICT (child_id, parent_id) DO UPDATE SET
  relationship = EXCLUDED.relationship,
  is_primary = EXCLUDED.is_primary;

-- Authorized pickups compatibility columns
ALTER TABLE public.authorized_pickups
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS photo TEXT,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

UPDATE public.authorized_pickups
SET
  name = COALESCE(name, full_name),
  photo = COALESCE(photo, photo_path)
WHERE name IS NULL;

-- Teacher classroom assignments (direct user_id <-> classroom_id table)
CREATE TABLE IF NOT EXISTS public.teacher_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, classroom_id)
);

INSERT INTO public.teacher_assignments (teacher_id, classroom_id)
SELECT DISTINCT s.user_id, sca.classroom_id
FROM public.staff_classroom_assignments sca
JOIN public.staff s ON s.id = sca.staff_id
WHERE s.is_active = true
ON CONFLICT (teacher_id, classroom_id) DO NOTHING;

-- Attendance (daily attendance ledger synced/compatible with attendance_records)
CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id UUID NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('checked_in', 'checked_out', 'absent', 'present', 'late')),
  check_in TIMESTAMPTZ,
  check_out TIMESTAMPTZ,
  marked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (child_id, date)
);

-- Absences
CREATE TABLE IF NOT EXISTS public.absences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id UUID NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  dates DATE[] NOT NULL,
  reason TEXT,
  reported_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Learning activities & completions
CREATE TABLE IF NOT EXISTS public.activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE CASCADE,
  classroom_id UUID REFERENCES public.classrooms(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  difficulty TEXT NOT NULL DEFAULT 'beginner',
  assigned_to_child_id UUID REFERENCES public.children(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.activity_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  child_id UUID NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  completed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes TEXT,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Observations / daily moments
CREATE TABLE IF NOT EXISTS public.observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id UUID NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  media JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Incident reports
CREATE TABLE IF NOT EXISTS public.incident_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id UUID NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'low' CHECK (severity IN ('low', 'moderate', 'high')),
  reported_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  acknowledged_by_parent BOOLEAN NOT NULL DEFAULT false,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Messages updated_at column for consistency
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Calendar events & classroom gallery
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE CASCADE,
  classroom_id UUID REFERENCES public.classrooms(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  location TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE CASCADE,
  classroom_id UUID REFERENCES public.classrooms(id) ON DELETE SET NULL,
  child_id UUID REFERENCES public.children(id) ON DELETE SET NULL,
  media_url TEXT NOT NULL,
  caption TEXT,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Notifications compatibility columns
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Invoices & payments compatibility columns
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS amount INTEGER;

UPDATE public.invoices
SET
  parent_id = COALESCE(parent_id, guardian_user_id),
  amount = COALESCE(amount, total_cents)
WHERE parent_id IS NULL OR amount IS NULL;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS amount INTEGER;

UPDATE public.payments
SET amount = COALESCE(amount, amount_cents)
WHERE amount IS NULL;

-- Invitations (Part F normalized code table alongside invites)
CREATE TABLE IF NOT EXISTS public.invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  role public.user_role NOT NULL,
  center_id UUID NOT NULL REFERENCES public.centers(id) ON DELETE CASCADE,
  email TEXT,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  used_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  used_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.invitations (code, role, center_id, email, expires_at, used_by, used_at, created_by, created_at)
SELECT
  upper(COALESCE(i.short_code, substr(i.token, 1, 8))),
  CASE i.role
    WHEN 'director' THEN 'center_admin'::public.user_role
    WHEN 'teacher' THEN 'teacher'::public.user_role
    ELSE 'parent'::public.user_role
  END,
  i.organization_id,
  i.email,
  i.expires_at,
  i.redeemed_by,
  COALESCE(i.used_at, i.redeemed_at),
  i.created_by,
  i.created_at
FROM public.invites i
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 4. INDEXES & UPDATED_AT TRIGGERS FOR PART F TABLES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_center_role ON public.profiles(center_id, role);
CREATE INDEX IF NOT EXISTS idx_center_members_user ON public.center_members(user_id, center_id);
CREATE INDEX IF NOT EXISTS idx_classrooms_center ON public.classrooms(center_id);
CREATE INDEX IF NOT EXISTS idx_children_center_room ON public.children(center_id, classroom_id);
CREATE INDEX IF NOT EXISTS idx_child_guardians_parent_child ON public.child_guardians(parent_id, child_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_teacher_room ON public.teacher_assignments(teacher_id, classroom_id);
CREATE INDEX IF NOT EXISTS idx_attendance_child_date ON public.attendance(child_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_absences_child ON public.absences(child_id);
CREATE INDEX IF NOT EXISTS idx_activities_center_room ON public.activities(center_id, classroom_id);
CREATE INDEX IF NOT EXISTS idx_activity_completions_child ON public.activity_completions(child_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_observations_child_time ON public.observations(child_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_child_time ON public.incident_reports(child_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_center_starts ON public.events(center_id, starts_at ASC);
CREATE INDEX IF NOT EXISTS idx_gallery_center_room ON public.gallery_items(center_id, classroom_id, child_id);
CREATE INDEX IF NOT EXISTS idx_invitations_code ON public.invitations(upper(code));
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, read_at);

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'centers', 'center_members', 'child_guardians', 'teacher_assignments',
    'attendance', 'absences', 'activities', 'activity_completions',
    'observations', 'incident_reports', 'messages', 'events',
    'gallery_items', 'notifications', 'invitations'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      t, t
    );
  END LOOP;
END $$;

-- ============================================================================
-- 5. SERVER-SIDE SIGNUP TRIGGER & SECURITY DEFINER HELPERS
-- ============================================================================

-- Trigger function: ALWAYS creates profile with role = 'parent' regardless of client metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_email TEXT;
  v_provider TEXT;
BEGIN
  v_email := COALESCE(NEW.email, '');
  v_full_name := NULLIF(
    trim(
      COALESCE(
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'name',
        ''
      )
    ),
    ''
  );
  IF v_full_name IS NULL THEN
    v_full_name := COALESCE(NULLIF(split_part(v_email, '@', 1), ''), 'TinyOs Member');
  END IF;

  v_provider := COALESCE(
    NEW.raw_app_meta_data->>'provider',
    NEW.raw_user_meta_data->>'auth_provider',
    'email'
  );
  IF v_provider NOT IN ('email', 'google', 'apple') THEN
    v_provider := 'email';
  END IF;

  INSERT INTO public.users (
    id, email, full_name, locale, auth_provider, auth_providers
  )
  VALUES (
    NEW.id,
    v_email,
    v_full_name,
    'en',
    v_provider,
    ARRAY[v_provider]::text[]
  )
  ON CONFLICT (id) DO UPDATE SET
    email = COALESCE(NULLIF(public.users.email, ''), EXCLUDED.email),
    full_name = CASE
      WHEN public.users.full_name IS NULL OR public.users.full_name = '' THEN EXCLUDED.full_name
      ELSE public.users.full_name
    END,
    updated_at = now();

  -- Strictly force default role = 'parent' (Teacher / Center Admin assigned only via server/invite RPC)
  INSERT INTO public.profiles (
    id, name, full_name, email, locale, auth_provider, auth_providers, role, onboarding_completed
  )
  VALUES (
    NEW.id,
    v_full_name,
    v_full_name,
    v_email,
    'en',
    v_provider,
    ARRAY[v_provider]::text[],
    'parent'::public.user_role,
    false
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
    email = COALESCE(NULLIF(public.profiles.email, ''), EXCLUDED.email),
    updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Privilege escalation guard on public.profiles
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) = 'service_role' OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'role cannot be modified directly by client requests';
  END IF;
  IF NEW.center_id IS DISTINCT FROM OLD.center_id THEN
    RAISE EXCEPTION 'center_id cannot be modified directly by client requests';
  END IF;
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'organization_id cannot be modified directly by client requests';
  END IF;
  IF NEW.parent_kiosk_pin_hash IS DISTINCT FROM OLD.parent_kiosk_pin_hash THEN
    RAISE EXCEPTION 'Use set_parent_kiosk_pin() RPC to update kiosk PIN';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- Authorization helpers (SECURITY DEFINER with fixed search_path)
CREATE OR REPLACE FUNCTION public.is_center_admin(target_center_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.center_members cm
    WHERE cm.user_id = auth.uid()
      AND cm.center_id = target_center_id
      AND cm.role = 'center_admin'::public.user_role
  )
  OR EXISTS (
    SELECT 1
    FROM public.roles r
    WHERE r.user_id = auth.uid()
      AND r.organization_id = target_center_id
      AND r.role = 'director'
      AND r.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_guardian_of(target_child_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.child_guardians cg
    WHERE cg.parent_id = auth.uid()
      AND cg.child_id = target_child_id
  )
  OR EXISTS (
    SELECT 1
    FROM public.guardians g
    WHERE g.user_id = auth.uid()
      AND g.child_id = target_child_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_teacher_of_child(target_child_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.children c
    LEFT JOIN public.teacher_assignments ta
      ON ta.classroom_id = c.classroom_id
     AND ta.teacher_id = auth.uid()
    LEFT JOIN public.staff s
      ON s.user_id = auth.uid()
     AND s.is_active = true
    LEFT JOIN public.staff_classroom_assignments sca
      ON sca.staff_id = s.id
     AND sca.classroom_id = c.classroom_id
    WHERE c.id = target_child_id
      AND (ta.id IS NOT NULL OR sca.id IS NOT NULL)
  );
$$;

CREATE OR REPLACE FUNCTION public.child_center_id(target_child_id UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(c.center_id, c.organization_id)
  FROM public.children c
  WHERE c.id = target_child_id
  LIMIT 1;
$$;

-- Server-verified invitation redemption RPC (assigns teacher / center_admin / parent cleanly)
CREATE OR REPLACE FUNCTION public.redeem_invitation(code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_clean TEXT := upper(regexp_replace(COALESCE(code, ''), '[^a-zA-Z0-9]', '', 'g'));
  v_inv public.invitations%ROWTYPE;
  v_legacy public.invites%ROWTYPE;
  v_role public.user_role;
  v_center_id UUID;
  v_role_text TEXT;
  v_site_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to redeem an invitation';
  END IF;

  IF length(v_clean) < 4 THEN
    RAISE EXCEPTION 'Invalid invitation code format';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  SELECT *
  INTO v_inv
  FROM public.invitations
  WHERE upper(regexp_replace(public.invitations.code, '[^a-zA-Z0-9]', '', 'g')) = v_clean
  FOR UPDATE;

  IF FOUND THEN
    IF v_inv.used_at IS NOT NULL THEN
      RAISE EXCEPTION 'This invitation code has already been used';
    END IF;
    IF v_inv.expires_at <= now() THEN
      RAISE EXCEPTION 'This invitation code has expired';
    END IF;
    IF v_inv.email IS NOT NULL AND trim(v_inv.email) <> '' AND lower(trim(v_inv.email)) <> lower(trim(COALESCE(v_email, ''))) THEN
      RAISE EXCEPTION 'This invitation code was issued to a different email address';
    END IF;

    v_role := v_inv.role;
    v_center_id := v_inv.center_id;

    UPDATE public.invitations
    SET used_by = v_uid,
        used_at = now(),
        updated_at = now()
    WHERE id = v_inv.id;
  ELSE
    SELECT *
    INTO v_legacy
    FROM public.invites
    WHERE upper(COALESCE(public.invites.short_code, '')) = v_clean
       OR upper(public.invites.token) = v_clean
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invitation code not found';
    END IF;
    IF v_legacy.revoked_at IS NOT NULL THEN
      RAISE EXCEPTION 'This invitation code has been revoked';
    END IF;
    IF v_legacy.used_at IS NOT NULL OR v_legacy.redeemed_at IS NOT NULL THEN
      RAISE EXCEPTION 'This invitation code has already been used';
    END IF;
    IF v_legacy.expires_at <= now() THEN
      RAISE EXCEPTION 'This invitation code has expired';
    END IF;
    IF v_legacy.email IS NOT NULL AND trim(v_legacy.email) <> '' AND lower(trim(v_legacy.email)) <> lower(trim(COALESCE(v_email, ''))) THEN
      RAISE EXCEPTION 'This invitation code was issued to a different email address';
    END IF;

    v_role := CASE v_legacy.role
      WHEN 'director' THEN 'center_admin'::public.user_role
      WHEN 'teacher' THEN 'teacher'::public.user_role
      ELSE 'parent'::public.user_role
    END;
    v_center_id := v_legacy.organization_id;

    UPDATE public.invites
    SET redeemed_by = v_uid,
        redeemed_at = now(),
        used_at = now()
    WHERE id = v_legacy.id;
  END IF;

  INSERT INTO public.center_members (user_id, center_id, role)
  VALUES (v_uid, v_center_id, v_role)
  ON CONFLICT (user_id, center_id) DO UPDATE SET
    role = EXCLUDED.role,
    updated_at = now();

  v_role_text := CASE v_role
    WHEN 'center_admin' THEN 'director'
    ELSE v_role::text
  END;

  UPDATE public.users
  SET organization_id = v_center_id,
      updated_at = now()
  WHERE id = v_uid;

  UPDATE public.profiles
  SET role = v_role,
      center_id = v_center_id,
      organization_id = v_center_id,
      onboarding_completed = true,
      updated_at = now()
  WHERE id = v_uid;

  SELECT id INTO v_site_id FROM public.sites WHERE organization_id = v_center_id LIMIT 1;

  INSERT INTO public.roles (organization_id, user_id, role, site_id, status)
  VALUES (v_center_id, v_uid, v_role_text, v_site_id, 'active')
  ON CONFLICT (organization_id, user_id, role) DO UPDATE SET
    status = 'active',
    updated_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'role', v_role::text,
    'center_id', v_center_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_invitation(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_invitation(TEXT) TO authenticated;

-- ============================================================================
-- 6. ENABLE ROW LEVEL SECURITY & POLICIES FOR ALL PART F TABLES
-- ============================================================================

ALTER TABLE public.centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.center_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.child_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.absences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

-- Centers
DROP POLICY IF EXISTS centers_select ON public.centers;
CREATE POLICY centers_select ON public.centers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.center_members cm
      WHERE cm.center_id = centers.id AND cm.user_id = auth.uid()
    )
    OR id IN (SELECT public.auth_org_ids())
  );

DROP POLICY IF EXISTS centers_admin_update ON public.centers;
CREATE POLICY centers_admin_update ON public.centers
  FOR UPDATE USING (public.is_center_admin(id))
  WITH CHECK (public.is_center_admin(id));

-- Center members (read own or same center if admin; managed only via server/RPC)
DROP POLICY IF EXISTS center_members_select ON public.center_members;
CREATE POLICY center_members_select ON public.center_members
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_center_admin(center_id)
  );

-- Child guardians
DROP POLICY IF EXISTS child_guardians_select ON public.child_guardians;
CREATE POLICY child_guardians_select ON public.child_guardians
  FOR SELECT USING (
    parent_id = auth.uid()
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS child_guardians_admin_write ON public.child_guardians;
CREATE POLICY child_guardians_admin_write ON public.child_guardians
  FOR ALL USING (public.is_center_admin(public.child_center_id(child_id)))
  WITH CHECK (public.is_center_admin(public.child_center_id(child_id)));

-- Teacher assignments
DROP POLICY IF EXISTS teacher_assignments_select ON public.teacher_assignments;
CREATE POLICY teacher_assignments_select ON public.teacher_assignments
  FOR SELECT USING (
    teacher_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.classrooms cl
      WHERE cl.id = teacher_assignments.classroom_id
        AND public.is_center_admin(COALESCE(cl.center_id, cl.organization_id))
    )
  );

DROP POLICY IF EXISTS teacher_assignments_admin_write ON public.teacher_assignments;
CREATE POLICY teacher_assignments_admin_write ON public.teacher_assignments
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.classrooms cl
      WHERE cl.id = teacher_assignments.classroom_id
        AND public.is_center_admin(COALESCE(cl.center_id, cl.organization_id))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.classrooms cl
      WHERE cl.id = teacher_assignments.classroom_id
        AND public.is_center_admin(COALESCE(cl.center_id, cl.organization_id))
    )
  );

-- Attendance
DROP POLICY IF EXISTS attendance_select ON public.attendance;
CREATE POLICY attendance_select ON public.attendance
  FOR SELECT USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS attendance_staff_write ON public.attendance;
CREATE POLICY attendance_staff_write ON public.attendance
  FOR ALL USING (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  )
  WITH CHECK (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

-- Absences
DROP POLICY IF EXISTS absences_select ON public.absences;
CREATE POLICY absences_select ON public.absences
  FOR SELECT USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS absences_write ON public.absences;
CREATE POLICY absences_write ON public.absences
  FOR INSERT WITH CHECK (
    reported_by = auth.uid()
    AND (
      public.is_guardian_of(child_id)
      OR public.is_teacher_of_child(child_id)
      OR public.is_center_admin(public.child_center_id(child_id))
    )
  );

-- Activities & activity_completions
DROP POLICY IF EXISTS activities_select ON public.activities;
CREATE POLICY activities_select ON public.activities
  FOR SELECT USING (
    public.is_center_admin(center_id)
    OR (
      assigned_to_child_id IS NOT NULL
      AND (public.is_guardian_of(assigned_to_child_id) OR public.is_teacher_of_child(assigned_to_child_id))
    )
    OR (
      assigned_to_child_id IS NULL
      AND (
        center_id IN (SELECT public.auth_org_ids())
        OR EXISTS (SELECT 1 FROM public.center_members cm WHERE cm.center_id = activities.center_id AND cm.user_id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS activities_staff_write ON public.activities;
CREATE POLICY activities_staff_write ON public.activities
  FOR ALL USING (
    public.is_center_admin(center_id)
    OR (
      classroom_id IS NOT NULL
      AND public.is_staff_in_classroom(classroom_id)
    )
  )
  WITH CHECK (
    public.is_center_admin(center_id)
    OR (
      classroom_id IS NOT NULL
      AND public.is_staff_in_classroom(classroom_id)
    )
  );

DROP POLICY IF EXISTS activity_completions_select ON public.activity_completions;
CREATE POLICY activity_completions_select ON public.activity_completions
  FOR SELECT USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS activity_completions_write ON public.activity_completions;
CREATE POLICY activity_completions_write ON public.activity_completions
  FOR ALL USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  )
  WITH CHECK (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

-- Observations
DROP POLICY IF EXISTS observations_select ON public.observations;
CREATE POLICY observations_select ON public.observations
  FOR SELECT USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS observations_staff_write ON public.observations;
CREATE POLICY observations_staff_write ON public.observations
  FOR ALL USING (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  )
  WITH CHECK (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

-- Incident reports
DROP POLICY IF EXISTS incident_reports_select ON public.incident_reports;
CREATE POLICY incident_reports_select ON public.incident_reports
  FOR SELECT USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS incident_reports_staff_insert ON public.incident_reports;
CREATE POLICY incident_reports_staff_insert ON public.incident_reports
  FOR INSERT WITH CHECK (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS incident_reports_update ON public.incident_reports;
CREATE POLICY incident_reports_update ON public.incident_reports
  FOR UPDATE USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  )
  WITH CHECK (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

-- Events
DROP POLICY IF EXISTS events_select ON public.events;
CREATE POLICY events_select ON public.events
  FOR SELECT USING (
    public.is_center_admin(center_id)
    OR center_id IN (SELECT public.auth_org_ids())
    OR EXISTS (SELECT 1 FROM public.center_members cm WHERE cm.center_id = events.center_id AND cm.user_id = auth.uid())
  );

DROP POLICY IF EXISTS events_staff_write ON public.events;
CREATE POLICY events_staff_write ON public.events
  FOR ALL USING (
    public.is_center_admin(center_id)
    OR (classroom_id IS NOT NULL AND public.is_staff_in_classroom(classroom_id))
  )
  WITH CHECK (
    public.is_center_admin(center_id)
    OR (classroom_id IS NOT NULL AND public.is_staff_in_classroom(classroom_id))
  );

-- Gallery items
DROP POLICY IF EXISTS gallery_items_select ON public.gallery_items;
CREATE POLICY gallery_items_select ON public.gallery_items
  FOR SELECT USING (
    public.is_center_admin(center_id)
    OR (child_id IS NOT NULL AND (public.is_guardian_of(child_id) OR public.is_teacher_of_child(child_id)))
    OR (
      child_id IS NULL
      AND (
        center_id IN (SELECT public.auth_org_ids())
        OR EXISTS (SELECT 1 FROM public.center_members cm WHERE cm.center_id = gallery_items.center_id AND cm.user_id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS gallery_items_staff_write ON public.gallery_items;
CREATE POLICY gallery_items_staff_write ON public.gallery_items
  FOR ALL USING (
    public.is_center_admin(center_id)
    OR (child_id IS NOT NULL AND public.is_teacher_of_child(child_id))
    OR (classroom_id IS NOT NULL AND public.is_staff_in_classroom(classroom_id))
  )
  WITH CHECK (
    public.is_center_admin(center_id)
    OR (child_id IS NOT NULL AND public.is_teacher_of_child(child_id))
    OR (classroom_id IS NOT NULL AND public.is_staff_in_classroom(classroom_id))
  );

-- Notifications: users read & mark their own notifications as read
DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Invitations (center admins manage inside own center; redemption goes through redeem_invitation RPC)
DROP POLICY IF EXISTS invitations_admin_select ON public.invitations;
CREATE POLICY invitations_admin_select ON public.invitations
  FOR SELECT USING (public.is_center_admin(center_id));

DROP POLICY IF EXISTS invitations_admin_write ON public.invitations;
CREATE POLICY invitations_admin_write ON public.invitations
  FOR ALL USING (public.is_center_admin(center_id))
  WITH CHECK (public.is_center_admin(center_id));

-- ============================================================================
-- 7. STORAGE BUCKETS (avatars, gallery) & POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('avatars', 'avatars', false),
  ('gallery', 'gallery', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS avatars_read_auth ON storage.objects;
CREATE POLICY avatars_read_auth ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS avatars_owner_write ON storage.objects;
CREATE POLICY avatars_owner_write ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_owner_update ON storage.objects;
CREATE POLICY avatars_owner_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_owner_delete ON storage.objects;
CREATE POLICY avatars_owner_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS gallery_center_read ON storage.objects;
CREATE POLICY gallery_center_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'gallery'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    AND (
      (storage.foldername(name))[1]::uuid IN (SELECT public.auth_org_ids())
      OR EXISTS (
        SELECT 1 FROM public.center_members cm
        WHERE cm.center_id = (storage.foldername(name))[1]::uuid
          AND cm.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS gallery_staff_insert ON storage.objects;
CREATE POLICY gallery_staff_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'gallery'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    AND (
      public.is_center_admin((storage.foldername(name))[1]::uuid)
      OR public.has_org_role((storage.foldername(name))[1]::uuid, ARRAY['director', 'teacher'])
    )
  );

DROP POLICY IF EXISTS gallery_staff_delete ON storage.objects;
CREATE POLICY gallery_staff_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'gallery'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    AND (
      public.is_center_admin((storage.foldername(name))[1]::uuid)
      OR public.has_org_role((storage.foldername(name))[1]::uuid, ARRAY['director', 'teacher'])
    )
  );

-- ============================================================================
-- 8. REALTIME PUBLICATION (messages & notifications)
-- ============================================================================

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN OTHERS THEN NULL;
END $$;
