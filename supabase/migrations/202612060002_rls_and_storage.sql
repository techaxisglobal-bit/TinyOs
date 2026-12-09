-- TinyOs Row Level Security (RLS), Private Storage, and Realtime Publication
-- Enforces strict tenant isolation (organization_id) and role boundaries:
--   * Directors: full org-scoped administration
--   * Teachers: scoped to assigned classrooms and org directory
--   * Parents: scoped strictly to their linked children, family billing, and their conversations

-- ============================================================================
-- SECURITY DEFINER HELPERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.auth_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT organization_id
  FROM public.roles
  WHERE user_id = auth.uid()
    AND status = 'active';
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(target_org_id UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.roles
    WHERE user_id = auth.uid()
      AND organization_id = target_org_id
      AND role = ANY(allowed_roles)
      AND status = 'active'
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
    FROM public.guardians
    WHERE user_id = auth.uid()
      AND child_id = target_child_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff_in_classroom(target_classroom_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_classroom_assignments sca
    JOIN public.staff s ON s.id = sca.staff_id
    WHERE s.user_id = auth.uid()
      AND s.is_active = true
      AND sca.classroom_id = target_classroom_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_conversation_participant(target_conversation_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_participants
    WHERE conversation_id = target_conversation_id
      AND user_id = auth.uid()
  );
$$;

-- ============================================================================
-- ENABLE RLS ON ALL TABLES
-- ============================================================================

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classrooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_classroom_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.children ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authorized_pickups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_plans ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- TENANCY & STRUCTURE POLICIES
-- ============================================================================

CREATE POLICY org_select ON public.organizations
  FOR SELECT USING (id IN (SELECT public.auth_org_ids()));

CREATE POLICY org_update_director ON public.organizations
  FOR UPDATE USING (public.has_org_role(id, ARRAY['director']));

CREATE POLICY sites_select ON public.sites
  FOR SELECT USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY sites_director_write ON public.sites
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY classrooms_select ON public.classrooms
  FOR SELECT USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY classrooms_director_write ON public.classrooms
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

-- ============================================================================
-- USERS, ROLES, STAFF
-- ============================================================================

CREATE POLICY users_select ON public.users
  FOR SELECT USING (
    id = auth.uid()
    OR organization_id IN (SELECT public.auth_org_ids())
  );

CREATE POLICY users_update_self ON public.users
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY roles_select ON public.roles
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director'])
  );

CREATE POLICY roles_director_write ON public.roles
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY staff_select ON public.staff
  FOR SELECT USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY staff_director_write ON public.staff
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY staff_assign_select ON public.staff_classroom_assignments
  FOR SELECT USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY staff_assign_director_write ON public.staff_classroom_assignments
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

-- ============================================================================
-- CHILDREN, GUARDIANS, AUTHORIZED PICKUPS
-- ============================================================================

CREATE POLICY children_select ON public.children
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (public.has_org_role(organization_id, ARRAY['teacher']) AND public.is_staff_in_classroom(classroom_id))
    OR public.is_guardian_of(id)
  );

CREATE POLICY children_director_write ON public.children
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY guardians_select ON public.guardians
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director'])
    OR EXISTS (
      SELECT 1 FROM public.children c
      WHERE c.id = child_id
        AND public.has_org_role(c.organization_id, ARRAY['teacher'])
        AND public.is_staff_in_classroom(c.classroom_id)
    )
  );

CREATE POLICY guardians_parent_consent_update ON public.guardians
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY guardians_director_write ON public.guardians
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY pickups_select ON public.authorized_pickups
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR public.is_guardian_of(child_id)
    OR EXISTS (
      SELECT 1 FROM public.children c
      WHERE c.id = child_id
        AND public.has_org_role(c.organization_id, ARRAY['teacher'])
        AND public.is_staff_in_classroom(c.classroom_id)
    )
  );

CREATE POLICY pickups_write ON public.authorized_pickups
  FOR ALL USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR public.is_guardian_of(child_id)
  )
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['director'])
    OR public.is_guardian_of(child_id)
  );

-- ============================================================================
-- ATTENDANCE & DAILY REPORTS & MEDIA
-- ============================================================================

CREATE POLICY attendance_select ON public.attendance_records
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (public.has_org_role(organization_id, ARRAY['teacher']) AND public.is_staff_in_classroom(classroom_id))
    OR public.is_guardian_of(child_id)
  );

CREATE POLICY attendance_staff_write ON public.attendance_records
  FOR ALL USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (public.has_org_role(organization_id, ARRAY['teacher']) AND public.is_staff_in_classroom(classroom_id))
  )
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (public.has_org_role(organization_id, ARRAY['teacher']) AND public.is_staff_in_classroom(classroom_id))
  );

CREATE POLICY attendance_parent_absence_insert ON public.attendance_records
  FOR INSERT WITH CHECK (
    status = 'absent'
    AND verification_method = 'parent_absence'
    AND public.is_guardian_of(child_id)
  );

CREATE POLICY activity_logs_select ON public.activity_logs
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (public.has_org_role(organization_id, ARRAY['teacher']) AND public.is_staff_in_classroom(classroom_id))
    OR public.is_guardian_of(child_id)
  );

CREATE POLICY activity_logs_staff_write ON public.activity_logs
  FOR ALL USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (public.has_org_role(organization_id, ARRAY['teacher']) AND public.is_staff_in_classroom(classroom_id))
  )
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (public.has_org_role(organization_id, ARRAY['teacher']) AND public.is_staff_in_classroom(classroom_id))
  );

CREATE POLICY activity_logs_parent_ack ON public.activity_logs
  FOR UPDATE USING (public.is_guardian_of(child_id) AND requires_parent_ack = true)
  WITH CHECK (public.is_guardian_of(child_id) AND acknowledged_by = auth.uid());

CREATE POLICY media_select ON public.media
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR (classroom_id IS NOT NULL AND public.is_staff_in_classroom(classroom_id))
    OR EXISTS (
      SELECT 1 FROM public.media_tags mt
      WHERE mt.media_id = id AND public.is_guardian_of(mt.child_id)
    )
  );

CREATE POLICY media_staff_insert ON public.media
  FOR INSERT WITH CHECK (
    public.has_org_role(organization_id, ARRAY['director', 'teacher'])
    AND uploaded_by = auth.uid()
  );

CREATE POLICY media_tags_select ON public.media_tags
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director', 'teacher'])
    OR public.is_guardian_of(child_id)
  );

CREATE POLICY media_tags_staff_insert ON public.media_tags
  FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['director', 'teacher']));

-- ============================================================================
-- MESSAGING & NOTIFICATIONS
-- ============================================================================

CREATE POLICY conversations_select ON public.conversations
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR public.is_conversation_participant(id)
  );

CREATE POLICY conversations_insert ON public.conversations
  FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['director', 'teacher', 'parent']));

CREATE POLICY participants_select ON public.conversation_participants
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_conversation_participant(conversation_id)
    OR public.has_org_role(organization_id, ARRAY['director'])
  );

CREATE POLICY participants_write ON public.conversation_participants
  FOR ALL USING (
    user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director', 'teacher'])
  )
  WITH CHECK (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY messages_select ON public.messages
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR public.is_conversation_participant(conversation_id)
  );

CREATE POLICY messages_insert ON public.messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND (
      public.has_org_role(organization_id, ARRAY['director'])
      OR public.is_conversation_participant(conversation_id)
    )
  );

CREATE POLICY announcements_select ON public.announcements
  FOR SELECT USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY announcements_write ON public.announcements
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director', 'teacher']));

CREATE POLICY notifications_select_self ON public.notifications
  FOR SELECT USING (user_id = auth.uid());

-- ============================================================================
-- BILLING, LEDGER, INVITES & AUDIT LOGS
-- ============================================================================

CREATE POLICY fee_plans_select ON public.fee_plans
  FOR SELECT USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY fee_plans_director_write ON public.fee_plans
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY invoices_select ON public.invoices
  FOR SELECT USING (
    guardian_user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director'])
  );

CREATE POLICY invoices_director_write ON public.invoices
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY payments_select ON public.payments
  FOR SELECT USING (
    payer_user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director'])
  );

CREATE POLICY payments_director_insert ON public.payments
  FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

-- Append-only ledger: Directors can view and insert manual adjustments; Edge Functions insert Stripe entries via service role.
CREATE POLICY ledger_select ON public.ledger_entries
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR EXISTS (
      SELECT 1 FROM public.invoices inv
      WHERE inv.id = invoice_id AND inv.guardian_user_id = auth.uid()
    )
  );

CREATE POLICY ledger_director_insert ON public.ledger_entries
  FOR INSERT WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY invites_director_all ON public.invites
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY audit_logs_director_select ON public.audit_logs
  FOR SELECT USING (public.has_org_role(organization_id, ARRAY['director']));

-- ============================================================================
-- PHASE 2 TABLES RLS
-- ============================================================================

CREATE POLICY leads_director ON public.leads
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY forms_select ON public.forms
  FOR SELECT USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY forms_director ON public.forms
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY form_submissions_select ON public.form_submissions
  FOR SELECT USING (
    submitted_by = auth.uid()
    OR public.is_guardian_of(child_id)
    OR public.has_org_role(organization_id, ARRAY['director'])
  );

CREATE POLICY form_submissions_insert ON public.form_submissions
  FOR INSERT WITH CHECK (
    submitted_by = auth.uid()
    AND (public.is_guardian_of(child_id) OR public.has_org_role(organization_id, ARRAY['director']))
  );

CREATE POLICY shifts_select ON public.shifts
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director'])
    OR EXISTS (SELECT 1 FROM public.staff s WHERE s.id = staff_id AND s.user_id = auth.uid())
  );

CREATE POLICY shifts_write ON public.shifts
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director']));

CREATE POLICY health_checks_select ON public.health_checks
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['director', 'teacher'])
    OR public.is_guardian_of(child_id)
  );

CREATE POLICY health_checks_staff_write ON public.health_checks
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director', 'teacher']));

CREATE POLICY menus_select ON public.menus
  FOR SELECT USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY menus_write ON public.menus
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director', 'teacher']));

CREATE POLICY lesson_plans_select ON public.lesson_plans
  FOR SELECT USING (organization_id IN (SELECT public.auth_org_ids()));

CREATE POLICY lesson_plans_write ON public.lesson_plans
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['director', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['director', 'teacher']));

-- ============================================================================
-- PRIVATE STORAGE BUCKET (SIGNED URL ACCESS ONLY)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('tinyos-media', 'tinyos-media', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY storage_org_read ON storage.objects
  FOR SELECT USING (
    bucket_id = 'tinyos-media'
    AND (storage.foldername(name))[1]::uuid IN (SELECT public.auth_org_ids())
  );

CREATE POLICY storage_staff_upload ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'tinyos-media'
    AND public.has_org_role((storage.foldername(name))[1]::uuid, ARRAY['director', 'teacher', 'parent'])
  );

-- ============================================================================
-- REALTIME PUBLICATION
-- ============================================================================

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_records;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_logs;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.invoices;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

