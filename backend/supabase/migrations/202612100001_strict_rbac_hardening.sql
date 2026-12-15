-- TinyOs Strict Role-Based Access Control (RBAC) Hardening Migration
-- Fixes overly broad organization-wide SELECT/WRITE policies and aligns Supabase RLS
-- with strict Parent, Teacher, and Center Owner (director) access boundaries.

-- 1. Lock user/profile PII & kiosk PIN hashes (exclude peer parents from querying each other's rows)
DROP POLICY IF EXISTS users_select ON public.users;
CREATE POLICY users_select ON public.users
  FOR SELECT USING (
    id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director', 'teacher'])
  );

DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director', 'teacher'])
  );

-- 2. Protect staff table (including staff kiosk_pin_hash) from parent queries
DROP POLICY IF EXISTS staff_select ON public.staff;
CREATE POLICY staff_select ON public.staff
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director', 'teacher'])
  );

DROP POLICY IF EXISTS staff_assign_select ON public.staff_classroom_assignments;
CREATE POLICY staff_assign_select ON public.staff_classroom_assignments
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director', 'teacher'])
  );

-- 3. Scope media_tags SELECT to director, assigned classroom teacher, or child guardian
DROP POLICY IF EXISTS media_tags_select ON public.media_tags;
CREATE POLICY media_tags_select ON public.media_tags
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR public.is_guardian_of(child_id)
    OR EXISTS (
      SELECT 1
      FROM public.children c
      WHERE c.id = media_tags.child_id
        AND public.has_org_role(c.organization_id, ARRAY['teacher'])
        AND public.is_staff_in_classroom(c.classroom_id)
    )
  );

-- 4. Prevent unauthorized self-insertion into arbitrary conversation_participants rows
DROP POLICY IF EXISTS participants_write ON public.conversation_participants;
CREATE POLICY participants_write ON public.conversation_participants
  FOR ALL USING (
    public.has_org_role(organization_id, ARRAY['director', 'teacher'])
  )
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['director', 'teacher'])
  );

-- 5. Scope classroom announcements: teachers may only publish to their assigned classrooms
DROP POLICY IF EXISTS announcements_select ON public.announcements;
CREATE POLICY announcements_select ON public.announcements
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (
      classroom_id IS NULL
      AND organization_id IN (SELECT public.auth_org_ids())
    )
    OR (
      classroom_id IS NOT NULL
      AND (
        public.is_staff_in_classroom(classroom_id)
        OR EXISTS (
          SELECT 1
          FROM public.children c
          WHERE c.classroom_id = announcements.classroom_id
            AND public.is_guardian_of(c.id)
        )
      )
    )
  );

DROP POLICY IF EXISTS announcements_write ON public.announcements;
CREATE POLICY announcements_write ON public.announcements
  FOR ALL USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (
      public.has_org_role(organization_id, ARRAY['teacher'])
      AND classroom_id IS NOT NULL
      AND public.is_staff_in_classroom(classroom_id)
    )
  )
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (
      public.has_org_role(organization_id, ARRAY['teacher'])
      AND classroom_id IS NOT NULL
      AND public.is_staff_in_classroom(classroom_id)
    )
  );

-- 6. Exclude teachers from family billing fee plans
DROP POLICY IF EXISTS fee_plans_select ON public.fee_plans;
CREATE POLICY fee_plans_select ON public.fee_plans
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director', 'parent'])
  );

-- 7. Scope health checks to assigned classroom teachers, directors, or child's guardians
DROP POLICY IF EXISTS health_checks_select ON public.health_checks;
CREATE POLICY health_checks_select ON public.health_checks
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR public.is_guardian_of(child_id)
    OR EXISTS (
      SELECT 1
      FROM public.children c
      WHERE c.id = health_checks.child_id
        AND public.has_org_role(c.organization_id, ARRAY['teacher'])
        AND public.is_staff_in_classroom(c.classroom_id)
    )
  );

DROP POLICY IF EXISTS health_checks_staff_write ON public.health_checks;
CREATE POLICY health_checks_staff_write ON public.health_checks
  FOR ALL USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR EXISTS (
      SELECT 1
      FROM public.children c
      WHERE c.id = health_checks.child_id
        AND public.has_org_role(c.organization_id, ARRAY['teacher'])
        AND public.is_staff_in_classroom(c.classroom_id)
    )
  )
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['director'])
    OR EXISTS (
      SELECT 1
      FROM public.children c
      WHERE c.id = health_checks.child_id
        AND public.has_org_role(c.organization_id, ARRAY['teacher'])
        AND public.is_staff_in_classroom(c.classroom_id)
    )
  );

-- 8. Tighten private Storage bucket policies (parents cannot upload; reads must match child tags)
DROP POLICY IF EXISTS storage_staff_upload ON storage.objects;
CREATE POLICY storage_staff_upload ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'tinyos-media'
    AND public.has_org_role((storage.foldername(name))[1]::uuid, ARRAY['director', 'teacher'])
  );

DROP POLICY IF EXISTS storage_org_read ON storage.objects;
CREATE POLICY storage_org_read ON storage.objects
  FOR SELECT USING (
    bucket_id = 'tinyos-media'
    AND (
      public.has_org_role((storage.foldername(name))[1]::uuid, ARRAY['director', 'teacher'])
      OR EXISTS (
        SELECT 1
        FROM public.media m
        JOIN public.media_tags mt ON mt.media_id = m.id
        WHERE m.storage_path = name
          AND public.is_guardian_of(mt.child_id)
      )
    )
  );

-- 9. Enforce parent role on parent kiosk PIN RPC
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
  IF NOT EXISTS (
    SELECT 1
    FROM public.roles
    WHERE user_id = auth.uid()
      AND role = 'parent'
      AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Only active parent accounts can configure a kiosk PIN';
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
