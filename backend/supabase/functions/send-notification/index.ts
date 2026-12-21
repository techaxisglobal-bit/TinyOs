import { sendTransactionalEmail } from '../_shared/emailSender.ts';
import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

type AppRole = 'parent' | 'teacher' | 'director';

type NotificationTarget =
  | { scope: 'org_all'; includeSender?: boolean }
  | { scope: 'directors'; includeSender?: boolean }
  | { scope: 'role'; roles: AppRole[]; includeSender?: boolean }
  | { scope: 'classroom'; classroomId: string; includeSender?: boolean }
  | { scope: 'child_guardians'; childId: string; includeSender?: boolean }
  | { scope: 'child_staff'; childId: string; includeSender?: boolean }
  | { scope: 'conversation'; conversationId: string; includeSender?: boolean };

interface UserPrefs {
  push?: boolean;
  email?: boolean;
  sms?: boolean;
  emergency_bypass?: boolean;
  emergencyBypass?: boolean;
  announcements?: boolean;
  messages?: boolean;
  attendance?: boolean;
  reports?: boolean;
  incidents?: boolean;
  meetings?: boolean;
  billing?: boolean;
  ratioAlerts?: boolean;
}

interface UserRow {
  id: string;
  email: string | null;
  phone: string | null;
  expo_push_token: string | null;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  notification_preferences: UserPrefs | null;
}

interface PushTicket {
  status?: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

const EVENT_TO_PREF_KEY: Record<string, keyof UserPrefs> = {
  announcement: 'announcements',
  meeting: 'meetings',
  meeting_rsvp: 'meetings',
  event: 'meetings',
  attendance: 'attendance',
  absence: 'attendance',
  observation: 'reports',
  eod_report: 'reports',
  learning: 'reports',
  incident: 'incidents',
  incident_ack: 'incidents',
  message: 'messages',
  invoice: 'billing',
  payment: 'billing',
  ratio_alert: 'ratioAlerts',
};

const EXPO_PUSH_BATCH_SIZE = 100;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function isWithinQuietHours(start?: string | null, end?: string | null): boolean {
  if (!start || !end) return false;
  const hhmm = new Date().toTimeString().slice(0, 5);
  if (start <= end) {
    return hhmm >= start && hhmm <= end;
  }
  return hhmm >= start || hhmm <= end;
}

function normalizeDbRole(raw: string | null | undefined): AppRole | null {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'director' || v === 'center_admin' || v === 'center' || v === 'admin' || v === 'owner') {
    return 'director';
  }
  if (v === 'teacher' || v === 'staff') return 'teacher';
  if (v === 'parent' || v === 'guardian') return 'parent';
  return null;
}

function isEventEnabledForUser(prefs: UserPrefs, eventKey?: string | null, priority?: string): boolean {
  if (priority === 'emergency') return true;
  if (!eventKey) return true;
  const prefKey = EVENT_TO_PREF_KEY[eventKey];
  if (!prefKey) return true;
  return prefs[prefKey] !== false;
}

async function resolveCallerRoles(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  userId: string
): Promise<Set<AppRole>> {
  const found = new Set<AppRole>();
  const { data: roleRows } = await admin
    .from('roles')
    .select('role')
    .eq('organization_id', organizationId)
    .eq('user_id', userId)
    .eq('status', 'active');

  for (const row of roleRows ?? []) {
    const normalized = normalizeDbRole(row.role as string);
    if (normalized) found.add(normalized);
  }

  if (found.size === 0) {
    const { data: memberRows } = await admin
      .from('center_members')
      .select('role')
      .eq('center_id', organizationId)
      .eq('user_id', userId);
    for (const row of memberRows ?? []) {
      const normalized = normalizeDbRole(row.role as string);
      if (normalized) found.add(normalized);
    }
  }

  return found;
}

async function getChildClassroomId(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  childId: string
): Promise<{ ok: boolean; classroomId: string | null }> {
  const { data: child } = await admin
    .from('children')
    .select('id, organization_id, center_id, classroom_id')
    .eq('id', childId)
    .maybeSingle();

  if (!child) return { ok: false, classroomId: null };
  const childOrg = child.organization_id ?? child.center_id;
  if (childOrg !== organizationId) return { ok: false, classroomId: null };
  return { ok: true, classroomId: (child.classroom_id as string | null) ?? null };
}

async function getChildGuardianUserIds(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  childIds: string[]
): Promise<Set<string>> {
  const ids = new Set<string>();
  if (childIds.length === 0) return ids;

  const [gRes, cgRes] = await Promise.all([
    admin.from('guardians').select('user_id').eq('organization_id', organizationId).in('child_id', childIds),
    admin.from('child_guardians').select('parent_id').in('child_id', childIds),
  ]);

  for (const row of gRes.data ?? []) {
    if (row.user_id) ids.add(String(row.user_id));
  }
  for (const row of cgRes.data ?? []) {
    if (row.parent_id) ids.add(String(row.parent_id));
  }
  return ids;
}

async function getClassroomStaffUserIds(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  classroomId: string
): Promise<Set<string>> {
  const ids = new Set<string>();
  const [scaRes, taRes] = await Promise.all([
    admin
      .from('staff_classroom_assignments')
      .select('staff_id, staff:staff_id(user_id, is_active)')
      .eq('organization_id', organizationId)
      .eq('classroom_id', classroomId),
    admin.from('teacher_assignments').select('teacher_id').eq('classroom_id', classroomId),
  ]);

  for (const row of scaRes.data ?? []) {
    const staffRel = row.staff as { user_id?: string; is_active?: boolean } | null;
    if (staffRel?.user_id && staffRel.is_active !== false) {
      ids.add(String(staffRel.user_id));
    }
  }
  for (const row of taRes.data ?? []) {
    if (row.teacher_id) ids.add(String(row.teacher_id));
  }
  return ids;
}

async function getRoleUserIds(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  targetRoles: AppRole[]
): Promise<Set<string>> {
  const ids = new Set<string>();
  if (targetRoles.length === 0) return ids;
  const { data } = await admin
    .from('roles')
    .select('user_id')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .in('role', targetRoles);
  for (const row of data ?? []) {
    if (row.user_id) ids.add(String(row.user_id));
  }
  return ids;
}

async function isGuardianOfChild(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  childId: string,
  userId: string
): Promise<boolean> {
  const guardians = await getChildGuardianUserIds(admin, organizationId, [childId]);
  return guardians.has(userId);
}

async function isTeacherOfClassroom(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  classroomId: string,
  userId: string
): Promise<boolean> {
  const staff = await getClassroomStaffUserIds(admin, organizationId, classroomId);
  return staff.has(userId);
}

async function getPrimaryRolesForUsers(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  userIds: string[]
): Promise<Map<string, AppRole>> {
  const map = new Map<string, AppRole>();
  if (userIds.length === 0) return map;
  const { data } = await admin
    .from('roles')
    .select('user_id, role')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .in('user_id', userIds);

  const priority: Record<AppRole, number> = { director: 1, teacher: 2, parent: 3 };
  for (const row of data ?? []) {
    const uid = String(row.user_id);
    const normalized = normalizeDbRole(row.role as string);
    if (!normalized) continue;
    const prev = map.get(uid);
    if (!prev || priority[normalized] < priority[prev]) {
      map.set(uid, normalized);
    }
  }
  return map;
}

function defaultRouteForRole(role: AppRole | undefined): string {
  if (role === 'director') return '/(center)/pulse';
  if (role === 'teacher') return '/(teacher)/room';
  return '/(parent)/today';
}

function resolveChannelId(eventKey?: string | null, priority?: string, explicitChannelId?: string): string {
  if (explicitChannelId) return explicitChannelId;
  if (priority === 'emergency' || eventKey === 'incident' || eventKey === 'ratio_alert') return 'urgent';
  if (eventKey === 'message') return 'messages';
  if (eventKey === 'announcement' || eventKey === 'meeting' || eventKey === 'meeting_rsvp' || eventKey === 'event') {
    return 'meetings';
  }
  if (
    eventKey === 'attendance' ||
    eventKey === 'absence' ||
    eventKey === 'observation' ||
    eventKey === 'eod_report' ||
    eventKey === 'incident_ack' ||
    eventKey === 'learning'
  ) {
    return 'reports';
  }
  return 'default';
}

async function resolveRecipientsFromTarget(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  callerId: string,
  callerRoles: Set<AppRole>,
  target: NotificationTarget
): Promise<{ ok: true; userIds: string[] } | { ok: false; status: number; error: string }> {
  const isDirector = callerRoles.has('director');
  const isTeacher = callerRoles.has('teacher');
  const recipientSet = new Set<string>();

  if (target.scope === 'org_all') {
    if (!isDirector) {
      return { ok: false, status: 403, error: 'Forbidden: only directors can broadcast to the whole center' };
    }
    const all = await getRoleUserIds(admin, organizationId, ['parent', 'teacher', 'director']);
    all.forEach((id) => recipientSet.add(id));
  } else if (target.scope === 'directors') {
    const dirs = await getRoleUserIds(admin, organizationId, ['director']);
    dirs.forEach((id) => recipientSet.add(id));
  } else if (target.scope === 'role') {
    const allowed =
      isDirector || (isTeacher && target.roles.every((r) => r === 'director'));
    if (!allowed) {
      return { ok: false, status: 403, error: 'Forbidden: role target exceeds caller permissions' };
    }
    const matched = await getRoleUserIds(admin, organizationId, target.roles);
    matched.forEach((id) => recipientSet.add(id));
  } else if (target.scope === 'classroom') {
    if (!target.classroomId) return { ok: false, status: 400, error: 'classroomId is required' };
    if (!isDirector && !(isTeacher && (await isTeacherOfClassroom(admin, organizationId, target.classroomId, callerId)))) {
      return { ok: false, status: 403, error: 'Forbidden: caller is not assigned to this classroom' };
    }
    const { data: roomChildren } = await admin
      .from('children')
      .select('id')
      .eq('classroom_id', target.classroomId);
    const childIds = (roomChildren ?? []).map((c) => String(c.id));
    const [guardians, staff, dirs] = await Promise.all([
      getChildGuardianUserIds(admin, organizationId, childIds),
      getClassroomStaffUserIds(admin, organizationId, target.classroomId),
      getRoleUserIds(admin, organizationId, ['director']),
    ]);
    guardians.forEach((id) => recipientSet.add(id));
    staff.forEach((id) => recipientSet.add(id));
    dirs.forEach((id) => recipientSet.add(id));
  } else if (target.scope === 'child_guardians') {
    if (!target.childId) return { ok: false, status: 400, error: 'childId is required' };
    const childInfo = await getChildClassroomId(admin, organizationId, target.childId);
    if (!childInfo.ok) return { ok: false, status: 404, error: 'Child not found in organization' };
    if (
      !isDirector &&
      !(
        isTeacher &&
        childInfo.classroomId &&
        (await isTeacherOfClassroom(admin, organizationId, childInfo.classroomId, callerId))
      )
    ) {
      return { ok: false, status: 403, error: 'Forbidden: caller cannot notify guardians for this child' };
    }
    const guardians = await getChildGuardianUserIds(admin, organizationId, [target.childId]);
    guardians.forEach((id) => recipientSet.add(id));
  } else if (target.scope === 'child_staff') {
    if (!target.childId) return { ok: false, status: 400, error: 'childId is required' };
    const childInfo = await getChildClassroomId(admin, organizationId, target.childId);
    if (!childInfo.ok) return { ok: false, status: 404, error: 'Child not found in organization' };
    const isChildParent = await isGuardianOfChild(admin, organizationId, target.childId, callerId);
    if (!isDirector && !isTeacher && !isChildParent) {
      return { ok: false, status: 403, error: 'Forbidden: caller cannot notify staff for this child' };
    }
    const [staff, dirs] = await Promise.all([
      childInfo.classroomId
        ? getClassroomStaffUserIds(admin, organizationId, childInfo.classroomId)
        : Promise.resolve(new Set<string>()),
      getRoleUserIds(admin, organizationId, ['director']),
    ]);
    staff.forEach((id) => recipientSet.add(id));
    dirs.forEach((id) => recipientSet.add(id));
  } else if (target.scope === 'conversation') {
    if (!target.conversationId) return { ok: false, status: 400, error: 'conversationId is required' };
    const { data: conv } = await admin
      .from('conversations')
      .select('id, organization_id')
      .eq('id', target.conversationId)
      .maybeSingle();
    if (!conv || conv.organization_id !== organizationId) {
      return { ok: false, status: 404, error: 'Conversation not found in organization' };
    }
    const { data: participants } = await admin
      .from('conversation_participants')
      .select('user_id')
      .eq('conversation_id', target.conversationId);
    const participantIds = (participants ?? []).map((p) => String(p.user_id));
    if (!isDirector && !participantIds.includes(callerId)) {
      return { ok: false, status: 403, error: 'Forbidden: caller is not a conversation participant' };
    }
    participantIds.forEach((id) => recipientSet.add(id));
  } else {
    return { ok: false, status: 400, error: 'Unsupported target scope' };
  }

  if (!target.includeSender) {
    recipientSet.delete(callerId);
  }
  return { ok: true, userIds: Array.from(recipientSet) };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    const payload = await req.json();
    const {
      organizationId,
      recipientUserIds = [],
      target,
      title,
      body,
      priority = 'normal',
      channels = ['push'],
      data = {},
      eventKey,
      category,
      channelId,
      routeByRole,
    } = payload as {
      organizationId?: string;
      recipientUserIds?: string[];
      target?: NotificationTarget;
      title?: string;
      body?: string;
      priority?: 'normal' | 'urgent' | 'emergency';
      channels?: string[];
      data?: Record<string, unknown>;
      eventKey?: string;
      category?: 'achievement' | 'message' | 'reminder' | 'alert';
      channelId?: string;
      routeByRole?: Partial<Record<AppRole, string>>;
    };

    if (!organizationId || typeof organizationId !== 'string') {
      return jsonResponse({ error: 'organizationId is required' }, 400);
    }
    if (!title || typeof title !== 'string') {
      return jsonResponse({ error: 'title is required' }, 400);
    }

    const admin = createAdminClient();
    const callerRoles = await resolveCallerRoles(admin, organizationId, user.id);
    if (callerRoles.size === 0) {
      return jsonResponse({ error: 'Forbidden: active organization membership required' }, 403);
    }

    let resolvedRecipientIds: string[] = [];
    if (target) {
      const targetRes = await resolveRecipientsFromTarget(admin, organizationId, user.id, callerRoles, target);
      if (!targetRes.ok) {
        return jsonResponse({ error: targetRes.error }, targetRes.status);
      }
      resolvedRecipientIds = targetRes.userIds;
    } else {
      const isStaffOrDirector = callerRoles.has('director') || callerRoles.has('teacher');
      const isSelfPushTest =
        Array.isArray(recipientUserIds) &&
        recipientUserIds.length === 1 &&
        recipientUserIds[0] === user.id &&
        Array.isArray(channels) &&
        channels.every((ch) => ch === 'push');

      if (!isStaffOrDirector && !isSelfPushTest) {
        return jsonResponse({ error: 'Forbidden: only staff or directors can target arbitrary user IDs' }, 403);
      }
      resolvedRecipientIds = Array.from(new Set(recipientUserIds.filter((id) => typeof id === 'string')));
    }

    if (resolvedRecipientIds.length === 0) {
      return jsonResponse({ ok: true, results: [], recipientCount: 0 });
    }

    const usersQuery = admin
      .from('users')
      .select('id, email, phone, expo_push_token, quiet_hours_start, quiet_hours_end, notification_preferences')
      .in('id', resolvedRecipientIds);
    const scopedUsersQuery = target ? usersQuery : usersQuery.eq('organization_id', organizationId);

    const [usersRes, tokenRowsRes, roleMap] = await Promise.all([
      scopedUsersQuery,
      admin
        .from('push_tokens')
        .select('user_id, expo_push_token')
        .eq('is_active', true)
        .in('user_id', resolvedRecipientIds),
      getPrimaryRolesForUsers(admin, organizationId, resolvedRecipientIds),
    ]);

    const users = (usersRes.data ?? []) as UserRow[];
    const tokensByUser = new Map<string, Set<string>>();
    if (!tokenRowsRes.error) {
      for (const row of tokenRowsRes.data ?? []) {
        const uid = String(row.user_id);
        const tok = String(row.expo_push_token ?? '').trim();
        if (!tok) continue;
        if (!tokensByUser.has(uid)) tokensByUser.set(uid, new Set());
        tokensByUser.get(uid)!.add(tok);
      }
    }
    for (const u of users) {
      const fallbackToken = u.expo_push_token?.trim();
      if (fallbackToken) {
        if (!tokensByUser.has(u.id)) tokensByUser.set(u.id, new Set());
        tokensByUser.get(u.id)!.add(fallbackToken);
      }
    }

    const effectiveChannelId = resolveChannelId(eventKey, priority, channelId);
    const effectiveCategory = category ?? (eventKey === 'message' ? 'message' : eventKey === 'incident' || eventKey === 'announcement' || eventKey === 'ratio_alert' || eventKey === 'absence' ? 'alert' : 'reminder');
    const results: Array<{ userId: string; channel: string; status: string }> = [];
    const pushQueue: Array<{
      userId: string;
      token: string;
      message: Record<string, unknown>;
    }> = [];
    const pendingPushInserts = new Map<
      string,
      { userId: string; enrichedData: Record<string, unknown>; hadToken: boolean }
    >();

    for (const u of users) {
      const prefs: UserPrefs = u.notification_preferences ?? {
        push: true,
        email: true,
        sms: false,
        emergency_bypass: true,
      };
      const recipientRole = roleMap.get(u.id);
      const roleRoute =
        (recipientRole && routeByRole?.[recipientRole]) ||
        (typeof data.route === 'string' ? data.route : undefined) ||
        defaultRouteForRole(recipientRole);
      const enrichedData: Record<string, unknown> = {
        ...data,
        route: roleRoute,
        category: effectiveCategory,
        eventKey: eventKey ?? 'general',
      };

      const quiet = isWithinQuietHours(u.quiet_hours_start, u.quiet_hours_end);
      const bypassQuiet =
        priority === 'emergency' &&
        prefs.emergency_bypass !== false &&
        prefs.emergencyBypass !== false;

      if (!isEventEnabledForUser(prefs, eventKey, priority)) {
        results.push({ userId: u.id, channel: 'push', status: 'suppressed_preference' });
        continue;
      }

      for (const channel of channels) {
        if (quiet && !bypassQuiet) {
          await admin.from('notifications').insert({
            organization_id: organizationId,
            user_id: u.id,
            channel,
            title,
            body: body ?? '',
            type: eventKey ?? 'general',
            event_key: eventKey ?? null,
            data: enrichedData,
            payload: enrichedData,
            status: 'suppressed_quiet_hours',
          });
          results.push({ userId: u.id, channel, status: 'suppressed_quiet_hours' });
          continue;
        }

        if (channel === 'push') {
          if (prefs.push === false) {
            results.push({ userId: u.id, channel: 'push', status: 'suppressed_preference' });
            continue;
          }
          const tokens = Array.from(tokensByUser.get(u.id) ?? []);
          pendingPushInserts.set(u.id, { userId: u.id, enrichedData, hadToken: tokens.length > 0 });
          for (const token of tokens) {
            pushQueue.push({
              userId: u.id,
              token,
              message: {
                to: token,
                title,
                body: body ?? '',
                data: enrichedData,
                sound: 'default',
                priority: priority === 'emergency' ? 'high' : 'default',
                channelId: effectiveChannelId,
              },
            });
          }
          continue;
        }

        let status: 'sent' | 'queued' = 'sent';
        if (channel === 'email' && prefs.email !== false && u.email) {
          const emailRes = await sendTransactionalEmail({
            to: u.email,
            subject: title,
            text: String(body ?? ''),
          });
          if (!emailRes.sent) status = 'queued';
        } else if (channel === 'sms' && (prefs.sms || priority === 'emergency') && u.phone) {
          const sid = Deno.env.get('TWILIO_ACCOUNT_SID');
          const authToken = Deno.env.get('TWILIO_AUTH_TOKEN');
          const from = Deno.env.get('TWILIO_FROM_NUMBER');
          if (sid && authToken && from) {
            const form = new URLSearchParams({ To: u.phone, From: from, Body: `${title}: ${body ?? ''}` });
            const smsRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
              method: 'POST',
              headers: {
                Authorization: `Basic ${btoa(`${sid}:${authToken}`)}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: form.toString(),
            });
            if (!smsRes.ok) status = 'queued';
          } else {
            status = 'queued';
          }
        } else {
          status = 'queued';
        }

        await admin.from('notifications').insert({
          organization_id: organizationId,
          user_id: u.id,
          channel,
          title,
          body: body ?? '',
          type: eventKey ?? 'general',
          event_key: eventKey ?? null,
          data: enrichedData,
          payload: enrichedData,
          status,
          sent_at: status === 'sent' ? new Date().toISOString() : null,
        });
        results.push({ userId: u.id, channel, status });
      }
    }

    // Batch-deliver push messages via Expo Push API (max 100 messages per request)
    const userPushStatus = new Map<string, 'sent' | 'failed'>();
    const deadTokens: string[] = [];

    for (let i = 0; i < pushQueue.length; i += EXPO_PUSH_BATCH_SIZE) {
      const batch = pushQueue.slice(i, i + EXPO_PUSH_BATCH_SIZE);
      try {
        const expoRes = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(batch.map((item) => item.message)),
        });

        if (!expoRes.ok) {
          for (const item of batch) {
            if (userPushStatus.get(item.userId) !== 'sent') {
              userPushStatus.set(item.userId, 'failed');
            }
          }
          continue;
        }

        const expoJson = (await expoRes.json()) as { data?: PushTicket[] };
        const tickets = Array.isArray(expoJson?.data) ? expoJson.data : [];
        batch.forEach((item, idx) => {
          const ticket = tickets[idx];
          if (ticket?.status === 'ok') {
            userPushStatus.set(item.userId, 'sent');
          } else {
            if (userPushStatus.get(item.userId) !== 'sent') {
              userPushStatus.set(item.userId, 'failed');
            }
            if (ticket?.details?.error === 'DeviceNotRegistered') {
              deadTokens.push(item.token);
            }
          }
        });
      } catch {
        for (const item of batch) {
          if (userPushStatus.get(item.userId) !== 'sent') {
            userPushStatus.set(item.userId, 'failed');
          }
        }
      }
    }

    if (deadTokens.length > 0) {
      const uniqueDead = Array.from(new Set(deadTokens));
      await Promise.all([
        admin.from('push_tokens').update({ is_active: false }).in('expo_push_token', uniqueDead),
        admin.from('users').update({ expo_push_token: null }).in('expo_push_token', uniqueDead),
      ]);
    }

    for (const entry of pendingPushInserts.values()) {
      const status = !entry.hadToken ? 'queued' : userPushStatus.get(entry.userId) ?? 'failed';
      await admin.from('notifications').insert({
        organization_id: organizationId,
        user_id: entry.userId,
        channel: 'push',
        title,
        body: body ?? '',
        type: eventKey ?? 'general',
        event_key: eventKey ?? null,
        data: entry.enrichedData,
        payload: entry.enrichedData,
        status,
        sent_at: status === 'sent' ? new Date().toISOString() : null,
      });
      results.push({ userId: entry.userId, channel: 'push', status });
    }

    return jsonResponse({
      ok: true,
      recipientCount: users.length,
      pushDispatchedCount: pushQueue.length,
      deactivatedTokens: deadTokens.length,
      results,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    const msg = err instanceof Error ? err.message : 'Internal error';
    return jsonResponse({ error: msg }, 500);
  }
});
