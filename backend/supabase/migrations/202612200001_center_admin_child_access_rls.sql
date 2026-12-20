-- TinyOs Center Admin Child Access & Cross-Role RLS Hardening Migration
-- Fixes:
--   1. Backfills profiles.center_id, profiles.role, profiles.onboarding_completed,
--      center_members, and children/classrooms center_id <-> organization_id parity.
--   2. Keeps profiles/center_members/roles synced automatically in DB triggers.
--   3. Expands SECURITY DEFINER helper functions (fixed search_path = public, non-recursive)
--      so center_admin/director authorization checks profiles, center_members, roles, and memberships.
--   4. Adds/tightens SELECT/INSERT/UPDATE RLS policies for center admins scoped strictly to
--      their own center on children, child_guardians, authorized_pickups, attendance (+attendance_records),
--      observations (+activity_logs), incident_reports, absences, activity_completions,
--      invoices, payments, and gallery_items—without weakening parent or teacher isolation.

-- ============================================================================
-- 1. COLUMN PARITY & BACKFILL (ENSURE center_id IS POPULATED)
-- ============================================================================

ALTER TABLE public.authorized_pickups
  ADD COLUMN IF NOT EXISTS center_id UUID REFERENCES public.centers(id) ON DELETE CASCADE;

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS center_id UUID REFERENCES public.centers(id) ON DELETE CASCADE;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS center_id UUID REFERENCES public.centers(id) ON DELETE CASCADE;

-- Ensure every organization also has a mirrored centers row (and vice-versa where applicable)
INSERT INTO public.centers (id, name, slug, country, timezone, created_at, updated_at)
SELECT o.id, o.name, o.slug, o.country, o.timezone, o.created_at, o.updated_at
FROM public.organizations o
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  slug = COALESCE(EXCLUDED.slug, public.centers.slug),
  country = EXCLUDED.country,
  timezone = EXCLUDED.timezone,
  updated_at = now();

-- Backfill classroom & child center_id / organization_id parity
UPDATE public.classrooms
SET center_id = COALESCE(center_id, organization_id),
    organization_id = COALESCE(organization_id, center_id)
WHERE center_id IS NULL OR organization_id IS NULL;

UPDATE public.children
SET center_id = COALESCE(center_id, organization_id),
    organization_id = COALESCE(organization_id, center_id)
WHERE center_id IS NULL OR organization_id IS NULL;

UPDATE public.authorized_pickups ap
SET center_id = COALESCE(ap.center_id, ap.organization_id, c.center_id, c.organization_id)
FROM public.children c
WHERE c.id = ap.child_id
  AND ap.center_id IS NULL;

UPDATE public.invoices inv
SET center_id = COALESCE(inv.center_id, inv.organization_id, c.center_id, c.organization_id)
FROM public.children c
WHERE c.id = inv.child_id
  AND inv.center_id IS NULL;

UPDATE public.invoices
SET center_id = COALESCE(center_id, organization_id)
WHERE center_id IS NULL AND organization_id IS NOT NULL;

UPDATE public.payments
SET center_id = COALESCE(center_id, organization_id)
WHERE center_id IS NULL AND organization_id IS NOT NULL;

-- Ensure profiles rows exist and have center_id, role, and onboarding_completed aligned with roles
INSERT INTO public.profiles (
  id, organization_id, center_id, name, full_name, email, phone, avatar, avatar_url,
  locale, role, onboarding_completed, biometric_enabled, auto_lock_minutes,
  parent_kiosk_pin_hash, auth_provider, auth_providers, consent_signed_at
)
SELECT
  u.id,
  u.organization_id,
  u.organization_id,
  u.full_name,
  u.full_name,
  u.email,
  u.phone,
  u.avatar_url,
  u.avatar_url,
  u.locale,
  COALESCE(
    (
      SELECT CASE r.role
        WHEN 'director' THEN 'center_admin'::public.user_role
        WHEN 'teacher' THEN 'teacher'::public.user_role
        ELSE 'parent'::public.user_role
      END
      FROM public.roles r
      WHERE r.user_id = u.id AND r.status = 'active'
      ORDER BY CASE r.role WHEN 'director' THEN 1 WHEN 'teacher' THEN 2 ELSE 3 END
      LIMIT 1
    ),
    'parent'::public.user_role
  ),
  (u.organization_id IS NOT NULL),
  u.biometric_enabled,
  u.auto_lock_minutes,
  u.parent_kiosk_pin_hash,
  u.auth_provider,
  u.auth_providers,
  u.consent_signed_at
FROM public.users u
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles p
SET
  center_id = COALESCE(
    p.center_id,
    p.organization_id,
    (
      SELECT r.organization_id
      FROM public.roles r
      WHERE r.user_id = p.id AND r.status = 'active'
      ORDER BY CASE r.role WHEN 'director' THEN 1 WHEN 'teacher' THEN 2 ELSE 3 END
      LIMIT 1
    )
  ),
  organization_id = COALESCE(
    p.organization_id,
    p.center_id,
    (
      SELECT r.organization_id
      FROM public.roles r
      WHERE r.user_id = p.id AND r.status = 'active'
      ORDER BY CASE r.role WHEN 'director' THEN 1 WHEN 'teacher' THEN 2 ELSE 3 END
      LIMIT 1
    )
  ),
  role = COALESCE(
    (
      SELECT CASE r.role
        WHEN 'director' THEN 'center_admin'::public.user_role
        WHEN 'teacher' THEN 'teacher'::public.user_role
        ELSE 'parent'::public.user_role
      END
      FROM public.roles r
      WHERE r.user_id = p.id AND r.status = 'active'
      ORDER BY CASE r.role WHEN 'director' THEN 1 WHEN 'teacher' THEN 2 ELSE 3 END
      LIMIT 1
    ),
    p.role
  ),
  onboarding_completed = CASE
    WHEN COALESCE(p.center_id, p.organization_id) IS NOT NULL
      OR EXISTS (SELECT 1 FROM public.roles r WHERE r.user_id = p.id AND r.status = 'active')
    THEN true
    ELSE p.onboarding_completed
  END,
  updated_at = now()
WHERE p.center_id IS NULL
   OR p.organization_id IS NULL
   OR p.onboarding_completed = false
   OR EXISTS (
     SELECT 1
     FROM public.roles r
     WHERE r.user_id = p.id
       AND r.status = 'active'
       AND (
         (r.role = 'director' AND p.role <> 'center_admin'::public.user_role)
         OR (r.role = 'teacher' AND p.role <> 'teacher'::public.user_role)
       )
   );

-- Backfill center_members from active roles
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

-- Backfill teacher_assignments from active teacher staff_classroom_assignments
INSERT INTO public.teacher_assignments (teacher_id, classroom_id)
SELECT DISTINCT s.user_id, sca.classroom_id
FROM public.staff_classroom_assignments sca
JOIN public.staff s ON s.id = sca.staff_id
WHERE s.is_active = true
ON CONFLICT (teacher_id, classroom_id) DO NOTHING;

-- Backfill child_guardians from guardians
INSERT INTO public.child_guardians (child_id, parent_id, relationship, is_primary)
SELECT g.child_id, g.user_id, g.relationship, g.is_primary
FROM public.guardians g
ON CONFLICT (child_id, parent_id) DO UPDATE SET
  relationship = EXCLUDED.relationship,
  is_primary = EXCLUDED.is_primary;

-- ============================================================================
-- 2. KEEP SYNC TRIGGERS CONSISTENT FOR NEW ADMINS / STAFF / PARENTS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_user_to_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id, organization_id, center_id, name, full_name, email, phone, avatar, avatar_url, locale,
    onboarding_completed, biometric_enabled, auto_lock_minutes, parent_kiosk_pin_hash,
    auth_provider, auth_providers, consent_signed_at
  )
  VALUES (
    NEW.id, NEW.organization_id, NEW.organization_id, NEW.full_name, NEW.full_name, NEW.email,
    NEW.phone, NEW.avatar_url, NEW.avatar_url, NEW.locale,
    (NEW.organization_id IS NOT NULL),
    NEW.biometric_enabled, NEW.auto_lock_minutes, NEW.parent_kiosk_pin_hash,
    NEW.auth_provider, NEW.auth_providers, NEW.consent_signed_at
  )
  ON CONFLICT (id) DO UPDATE SET
    organization_id = COALESCE(EXCLUDED.organization_id, public.profiles.organization_id),
    center_id = COALESCE(EXCLUDED.center_id, public.profiles.center_id, EXCLUDED.organization_id),
    name = EXCLUDED.name,
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    phone = EXCLUDED.phone,
    avatar = EXCLUDED.avatar,
    avatar_url = EXCLUDED.avatar_url,
    locale = EXCLUDED.locale,
    onboarding_completed = public.profiles.onboarding_completed OR (COALESCE(EXCLUDED.center_id, EXCLUDED.organization_id) IS NOT NULL),
    biometric_enabled = EXCLUDED.biometric_enabled,
    auto_lock_minutes = EXCLUDED.auto_lock_minutes,
    parent_kiosk_pin_hash = COALESCE(EXCLUDED.parent_kiosk_pin_hash, public.profiles.parent_kiosk_pin_hash),
    auth_provider = EXCLUDED.auth_provider,
    auth_providers = EXCLUDED.auth_providers,
    consent_signed_at = COALESCE(EXCLUDED.consent_signed_at, public.profiles.consent_signed_at),
    updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_role_to_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user_role public.user_role;
BEGIN
  IF (TG_OP = 'DELETE') THEN
    DELETE FROM public.memberships
    WHERE user_id = OLD.user_id AND organization_id = OLD.organization_id AND role = OLD.role;
    DELETE FROM public.center_members
    WHERE user_id = OLD.user_id AND center_id = OLD.organization_id;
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

  IF NEW.status = 'active' THEN
    v_user_role := CASE NEW.role
      WHEN 'director' THEN 'center_admin'::public.user_role
      WHEN 'teacher' THEN 'teacher'::public.user_role
      ELSE 'parent'::public.user_role
    END;

    INSERT INTO public.center_members (user_id, center_id, role)
    VALUES (NEW.user_id, NEW.organization_id, v_user_role)
    ON CONFLICT (user_id, center_id) DO UPDATE SET
      role = EXCLUDED.role,
      updated_at = now();

    UPDATE public.profiles
    SET
      center_id = COALESCE(center_id, NEW.organization_id),
      organization_id = COALESCE(organization_id, NEW.organization_id),
      role = v_user_role,
      onboarding_completed = true,
      updated_at = now()
    WHERE id = NEW.user_id;
  END IF;

  RETURN NEW;
END;
$$;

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
    RAISE EXCEPTION 'role cannot be modified by client requests';
  END IF;
  IF NEW.center_id IS DISTINCT FROM OLD.center_id THEN
    RAISE EXCEPTION 'center_id cannot be modified by client requests';
  END IF;
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'organization_id cannot be modified by client requests';
  END IF;
  IF NEW.onboarding_completed IS DISTINCT FROM OLD.onboarding_completed THEN
    RAISE EXCEPTION 'onboarding_completed cannot be modified directly by client requests';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- Keep children.center_id <-> organization_id always populated on insert/update
CREATE OR REPLACE FUNCTION public.sync_child_center_parity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.center_id := COALESCE(NEW.center_id, NEW.organization_id);
  NEW.organization_id := COALESCE(NEW.organization_id, NEW.center_id);
  NEW.first_name := COALESCE(NULLIF(trim(NEW.first_name), ''), split_part(COALESCE(NEW.name, 'Child'), ' ', 1));
  NEW.name := COALESCE(NULLIF(trim(NEW.name), ''), trim(NEW.first_name || ' ' || COALESCE(NEW.last_name, '')));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_children_sync_center_parity ON public.children;
CREATE TRIGGER trg_children_sync_center_parity
  BEFORE INSERT OR UPDATE ON public.children
  FOR EACH ROW EXECUTE FUNCTION public.sync_child_center_parity();

-- ============================================================================
-- 3. NON-RECURSIVE SECURITY DEFINER HELPERS (search_path = public)
-- ============================================================================

-- Checks whether auth.uid() is a center_admin / director of target_center_id
-- across profiles, center_members, roles, and memberships without table RLS recursion.
CREATE OR REPLACE FUNCTION public.is_center_admin(target_center_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT target_center_id IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'center_admin'::public.user_role
          AND COALESCE(p.center_id, p.organization_id) = target_center_id
      )
      OR EXISTS (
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
      )
      OR EXISTS (
        SELECT 1
        FROM public.memberships m
        WHERE m.user_id = auth.uid()
          AND m.organization_id = target_center_id
          AND m.role = 'director'
          AND m.status = 'active'
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.auth_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT org_id
  FROM (
    SELECT r.organization_id AS org_id
    FROM public.roles r
    WHERE r.user_id = auth.uid()
      AND r.status = 'active'
    UNION
    SELECT cm.center_id AS org_id
    FROM public.center_members cm
    WHERE cm.user_id = auth.uid()
    UNION
    SELECT COALESCE(p.center_id, p.organization_id) AS org_id
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND COALESCE(p.center_id, p.organization_id) IS NOT NULL
  ) q
  WHERE org_id IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(target_org_id UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT target_org_id IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM public.roles r
        WHERE r.user_id = auth.uid()
          AND r.organization_id = target_org_id
          AND r.role = ANY(allowed_roles)
          AND r.status = 'active'
      )
      OR ('director' = ANY(allowed_roles) AND public.is_center_admin(target_org_id))
      OR (
        'teacher' = ANY(allowed_roles)
        AND EXISTS (
          SELECT 1
          FROM public.center_members cm
          WHERE cm.user_id = auth.uid()
            AND cm.center_id = target_org_id
            AND cm.role = 'teacher'::public.user_role
        )
      )
      OR (
        'parent' = ANY(allowed_roles)
        AND EXISTS (
          SELECT 1
          FROM public.center_members cm
          WHERE cm.user_id = auth.uid()
            AND cm.center_id = target_org_id
            AND cm.role = 'parent'::public.user_role
        )
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.is_guardian_of(target_child_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT target_child_id IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND (
      EXISTS (
        SELECT 1
        FROM public.child_guardians cg
        WHERE cg.child_id = target_child_id
          AND cg.parent_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.guardians g
        WHERE g.child_id = target_child_id
          AND g.user_id = auth.uid()
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.is_teacher_of_child(target_child_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT target_child_id IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.children c
      WHERE c.id = target_child_id
        AND (
          EXISTS (
            SELECT 1
            FROM public.teacher_assignments ta
            WHERE ta.teacher_id = auth.uid()
              AND ta.classroom_id = c.classroom_id
          )
          OR EXISTS (
            SELECT 1
            FROM public.staff_classroom_assignments sca
            JOIN public.staff s ON s.id = sca.staff_id
            WHERE s.user_id = auth.uid()
              AND s.is_active = true
              AND sca.classroom_id = c.classroom_id
          )
        )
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

-- ============================================================================
-- 4. STRICT CENTER-ADMIN + PARENT + TEACHER RLS POLICIES
-- ============================================================================

-- 4A. classrooms (ensure center_admin using center_id or organization_id can manage own rooms)
DROP POLICY IF EXISTS classrooms_director_write ON public.classrooms;
DROP POLICY IF EXISTS classrooms_admin_write ON public.classrooms;
CREATE POLICY classrooms_admin_write ON public.classrooms
  FOR ALL USING (public.is_center_admin(COALESCE(center_id, organization_id)))
  WITH CHECK (public.is_center_admin(COALESCE(center_id, organization_id)));

-- 4B. children (strictly own center for center_admin; assigned rooms for teacher; linked child for parent)
DROP POLICY IF EXISTS children_select ON public.children;
CREATE POLICY children_select ON public.children
  FOR SELECT USING (
    public.is_center_admin(COALESCE(center_id, organization_id))
    OR public.is_teacher_of_child(id)
    OR public.is_guardian_of(id)
  );

DROP POLICY IF EXISTS children_director_write ON public.children;
DROP POLICY IF EXISTS children_admin_insert ON public.children;
DROP POLICY IF EXISTS children_admin_update ON public.children;
CREATE POLICY children_admin_insert ON public.children
  FOR INSERT WITH CHECK (
    public.is_center_admin(COALESCE(center_id, organization_id))
  );

CREATE POLICY children_admin_update ON public.children
  FOR UPDATE USING (
    public.is_center_admin(COALESCE(center_id, organization_id))
  )
  WITH CHECK (
    public.is_center_admin(COALESCE(center_id, organization_id))
  );

-- 4C. child_guardians & guardians
DROP POLICY IF EXISTS child_guardians_select ON public.child_guardians;
CREATE POLICY child_guardians_select ON public.child_guardians
  FOR SELECT USING (
    parent_id = auth.uid()
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS child_guardians_admin_write ON public.child_guardians;
DROP POLICY IF EXISTS child_guardians_admin_insert ON public.child_guardians;
DROP POLICY IF EXISTS child_guardians_admin_update ON public.child_guardians;
CREATE POLICY child_guardians_admin_insert ON public.child_guardians
  FOR INSERT WITH CHECK (
    public.is_center_admin(public.child_center_id(child_id))
  );

CREATE POLICY child_guardians_admin_update ON public.child_guardians
  FOR UPDATE USING (
    public.is_center_admin(public.child_center_id(child_id))
  )
  WITH CHECK (
    public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS guardians_select ON public.guardians;
CREATE POLICY guardians_select ON public.guardians
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_center_admin(COALESCE(organization_id, public.child_center_id(child_id)))
    OR public.is_teacher_of_child(child_id)
  );

DROP POLICY IF EXISTS guardians_director_write ON public.guardians;
CREATE POLICY guardians_director_write ON public.guardians
  FOR ALL USING (
    public.is_center_admin(COALESCE(organization_id, public.child_center_id(child_id)))
  )
  WITH CHECK (
    public.is_center_admin(COALESCE(organization_id, public.child_center_id(child_id)))
  );

-- 4D. authorized_pickups
DROP POLICY IF EXISTS pickups_select ON public.authorized_pickups;
CREATE POLICY pickups_select ON public.authorized_pickups
  FOR SELECT USING (
    public.is_center_admin(COALESCE(center_id, organization_id, public.child_center_id(child_id)))
    OR public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
  );

DROP POLICY IF EXISTS pickups_write ON public.authorized_pickups;
DROP POLICY IF EXISTS pickups_insert ON public.authorized_pickups;
DROP POLICY IF EXISTS pickups_update ON public.authorized_pickups;
CREATE POLICY pickups_insert ON public.authorized_pickups
  FOR INSERT WITH CHECK (
    public.is_center_admin(COALESCE(center_id, organization_id, public.child_center_id(child_id)))
    OR public.is_guardian_of(child_id)
  );

CREATE POLICY pickups_update ON public.authorized_pickups
  FOR UPDATE USING (
    public.is_center_admin(COALESCE(center_id, organization_id, public.child_center_id(child_id)))
    OR public.is_guardian_of(child_id)
  )
  WITH CHECK (
    public.is_center_admin(COALESCE(center_id, organization_id, public.child_center_id(child_id)))
    OR public.is_guardian_of(child_id)
  );

-- 4E. attendance & attendance_records
DROP POLICY IF EXISTS attendance_select ON public.attendance;
CREATE POLICY attendance_select ON public.attendance
  FOR SELECT USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS attendance_staff_write ON public.attendance;
DROP POLICY IF EXISTS attendance_staff_insert ON public.attendance;
DROP POLICY IF EXISTS attendance_staff_update ON public.attendance;
CREATE POLICY attendance_staff_insert ON public.attendance
  FOR INSERT WITH CHECK (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

CREATE POLICY attendance_staff_update ON public.attendance
  FOR UPDATE USING (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  )
  WITH CHECK (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS attendance_records_select ON public.attendance_records;
DROP POLICY IF EXISTS attendance_select ON public.attendance_records;
CREATE POLICY attendance_records_select ON public.attendance_records
  FOR SELECT USING (
    public.is_center_admin(COALESCE(organization_id, public.child_center_id(child_id)))
    OR public.is_teacher_of_child(child_id)
    OR public.is_guardian_of(child_id)
  );

DROP POLICY IF EXISTS attendance_staff_write ON public.attendance_records;
CREATE POLICY attendance_staff_write ON public.attendance_records
  FOR ALL USING (
    public.is_center_admin(COALESCE(organization_id, public.child_center_id(child_id)))
    OR public.is_teacher_of_child(child_id)
  )
  WITH CHECK (
    public.is_center_admin(COALESCE(organization_id, public.child_center_id(child_id)))
    OR public.is_teacher_of_child(child_id)
  );

-- 4F. observations & activity_logs
DROP POLICY IF EXISTS observations_select ON public.observations;
CREATE POLICY observations_select ON public.observations
  FOR SELECT USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS observations_staff_write ON public.observations;
DROP POLICY IF EXISTS observations_staff_insert ON public.observations;
DROP POLICY IF EXISTS observations_staff_update ON public.observations;
CREATE POLICY observations_staff_insert ON public.observations
  FOR INSERT WITH CHECK (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

CREATE POLICY observations_staff_update ON public.observations
  FOR UPDATE USING (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  )
  WITH CHECK (
    public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS activity_logs_select ON public.activity_logs;
CREATE POLICY activity_logs_select ON public.activity_logs
  FOR SELECT USING (
    public.is_center_admin(COALESCE(organization_id, public.child_center_id(child_id)))
    OR public.is_teacher_of_child(child_id)
    OR public.is_guardian_of(child_id)
  );

DROP POLICY IF EXISTS activity_logs_staff_write ON public.activity_logs;
CREATE POLICY activity_logs_staff_write ON public.activity_logs
  FOR ALL USING (
    public.is_center_admin(COALESCE(organization_id, public.child_center_id(child_id)))
    OR public.is_teacher_of_child(child_id)
  )
  WITH CHECK (
    public.is_center_admin(COALESCE(organization_id, public.child_center_id(child_id)))
    OR public.is_teacher_of_child(child_id)
  );

-- 4G. incident_reports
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

-- 4H. absences
DROP POLICY IF EXISTS absences_select ON public.absences;
CREATE POLICY absences_select ON public.absences
  FOR SELECT USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS absences_write ON public.absences;
DROP POLICY IF EXISTS absences_insert ON public.absences;
DROP POLICY IF EXISTS absences_update ON public.absences;
CREATE POLICY absences_insert ON public.absences
  FOR INSERT WITH CHECK (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

CREATE POLICY absences_update ON public.absences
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

-- 4I. activity_completions
DROP POLICY IF EXISTS activity_completions_select ON public.activity_completions;
CREATE POLICY activity_completions_select ON public.activity_completions
  FOR SELECT USING (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

DROP POLICY IF EXISTS activity_completions_write ON public.activity_completions;
DROP POLICY IF EXISTS activity_completions_insert ON public.activity_completions;
DROP POLICY IF EXISTS activity_completions_update ON public.activity_completions;
CREATE POLICY activity_completions_insert ON public.activity_completions
  FOR INSERT WITH CHECK (
    public.is_guardian_of(child_id)
    OR public.is_teacher_of_child(child_id)
    OR public.is_center_admin(public.child_center_id(child_id))
  );

CREATE POLICY activity_completions_update ON public.activity_completions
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

-- 4J. invoices & payments
DROP POLICY IF EXISTS invoices_select ON public.invoices;
CREATE POLICY invoices_select ON public.invoices
  FOR SELECT USING (
    guardian_user_id = auth.uid()
    OR parent_id = auth.uid()
    OR public.is_guardian_of(child_id)
    OR public.is_center_admin(COALESCE(center_id, organization_id, public.child_center_id(child_id)))
  );

DROP POLICY IF EXISTS invoices_director_write ON public.invoices;
DROP POLICY IF EXISTS invoices_admin_insert ON public.invoices;
DROP POLICY IF EXISTS invoices_admin_update ON public.invoices;
CREATE POLICY invoices_admin_insert ON public.invoices
  FOR INSERT WITH CHECK (
    public.is_center_admin(COALESCE(center_id, organization_id, public.child_center_id(child_id)))
  );

CREATE POLICY invoices_admin_update ON public.invoices
  FOR UPDATE USING (
    public.is_center_admin(COALESCE(center_id, organization_id, public.child_center_id(child_id)))
  )
  WITH CHECK (
    public.is_center_admin(COALESCE(center_id, organization_id, public.child_center_id(child_id)))
  );

DROP POLICY IF EXISTS payments_select ON public.payments;
CREATE POLICY payments_select ON public.payments
  FOR SELECT USING (
    payer_user_id = auth.uid()
    OR public.is_center_admin(COALESCE(center_id, organization_id))
  );

DROP POLICY IF EXISTS payments_director_insert ON public.payments;
DROP POLICY IF EXISTS payments_admin_insert ON public.payments;
DROP POLICY IF EXISTS payments_admin_update ON public.payments;
CREATE POLICY payments_admin_insert ON public.payments
  FOR INSERT WITH CHECK (
    public.is_center_admin(COALESCE(center_id, organization_id))
  );

CREATE POLICY payments_admin_update ON public.payments
  FOR UPDATE USING (
    public.is_center_admin(COALESCE(center_id, organization_id))
  )
  WITH CHECK (
    public.is_center_admin(COALESCE(center_id, organization_id))
  );

-- 4K. gallery_items
DROP POLICY IF EXISTS gallery_items_select ON public.gallery_items;
CREATE POLICY gallery_items_select ON public.gallery_items
  FOR SELECT USING (
    public.is_center_admin(center_id)
    OR (child_id IS NOT NULL AND (public.is_guardian_of(child_id) OR public.is_teacher_of_child(child_id)))
    OR (
      classroom_id IS NOT NULL
      AND (
        public.is_staff_in_classroom(classroom_id)
        OR EXISTS (
          SELECT 1
          FROM public.children c
          WHERE c.classroom_id = gallery_items.classroom_id
            AND public.is_guardian_of(c.id)
        )
      )
    )
  );

DROP POLICY IF EXISTS gallery_items_staff_write ON public.gallery_items;
DROP POLICY IF EXISTS gallery_items_staff_insert ON public.gallery_items;
DROP POLICY IF EXISTS gallery_items_staff_update ON public.gallery_items;
CREATE POLICY gallery_items_staff_insert ON public.gallery_items
  FOR INSERT WITH CHECK (
    public.is_center_admin(center_id)
    OR (classroom_id IS NOT NULL AND public.is_staff_in_classroom(classroom_id))
    OR (child_id IS NOT NULL AND public.is_teacher_of_child(child_id))
  );

CREATE POLICY gallery_items_staff_update ON public.gallery_items
  FOR UPDATE USING (
    public.is_center_admin(center_id)
    OR (classroom_id IS NOT NULL AND public.is_staff_in_classroom(classroom_id))
    OR (child_id IS NOT NULL AND public.is_teacher_of_child(child_id))
  )
  WITH CHECK (
    public.is_center_admin(center_id)
    OR (classroom_id IS NOT NULL AND public.is_staff_in_classroom(classroom_id))
    OR (child_id IS NOT NULL AND public.is_teacher_of_child(child_id))
  );
