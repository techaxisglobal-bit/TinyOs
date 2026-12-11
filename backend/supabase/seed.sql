-- TinyOs Realistic Demo Seed Data
-- 1 Center, 1 Site, 3 Classrooms, 12 Children, Staff, Guardians, Attendance,
-- Daily Reports, Conversations/Messages, Announcements, Fee Plans, Invoices, Ledger.

DO $$
DECLARE
  v_org_id UUID := '11111111-1111-4111-8111-111111111111';
  v_site_id UUID := '22222222-2222-4222-8222-222222222222';
  v_room_seedlings UUID := '33333333-3333-4333-8333-333333333301';
  v_room_sprouts   UUID := '33333333-3333-4333-8333-333333333302';
  v_room_saplings  UUID := '33333333-3333-4333-8333-333333333303';

  -- Demo Auth User IDs
  u_director UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  u_elena    UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  u_marcus   UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
  u_sofia    UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';
  u_maya     UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5';
  u_carlos   UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6';
  u_hannah   UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7';
  u_liam_p   UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8';

  s_elena    UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  s_marcus   UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3';
  s_sofia    UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4';

  c1 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc01';
  c2 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc02';
  c3 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc03';
  c4 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc04';
  c5 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc05';
  c6 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc06';
  c7 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc07';
  c8 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc08';
  c9 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc09';
  c10 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc10';
  c11 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc11';
  c12 UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc12';

  fp_infant UUID := 'dddddddd-dddd-4ddd-8ddd-dddddddddd01';
  fp_toddler UUID := 'dddddddd-dddd-4ddd-8ddd-dddddddddd02';
  fp_preschool UUID := 'dddddddd-dddd-4ddd-8ddd-dddddddddd03';

  inv1 UUID := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01';
  inv2 UUID := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02';
  inv3 UUID := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03';

  pay1 UUID := 'ffffffff-ffff-4fff-8fff-ffffffffff01';

  conv_direct UUID := '99999999-9999-4999-8999-999999999901';
  conv_room   UUID := '99999999-9999-4999-8999-999999999902';
BEGIN
  -- 1. Organization & Site
  INSERT INTO public.organizations (id, name, slug, timezone, stripe_onboarding_complete, billing_settings)
  VALUES (
    v_org_id,
    'Sunnybrook Early Learning',
    'sunnybrook',
    'America/Chicago',
    true,
    '{"late_fee_cents": 2500, "grace_days": 5, "ach_enabled": true}'::jsonb
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.sites (id, organization_id, name, address, phone, license_number)
  VALUES (
    v_site_id,
    v_org_id,
    'Main Campus — Austin',
    '420 Meadow Lane, Austin, TX 78704',
    '(512) 555-0194',
    'TX-DFPS-884120'
  )
  ON CONFLICT (id) DO NOTHING;

  -- 2. Classrooms (3 Rooms)
  INSERT INTO public.classrooms (id, organization_id, site_id, name, age_group, target_ratio_children, target_ratio_staff, capacity, color_token)
  VALUES
    (v_room_seedlings, v_org_id, v_site_id, 'Seedlings', 'infant', 4, 1, 8, 'coral'),
    (v_room_sprouts,   v_org_id, v_site_id, 'Sprouts',   'toddler', 6, 1, 12, 'aqua'),
    (v_room_saplings,  v_org_id, v_site_id, 'Saplings',  'preschool', 10, 1, 20, 'violet')
  ON CONFLICT (id) DO NOTHING;

  -- 3. Auth Users (Supabase local / seed helper)
  INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
  VALUES
    (u_director, '00000000-0000-0000-0000-000000000000', 'director@sunnybrook.demo', crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Claire Bennett"}', 'authenticated', 'authenticated', now(), now()),
    (u_elena,    '00000000-0000-0000-0000-000000000000', 'elena@sunnybrook.demo',    crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Elena Morales"}', 'authenticated', 'authenticated', now(), now()),
    (u_marcus,   '00000000-0000-0000-0000-000000000000', 'marcus@sunnybrook.demo',   crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Marcus Reed"}', 'authenticated', 'authenticated', now(), now()),
    (u_sofia,    '00000000-0000-0000-0000-000000000000', 'sofia@sunnybrook.demo',    crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Sofia Alvarez"}', 'authenticated', 'authenticated', now(), now()),
    (u_maya,     '00000000-0000-0000-0000-000000000000', 'maya@family.demo',         crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Maya Lin"}', 'authenticated', 'authenticated', now(), now()),
    (u_carlos,   '00000000-0000-0000-0000-000000000000', 'carlos@family.demo',       crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Carlos Vega"}', 'authenticated', 'authenticated', now(), now()),
    (u_hannah,   '00000000-0000-0000-0000-000000000000', 'hannah@family.demo',       crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Hannah Brooks"}', 'authenticated', 'authenticated', now(), now()),
    (u_liam_p,   '00000000-0000-0000-0000-000000000000', 'david@family.demo',        crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"David Okafor"}', 'authenticated', 'authenticated', now(), now())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.users (id, organization_id, email, full_name, phone, locale, quiet_hours_start, quiet_hours_end)
  VALUES
    (u_director, v_org_id, 'director@sunnybrook.demo', 'Claire Bennett', '(512) 555-0101', 'en', '20:00', '07:00'),
    (u_elena,    v_org_id, 'elena@sunnybrook.demo',    'Elena Morales',  '(512) 555-0102', 'es', '19:30', '06:30'),
    (u_marcus,   v_org_id, 'marcus@sunnybrook.demo',   'Marcus Reed',    '(512) 555-0103', 'en', '20:00', '07:00'),
    (u_sofia,    v_org_id, 'sofia@sunnybrook.demo',    'Sofia Alvarez',  '(512) 555-0104', 'es', '20:00', '07:00'),
    (u_maya,     v_org_id, 'maya@family.demo',         'Maya Lin',       '(512) 555-0201', 'en', '21:00', '07:00'),
    (u_carlos,   v_org_id, 'carlos@family.demo',       'Carlos Vega',    '(512) 555-0202', 'es', '21:00', '07:00'),
    (u_hannah,   v_org_id, 'hannah@family.demo',       'Hannah Brooks',  '(512) 555-0203', 'en', '21:30', '06:45'),
    (u_liam_p,   v_org_id, 'david@family.demo',        'David Okafor',   '(512) 555-0204', 'en', '21:00', '07:00')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.roles (organization_id, user_id, role, status)
  VALUES
    (v_org_id, u_director, 'director', 'active'),
    (v_org_id, u_elena,    'teacher',  'active'),
    (v_org_id, u_marcus,   'teacher',  'active'),
    (v_org_id, u_sofia,    'teacher',  'active'),
    (v_org_id, u_maya,     'parent',   'active'),
    (v_org_id, u_carlos,   'parent',   'active'),
    (v_org_id, u_hannah,   'parent',   'active'),
    (v_org_id, u_liam_p,   'parent',   'active')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.staff (id, organization_id, user_id, site_id, title, kiosk_pin_hash)
  VALUES
    (s_elena,  v_org_id, u_elena,  v_site_id, 'Lead Infant Teacher',    crypt('1234', gen_salt('bf'))),
    (s_marcus, v_org_id, u_marcus, v_site_id, 'Lead Toddler Teacher',   crypt('2345', gen_salt('bf'))),
    (s_sofia,  v_org_id, u_sofia,  v_site_id, 'Lead Preschool Teacher', crypt('3456', gen_salt('bf')))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.staff_classroom_assignments (organization_id, staff_id, classroom_id, is_primary)
  VALUES
    (v_org_id, s_elena,  v_room_seedlings, true),
    (v_org_id, s_marcus, v_room_sprouts,   true),
    (v_org_id, s_sofia,  v_room_saplings,  true)
  ON CONFLICT DO NOTHING;

  -- 4. 12 Children across 3 classrooms
  INSERT INTO public.children (id, organization_id, site_id, classroom_id, first_name, last_name, dob, allergies, medical_notes, emergency_contacts)
  VALUES
    (c1,  v_org_id, v_site_id, v_room_seedlings, 'Milo',    'Lin',     '2025-11-12', '["Cow Milk Protein"]'::jsonb, 'Use oat formula in cubby #2', '[{"name":"Maya Lin","phone":"(512) 555-0201","relation":"Mother"}]'::jsonb),
    (c2,  v_org_id, v_site_id, v_room_seedlings, 'Nora',    'Vega',    '2025-09-04', '[]'::jsonb, NULL, '[{"name":"Carlos Vega","phone":"(512) 555-0202","relation":"Father"}]'::jsonb),
    (c3,  v_org_id, v_site_id, v_room_seedlings, 'Theo',    'Brooks',  '2025-08-19', '["Egg"]'::jsonb, 'Mild eczema cream after nap', '[{"name":"Hannah Brooks","phone":"(512) 555-0203","relation":"Mother"}]'::jsonb),
    (c4,  v_org_id, v_site_id, v_room_sprouts,   'Aria',    'Lin',     '2024-05-22', '["Peanut"]'::jsonb, 'EpiPen Jr in Sprouts med box', '[{"name":"Maya Lin","phone":"(512) 555-0201","relation":"Mother"}]'::jsonb),
    (c5,  v_org_id, v_site_id, v_room_sprouts,   'Mateo',   'Vega',    '2024-03-14', '[]'::jsonb, NULL, '[{"name":"Carlos Vega","phone":"(512) 555-0202","relation":"Father"}]'::jsonb),
    (c6,  v_org_id, v_site_id, v_room_sprouts,   'Zuri',    'Okafor',  '2024-07-02', '["Sesame"]'::jsonb, NULL, '[{"name":"David Okafor","phone":"(512) 555-0204","relation":"Father"}]'::jsonb),
    (c7,  v_org_id, v_site_id, v_room_sprouts,   'Leo',     'Kim',     '2024-01-30', '[]'::jsonb, NULL, '[{"name":"Grace Kim","phone":"(512) 555-0205","relation":"Mother"}]'::jsonb),
    (c8,  v_org_id, v_site_id, v_room_saplings,  'Chloe',   'Brooks',  '2022-10-11', '[]'::jsonb, NULL, '[{"name":"Hannah Brooks","phone":"(512) 555-0203","relation":"Mother"}]'::jsonb),
    (c9,  v_org_id, v_site_id, v_room_saplings,  'Kofi',    'Okafor',  '2022-06-28', '["Tree Nuts"]'::jsonb, 'Inhaler as needed pre-outdoor play', '[{"name":"David Okafor","phone":"(512) 555-0204","relation":"Father"}]'::jsonb),
    (c10, v_org_id, v_site_id, v_room_saplings,  'Sienna',  'Patel',   '2023-02-09', '[]'::jsonb, NULL, '[{"name":"Priya Patel","phone":"(512) 555-0206","relation":"Mother"}]'::jsonb),
    (c11, v_org_id, v_site_id, v_room_saplings,  'Owen',    'Mercer',  '2022-08-15', '["Strawberry"]'::jsonb, NULL, '[{"name":"Sam Mercer","phone":"(512) 555-0207","relation":"Father"}]'::jsonb),
    (c12, v_org_id, v_site_id, v_room_saplings,  'Ruby',    'Nguyen',  '2023-04-03', '[]'::jsonb, NULL, '[{"name":"Linh Nguyen","phone":"(512) 555-0208","relation":"Mother"}]'::jsonb)
  ON CONFLICT (id) DO NOTHING;

  -- 5. Guardians & Authorized Pickups
  INSERT INTO public.guardians (organization_id, user_id, child_id, relationship, is_primary, can_pickup, consent_signed_at)
  VALUES
    (v_org_id, u_maya,   c1, 'Mother', true, true, now()),
    (v_org_id, u_maya,   c4, 'Mother', true, true, now()),
    (v_org_id, u_carlos, c2, 'Father', true, true, now()),
    (v_org_id, u_carlos, c5, 'Father', true, true, now()),
    (v_org_id, u_hannah, c3, 'Mother', true, true, now()),
    (v_org_id, u_hannah, c8, 'Mother', true, true, now()),
    (v_org_id, u_liam_p, c6, 'Father', true, true, now()),
    (v_org_id, u_liam_p, c9, 'Father', true, true, now())
  ON CONFLICT DO NOTHING;

  INSERT INTO public.authorized_pickups (organization_id, child_id, full_name, relationship, phone, verification_pin_hash, qr_token)
  VALUES
    (v_org_id, c1, 'Maya Lin',      'Mother',      '(512) 555-0201', crypt('4411', gen_salt('bf')), 'TINYOS-PK-MAYA-01'),
    (v_org_id, c1, 'Kenji Lin',     'Grandfather', '(512) 555-0299', crypt('8822', gen_salt('bf')), 'TINYOS-PK-KENJI-01'),
    (v_org_id, c4, 'Maya Lin',      'Mother',      '(512) 555-0201', crypt('4411', gen_salt('bf')), 'TINYOS-PK-MAYA-04'),
    (v_org_id, c2, 'Carlos Vega',   'Father',      '(512) 555-0202', crypt('5522', gen_salt('bf')), 'TINYOS-PK-CARLOS-02'),
    (v_org_id, c5, 'Lucia Vega',    'Aunt',        '(512) 555-0288', crypt('6633', gen_salt('bf')), 'TINYOS-PK-LUCIA-05')
  ON CONFLICT DO NOTHING;

  -- 6. Attendance Records (Today)
  INSERT INTO public.attendance_records (organization_id, site_id, classroom_id, child_id, attendance_date, status, checked_in_at, checked_in_by, verification_method)
  VALUES
    (v_org_id, v_site_id, v_room_seedlings, c1, CURRENT_DATE, 'checked_in', now() - interval '3 hours', u_elena, 'hold'),
    (v_org_id, v_site_id, v_room_seedlings, c2, CURRENT_DATE, 'checked_in', now() - interval '2 hours 40 minutes', u_elena, 'qr'),
    (v_org_id, v_site_id, v_room_sprouts,   c4, CURRENT_DATE, 'checked_in', now() - interval '3 hours 15 minutes', u_marcus, 'hold'),
    (v_org_id, v_site_id, v_room_sprouts,   c5, CURRENT_DATE, 'checked_in', now() - interval '2 hours 50 minutes', u_marcus, 'pin'),
    (v_org_id, v_site_id, v_room_sprouts,   c6, CURRENT_DATE, 'checked_in', now() - interval '2 hours 10 minutes', u_marcus, 'tap'),
    (v_org_id, v_site_id, v_room_saplings,  c8, CURRENT_DATE, 'checked_in', now() - interval '3 hours', u_sofia, 'hold'),
    (v_org_id, v_site_id, v_room_saplings,  c9, CURRENT_DATE, 'checked_in', now() - interval '2 hours 30 minutes', u_sofia, 'tap'),
    (v_org_id, v_site_id, v_room_saplings,  c10, CURRENT_DATE, 'checked_in', now() - interval '2 hours', u_sofia, 'qr'),
    (v_org_id, v_site_id, v_room_saplings,  c11, CURRENT_DATE, 'absent', NULL, u_director, 'parent_absence')
  ON CONFLICT DO NOTHING;

  -- 7. Activity Logs (Daily Reports)
  INSERT INTO public.activity_logs (organization_id, site_id, classroom_id, child_id, author_id, type, title, notes, payload, occurred_at, requires_parent_ack)
  VALUES
    (v_org_id, v_site_id, v_room_seedlings, c1, u_elena, 'meal', 'Morning Bottle (5 oz)', 'Finished oat formula eagerly and burped well.', '{"amount_oz": 5, "kind": "formula"}'::jsonb, now() - interval '2 hours 20 minutes', false),
    (v_org_id, v_site_id, v_room_seedlings, c1, u_elena, 'nap', 'Morning Nap', 'Slept peacefully for 1h 15m in crib #2.', '{"duration_min": 75, "quality": "restful"}'::jsonb, now() - interval '1 hour 10 minutes', false),
    (v_org_id, v_site_id, v_room_seedlings, c1, u_elena, 'diaper', 'Diaper Change', 'Wet diaper, skin clear.', '{"status": "wet"}'::jsonb, now() - interval '40 minutes', false),
    (v_org_id, v_site_id, v_room_sprouts,   c4, u_marcus, 'activity', 'Watercolor Rainbow Studio', 'Aria loved mixing coral and aqua watercolor washes!', '{"domain": "creative_arts"}'::jsonb, now() - interval '1 hour 30 minutes', false),
    (v_org_id, v_site_id, v_room_sprouts,   c4, u_marcus, 'meal', 'Warm Oatmeal & Berries', 'Ate 100% of breakfast (peanut-free kitchen verified).', '{"portion": "all", "meal": "breakfast"}'::jsonb, now() - interval '2 hours 45 minutes', false),
    (v_org_id, v_site_id, v_room_sprouts,   c5, u_marcus, 'incident', 'Minor Playground Scrape', 'Tripped softly on turf mat; applied cold pack for 5 mins. Happy and back playing.', '{"location": "outdoor_turf", "severity": "minor", "first_aid": "cold_pack"}'::jsonb, now() - interval '50 minutes', true)
  ON CONFLICT DO NOTHING;

  -- 8. Messaging & Announcements
  INSERT INTO public.conversations (id, organization_id, site_id, classroom_id, type, title)
  VALUES
    (conv_direct, v_org_id, v_site_id, v_room_seedlings, 'direct', 'Maya Lin & Elena Morales'),
    (conv_room,   v_org_id, v_site_id, v_room_sprouts,   'group',  'Sprouts Room Families')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.conversation_participants (organization_id, conversation_id, user_id, last_read_at)
  VALUES
    (v_org_id, conv_direct, u_maya, now() - interval '20 minutes'),
    (v_org_id, conv_direct, u_elena, now() - interval '5 minutes'),
    (v_org_id, conv_room,   u_marcus, now()),
    (v_org_id, conv_room,   u_maya, now() - interval '1 hour'),
    (v_org_id, conv_room,   u_carlos, now() - interval '2 hours')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.messages (organization_id, conversation_id, sender_id, body, created_at)
  VALUES
    (v_org_id, conv_direct, u_maya,  'Good morning Elena! Milo slept great last night and has extra oat formula in his bag.', now() - interval '3 hours'),
    (v_org_id, conv_direct, u_elena, 'Thank you Maya! He just finished his 5 oz morning bottle and is smiling away.', now() - interval '2 hours 15 minutes'),
    (v_org_id, conv_room,   u_marcus, 'Reminder: Sprouts outdoor water play starts at 3:30 PM today — please check spare clothes cubbies!', now() - interval '1 hour 15 minutes')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.announcements (organization_id, site_id, author_id, title, body, priority)
  VALUES
    (v_org_id, v_site_id, u_director, 'Spring Family Picnic This Friday', 'Join us on the south lawn at 4:00 PM for fruit popsicles, classroom art displays, and teacher meet-and-greets.', 'normal')
  ON CONFLICT DO NOTHING;

  -- 9. Fee Plans, Invoices, Payments & Append-Only Ledger
  INSERT INTO public.fee_plans (id, organization_id, name, description, amount_cents, cadence, age_group)
  VALUES
    (fp_infant,    v_org_id, 'Infant Full-Time Tuition',    '5 days/week including organic purees & diapers', 165000, 'monthly', 'infant'),
    (fp_toddler,   v_org_id, 'Toddler Full-Time Tuition',   '5 days/week including meals & enrichment',       142000, 'monthly', 'toddler'),
    (fp_preschool, v_org_id, 'Preschool Full-Time Tuition', '5 days/week Montessori & STEM studio',           128000, 'monthly', 'preschool')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.invoices (id, organization_id, site_id, guardian_user_id, child_id, fee_plan_id, invoice_number, status, subtotal_cents, discount_cents, proration_cents, total_cents, autopay_enabled, due_date, line_items)
  VALUES
    (inv1, v_org_id, v_site_id, u_maya,   c1, fp_infant,  'INV-2026-1201', 'open', 165000, 0, 0, 165000, true, CURRENT_DATE + 5, '[{"label":"December Tuition — Milo Lin (Seedlings)","amount_cents":165000}]'::jsonb),
    (inv2, v_org_id, v_site_id, u_maya,   c4, fp_toddler, 'INV-2026-1202', 'paid', 142000, 14200, 0, 127800, true, CURRENT_DATE - 2, '[{"label":"December Tuition — Aria Lin (Sprouts)","amount_cents":142000},{"label":"Sibling Discount (10%)","amount_cents":-14200}]'::jsonb),
    (inv3, v_org_id, v_site_id, u_carlos, c2, fp_infant,  'INV-2026-1203', 'overdue', 165000, 0, 0, 165000, false, CURRENT_DATE - 3, '[{"label":"December Tuition — Nora Vega (Seedlings)","amount_cents":165000}]'::jsonb)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.payments (id, organization_id, invoice_id, payer_user_id, method, amount_cents, status, receipt_number)
  VALUES
    (pay1, v_org_id, inv2, u_maya, 'ach', 127800, 'succeeded', 'RCPT-2026-8841')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.ledger_entries (organization_id, invoice_id, payment_id, entry_type, amount_cents, balance_after_cents, description, idempotency_key, created_by)
  VALUES
    (v_org_id, inv1, NULL, 'charge',   165000, 165000, 'December Tuition Charge (INV-2026-1201)', 'seed-inv1-charge', u_director),
    (v_org_id, inv2, NULL, 'charge',   142000, 142000, 'December Tuition Charge (INV-2026-1202)', 'seed-inv2-charge', u_director),
    (v_org_id, inv2, NULL, 'discount', -14200, 127800, '10% Sibling Discount (INV-2026-1202)',    'seed-inv2-disc',   u_director),
    (v_org_id, inv2, pay1, 'payment', -127800,      0, 'ACH Payment Received (RCPT-2026-8841)',   'seed-inv2-pay1',   u_maya),
    (v_org_id, inv3, NULL, 'charge',   165000, 165000, 'December Tuition Charge (INV-2026-1203)', 'seed-inv3-charge', u_director)
  ON CONFLICT (idempotency_key) DO NOTHING;
END $$;



-- ============================================================================
-- 10. DEVELOPMENT-ONLY DEMO ACCOUNTS & INVITE CODES
-- ============================================================================
DO $$
DECLARE
  v_org_id UUID := '11111111-1111-4111-8111-111111111111';
  v_site_id UUID := '22222222-2222-4222-8222-222222222222';
  v_room_sprouts UUID := '33333333-3333-4333-8333-333333333302';
  v_room_seedlings UUID := '33333333-3333-4333-8333-333333333301';

  u_demo_admin   UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11';
  u_demo_teacher UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa12';
  u_demo_parent  UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa13';
  s_demo_teacher UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb12';

  c_milo UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc01';
  c_aria UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc04';
BEGIN
  INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
  VALUES
    (u_demo_admin,   '00000000-0000-0000-0000-000000000000', 'admin@demo.tinyos',   crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Claire Admin"}',   'authenticated', 'authenticated', now(), now()),
    (u_demo_teacher, '00000000-0000-0000-0000-000000000000', 'teacher@demo.tinyos', crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Elena Teacher"}',  'authenticated', 'authenticated', now(), now()),
    (u_demo_parent,  '00000000-0000-0000-0000-000000000000', 'parent@demo.tinyos',  crypt('TinyOsDemo123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Maya Parent"}',    'authenticated', 'authenticated', now(), now())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.users (id, organization_id, email, full_name, phone, locale, auto_lock_minutes)
  VALUES
    (u_demo_admin,   v_org_id, 'admin@demo.tinyos',   'Claire Admin',  '(512) 555-0301', 'en', 5),
    (u_demo_teacher, v_org_id, 'teacher@demo.tinyos', 'Elena Teacher', '(512) 555-0302', 'es', 5),
    (u_demo_parent,  v_org_id, 'parent@demo.tinyos',  'Maya Parent',   '(512) 555-0303', 'en', 5)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.roles (organization_id, user_id, role, is_owner, site_id, classroom_ids, status)
  VALUES
    (v_org_id, u_demo_admin,   'director', true,  v_site_id, '{}'::uuid[], 'active'),
    (v_org_id, u_demo_teacher, 'teacher',  false, v_site_id, ARRAY[v_room_seedlings, v_room_sprouts], 'active'),
    -- Dual-role example in dev seed: teacher@demo.tinyos also linked as a parent in Sprouts if needed, or clean single roles + dual@demo.tinyos
    (v_org_id, u_demo_parent,  'parent',   false, v_site_id, '{}'::uuid[], 'active')
  ON CONFLICT (organization_id, user_id, role) DO NOTHING;

  INSERT INTO public.staff (id, organization_id, user_id, site_id, title, kiosk_pin_hash)
  VALUES
    (s_demo_teacher, v_org_id, u_demo_teacher, v_site_id, 'Classroom Teacher', crypt('4321', gen_salt('bf')))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.staff_classroom_assignments (organization_id, staff_id, classroom_id, is_primary)
  VALUES
    (v_org_id, s_demo_teacher, v_room_sprouts, true)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.guardians (organization_id, user_id, child_id, relationship, is_primary, can_pickup, consent_signed_at)
  VALUES
    (v_org_id, u_demo_parent, c_milo, 'Parent', true, true, now()),
    (v_org_id, u_demo_parent, c_aria, 'Parent', true, true, now())
  ON CONFLICT DO NOTHING;

  -- Sample Invite Codes (Parent, Teacher, Expired, Used)
  INSERT INTO public.invites (organization_id, site_id, classroom_id, child_id, child_name_hint, email, role, short_code, token, delivery_channel, expires_at, used_at, redeemed_at, created_by)
  VALUES
    (v_org_id, v_site_id, NULL,           c_milo, 'Milo', 'newparent@demo.tinyos',  'parent',  'SB7K2P', 'SUNNY-PARENT-2026', 'email', now() + interval '14 days', NULL, NULL, u_demo_admin),
    (v_org_id, v_site_id, v_room_sprouts, NULL,   NULL,   'newteacher@demo.tinyos', 'teacher', 'ST4M9R', 'SUNNY-STAFF-2026',  'email', now() + interval '14 days', NULL, NULL, u_demo_admin),
    (v_org_id, v_site_id, NULL,           c_aria, 'Aria', 'expired@demo.tinyos',    'parent',  'EXP123', 'SUNNY-EXPIRED-2026','code',  now() - interval '2 days',  NULL, NULL, u_demo_admin),
    (v_org_id, v_site_id, v_room_sprouts, NULL,   NULL,   'used@demo.tinyos',       'teacher', 'USED99', 'SUNNY-USED-2026',   'code',  now() + interval '7 days',  now() - interval '1 day', now() - interval '1 day', u_demo_admin)
  ON CONFLICT (token) DO NOTHING;
END $$;


-- ============================================================================
-- 11. PART F DEV SEED (CENTERS, PROFILES, ACTIVITIES, OBSERVATIONS, EVENTS)
-- ============================================================================
DO $$
DECLARE
  v_center_id UUID := '11111111-1111-4111-8111-111111111111';
  v_room_seedlings UUID := '33333333-3333-4333-8333-333333333301';
  v_room_sprouts   UUID := '33333333-3333-4333-8333-333333333302';
  v_room_saplings  UUID := '33333333-3333-4333-8333-333333333303';

  u_admin   UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11';
  u_teacher UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa12';
  u_parent  UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa13';

  c_milo UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc01';
  c_aria UUID := 'cccccccc-cccc-4ccc-8ccc-cccccccccc04';

  act_1 UUID := '77777777-7777-4777-8777-777777777701';
  act_2 UUID := '77777777-7777-4777-8777-777777777702';
BEGIN
  INSERT INTO public.centers (id, name, slug, country, timezone)
  VALUES (v_center_id, 'Sunnybrook Early Learning', 'sunnybrook', 'US', 'America/Chicago')
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.profiles
  SET
    full_name = COALESCE(NULLIF(full_name, ''), name),
    email = CASE id
      WHEN u_admin THEN 'admin@demo.tinyos'
      WHEN u_teacher THEN 'teacher@demo.tinyos'
      WHEN u_parent THEN 'parent@demo.tinyos'
      ELSE email
    END,
    role = CASE id
      WHEN u_admin THEN 'center_admin'::public.user_role
      WHEN u_teacher THEN 'teacher'::public.user_role
      ELSE 'parent'::public.user_role
    END,
    center_id = v_center_id,
    onboarding_completed = true
  WHERE id IN (u_admin, u_teacher, u_parent);

  INSERT INTO public.center_members (user_id, center_id, role)
  VALUES
    (u_admin,   v_center_id, 'center_admin'::public.user_role),
    (u_teacher, v_center_id, 'teacher'::public.user_role),
    (u_parent,  v_center_id, 'parent'::public.user_role)
  ON CONFLICT (user_id, center_id) DO NOTHING;

  INSERT INTO public.child_guardians (child_id, parent_id, relationship, is_primary)
  VALUES
    (c_milo, u_parent, 'Parent', true),
    (c_aria, u_parent, 'Parent', true)
  ON CONFLICT (child_id, parent_id) DO NOTHING;

  INSERT INTO public.teacher_assignments (teacher_id, classroom_id)
  VALUES
    (u_teacher, v_room_seedlings),
    (u_teacher, v_room_sprouts),
    (u_teacher, v_room_saplings)
  ON CONFLICT (teacher_id, classroom_id) DO NOTHING;

  INSERT INTO public.attendance (child_id, date, status, check_in, marked_by)
  VALUES
    (c_milo, CURRENT_DATE, 'checked_in', now() - interval '2 hours', u_teacher),
    (c_aria, CURRENT_DATE, 'checked_in', now() - interval '2 hours', u_teacher)
  ON CONFLICT (child_id, date) DO NOTHING;

  INSERT INTO public.activities (id, center_id, classroom_id, title, description, category, difficulty, assigned_to_child_id, created_by)
  VALUES
    (act_1, v_center_id, v_room_sprouts, 'Watercolor Leaf Rubbings', 'Trace autumn leaf shapes with watercolors to build fine motor strength.', 'creativity', 'beginner', c_milo, u_teacher),
    (act_2, v_center_id, v_room_saplings, 'Story Circle Sequencing', 'Put three picture cards in morning-noon-night order and retell the story.', 'language', 'intermediate', c_aria, u_teacher)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.observations (child_id, teacher_id, text, media)
  VALUES
    (c_milo, u_teacher, 'Built a four-block lavender tower and shared extra blocks with classmates.', '[]'::jsonb),
    (c_aria, u_teacher, 'Led the morning greeting song and helped set out storybooks.', '[]'::jsonb)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.events (center_id, classroom_id, title, description, starts_at, ends_at, location, created_by)
  VALUES
    (v_center_id, NULL, 'Winter Art Walk & Family Coffee', 'Gallery showcase of classroom artwork in the main hall.', now() + interval '3 days', now() + interval '3 days 2 hours', 'Main Hall', u_admin),
    (v_center_id, v_room_sprouts, 'Sprouts Parent-Teacher Conferences', '15-minute developmental check-in chats with Elena.', now() + interval '6 days', now() + interval '6 days 3 hours', 'Sprouts Room', u_teacher)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.notifications (organization_id, user_id, channel, type, title, body, payload, status)
  VALUES
    (v_center_id, u_parent, 'push', 'observation', 'New Classroom Moment', 'Elena shared a new observation for Milo in Sprouts.', '{"child_id":"cccccccc-cccc-4ccc-8ccc-cccccccccc01"}'::jsonb, 'sent')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.invitations (code, role, center_id, email, expires_at, created_by)
  VALUES
    ('PARTFT1', 'teacher'::public.user_role, v_center_id, NULL, now() + interval '30 days', u_admin),
    ('PARTFA1', 'center_admin'::public.user_role, v_center_id, NULL, now() + interval '30 days', u_admin)
  ON CONFLICT (code) DO NOTHING;
END $$;
