-- TinyOs Real Authentication, Parent Self-Registration & Strict Profile/Role RLS
-- Ensures client-side Supabase queries can NEVER forge roles, memberships, or tenant IDs.

-- 1. Track provider identity and privacy consent timestamp on users & profiles
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS auth_providers TEXT[] NOT NULL DEFAULT ARRAY['email']::text[],
  ADD COLUMN IF NOT EXISTS consent_signed_at TIMESTAMPTZ;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS auth_providers TEXT[] NOT NULL DEFAULT ARRAY['email']::text[],
  ADD COLUMN IF NOT EXISTS consent_signed_at TIMESTAMPTZ;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS is_personal_family BOOLEAN NOT NULL DEFAULT false;

-- Keep profiles synced with users including consent and auth_provider metadata
CREATE OR REPLACE FUNCTION public.sync_user_to_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id, organization_id, name, phone, avatar, locale,
    biometric_enabled, auto_lock_minutes, parent_kiosk_pin_hash,
    auth_provider, auth_providers, consent_signed_at
  )
  VALUES (
    NEW.id, NEW.organization_id, NEW.full_name, NEW.phone, NEW.avatar_url, NEW.locale,
    NEW.biometric_enabled, NEW.auto_lock_minutes, NEW.parent_kiosk_pin_hash,
    NEW.auth_provider, NEW.auth_providers, NEW.consent_signed_at
  )
  ON CONFLICT (id) DO UPDATE SET
    organization_id = EXCLUDED.organization_id,
    name = EXCLUDED.name,
    phone = EXCLUDED.phone,
    avatar = EXCLUDED.avatar,
    locale = EXCLUDED.locale,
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

-- 2. Lock down public.users & public.profiles writes from client RLS
-- Clients may update ONLY safe profile preferences on their own row; role/org escalation is blocked.
DROP POLICY IF EXISTS users_insert ON public.users;
DROP POLICY IF EXISTS users_update_self ON public.users;
DROP POLICY IF EXISTS users_update_own ON public.users;
CREATE POLICY users_update_own ON public.users
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION public.prevent_client_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow service_role / Edge Functions (auth.role() = 'service_role') and Postgres admin sessions
  IF current_setting('request.jwt.claim.role', true) = 'service_role' OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'organization_id cannot be changed directly by client requests';
  END IF;
  IF NEW.parent_kiosk_pin_hash IS DISTINCT FROM OLD.parent_kiosk_pin_hash THEN
    RAISE EXCEPTION 'Use set_parent_kiosk_pin() RPC to update kiosk PIN';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_prevent_escalation ON public.users;
CREATE TRIGGER trg_users_prevent_escalation
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.prevent_client_privilege_escalation();

DROP POLICY IF EXISTS profiles_insert ON public.profiles;
DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 3. Lock down roles & memberships so clients can NEVER insert/update/delete roles directly.
-- Only service_role Edge Functions (parent-register, invite-redeem, org-create) assign roles.
DROP POLICY IF EXISTS roles_select ON public.roles;
CREATE POLICY roles_select ON public.roles
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director'])
  );

DROP POLICY IF EXISTS roles_director_write ON public.roles;
DROP POLICY IF EXISTS roles_insert ON public.roles;
DROP POLICY IF EXISTS roles_update ON public.roles;
DROP POLICY IF EXISTS roles_delete ON public.roles;

DROP POLICY IF EXISTS memberships_select ON public.memberships;
CREATE POLICY memberships_select ON public.memberships
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['director'])
  );

DROP POLICY IF EXISTS memberships_director_write ON public.memberships;
DROP POLICY IF EXISTS memberships_insert ON public.memberships;
DROP POLICY IF EXISTS memberships_update ON public.memberships;
DROP POLICY IF EXISTS memberships_delete ON public.memberships;

-- 4. Organizations: allow members to read only their own organization(s); directors update own org
DROP POLICY IF EXISTS org_select ON public.organizations;
CREATE POLICY org_select ON public.organizations
  FOR SELECT USING (id IN (SELECT public.auth_org_ids()));

DROP POLICY IF EXISTS org_update_director ON public.organizations;
DROP POLICY IF EXISTS org_update ON public.organizations;
CREATE POLICY org_update ON public.organizations
  FOR UPDATE USING (public.has_org_role(id, ARRAY['director']))
  WITH CHECK (public.has_org_role(id, ARRAY['director']));

-- 5. Safe user deletion (Apple Account Deletion / GDPR): ensure auth.admin.deleteUser() never
-- fails on foreign-key references while keeping append-only ledger_entries and audit_logs immutable.
ALTER TABLE public.audit_logs DROP CONSTRAINT IF EXISTS audit_logs_actor_id_fkey;
ALTER TABLE public.ledger_entries DROP CONSTRAINT IF EXISTS ledger_entries_created_by_fkey;

ALTER TABLE public.attendance_records
  DROP CONSTRAINT IF EXISTS attendance_records_checked_in_by_fkey,
  ADD CONSTRAINT attendance_records_checked_in_by_fkey FOREIGN KEY (checked_in_by) REFERENCES public.users(id) ON DELETE SET NULL,
  DROP CONSTRAINT IF EXISTS attendance_records_checked_out_by_fkey,
  ADD CONSTRAINT attendance_records_checked_out_by_fkey FOREIGN KEY (checked_out_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.media
  ALTER COLUMN uploaded_by DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS media_uploaded_by_fkey,
  ADD CONSTRAINT media_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.activity_logs
  ALTER COLUMN author_id DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS activity_logs_author_id_fkey,
  ADD CONSTRAINT activity_logs_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE SET NULL,
  DROP CONSTRAINT IF EXISTS activity_logs_acknowledged_by_fkey,
  ADD CONSTRAINT activity_logs_acknowledged_by_fkey FOREIGN KEY (acknowledged_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.messages
  ALTER COLUMN sender_id DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS messages_sender_id_fkey,
  ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.announcements
  ALTER COLUMN author_id DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS announcements_author_id_fkey,
  ADD CONSTRAINT announcements_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.invoices
  ALTER COLUMN guardian_user_id DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS invoices_guardian_user_id_fkey,
  ADD CONSTRAINT invoices_guardian_user_id_fkey FOREIGN KEY (guardian_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.payments
  ALTER COLUMN payer_user_id DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS payments_payer_user_id_fkey,
  ADD CONSTRAINT payments_payer_user_id_fkey FOREIGN KEY (payer_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.invites
  ALTER COLUMN created_by DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS invites_created_by_fkey,
  ADD CONSTRAINT invites_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL,
  DROP CONSTRAINT IF EXISTS invites_redeemed_by_fkey,
  ADD CONSTRAINT invites_redeemed_by_fkey FOREIGN KEY (redeemed_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.form_submissions
  ALTER COLUMN submitted_by DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS form_submissions_submitted_by_fkey,
  ADD CONSTRAINT form_submissions_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.health_checks
  ALTER COLUMN recorded_by DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS health_checks_recorded_by_fkey,
  ADD CONSTRAINT health_checks_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.lesson_plans
  DROP CONSTRAINT IF EXISTS lesson_plans_created_by_fkey,
  ADD CONSTRAINT lesson_plans_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
