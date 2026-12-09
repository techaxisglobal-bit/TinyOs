import { appStorage } from './storage';
import { isSupabaseConfigured, supabase } from './supabase';
import type { ActivityLog, AttendanceRecord } from './types/domain';

export type OfflineMutationKind = 'attendance_upsert' | 'activity_log_insert';

export interface OfflineMutation {
  id: string;
  kind: OfflineMutationKind;
  payload: AttendanceRecord | ActivityLog;
  createdAt: string;
  attempts: number;
  status: 'queued' | 'syncing' | 'conflict' | 'failed';
  conflictReason?: string;
}

const QUEUE_STORAGE_KEY = 'TINYOS_OFFLINE_MUTATION_QUEUE_V1';

export function readOfflineQueue(): OfflineMutation[] {
  const raw = appStorage.getString(QUEUE_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOfflineQueue(queue: OfflineMutation[]): void {
  appStorage.set(QUEUE_STORAGE_KEY, JSON.stringify(queue));
}

export function enqueueOfflineMutation(
  kind: OfflineMutationKind,
  payload: AttendanceRecord | ActivityLog
): OfflineMutation {
  const queue = readOfflineQueue();
  const mutation: OfflineMutation = {
    id: payload.clientMutationId ?? `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    kind,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
    status: 'queued',
  };
  writeOfflineQueue([...queue, mutation]);
  return mutation;
}

export function resolveOfflineConflict(mutationId: string, resolution: 'keep_local' | 'discard_local'): OfflineMutation[] {
  const queue = readOfflineQueue();
  const next =
    resolution === 'discard_local'
      ? queue.filter((m) => m.id !== mutationId)
      : queue.map((m) =>
          m.id === mutationId
            ? { ...m, status: 'queued' as const, conflictReason: undefined, attempts: 0 }
            : m
        );
  writeOfflineQueue(next);
  return next;
}

export interface FlushResult {
  syncedIds: string[];
  conflicts: OfflineMutation[];
  remaining: OfflineMutation[];
}

export async function flushOfflineQueue(
  onLocalSync?: (mutation: OfflineMutation) => void
): Promise<FlushResult> {
  const queue = readOfflineQueue();
  if (queue.length === 0) {
    return { syncedIds: [], conflicts: [], remaining: [] };
  }

  const syncedIds: string[] = [];
  const conflicts: OfflineMutation[] = [];
  const remaining: OfflineMutation[] = [];

  for (const item of queue) {
    if (item.status === 'conflict') {
      conflicts.push(item);
      remaining.push(item);
      continue;
    }

    if (!isSupabaseConfigured) {
      // Demo / local persistence mode simulates deterministic server sync
      syncedIds.push(item.id);
      onLocalSync?.(item);
      continue;
    }

    try {
      if (item.kind === 'attendance_upsert') {
        const rec = item.payload as AttendanceRecord;
        // Conflict check: did server record advance after offline mutation timestamp?
        const { data: existing } = await supabase
          .from('attendance_records')
          .select('updated_at, status')
          .eq('child_id', rec.childId)
          .eq('attendance_date', rec.attendanceDate)
          .maybeSingle();

        if (
          existing?.updated_at &&
          new Date(existing.updated_at).getTime() > new Date(item.createdAt).getTime() &&
          existing.status !== rec.status
        ) {
          const conflicted: OfflineMutation = {
            ...item,
            status: 'conflict',
            conflictReason: `Server already marked ${existing.status} after offline change.`,
          };
          conflicts.push(conflicted);
          remaining.push(conflicted);
          continue;
        }

        const { error } = await supabase.from('attendance_records').upsert(
          {
            organization_id: rec.organizationId,
            site_id: rec.siteId,
            classroom_id: rec.classroomId,
            child_id: rec.childId,
            attendance_date: rec.attendanceDate,
            status: rec.status,
            checked_in_at: rec.checkedInAt,
            checked_out_at: rec.checkedOutAt,
            checked_in_by: rec.checkedInBy,
            checked_out_by: rec.checkedOutBy,
            pickup_person_id: rec.pickupPersonId,
            verification_method: rec.verificationMethod,
            absence_reason: rec.absenceReason,
            client_mutation_id: item.id,
          },
          { onConflict: 'client_mutation_id' }
        );
        if (error) throw error;
        syncedIds.push(item.id);
        onLocalSync?.(item);
      } else if (item.kind === 'activity_log_insert') {
        const log = item.payload as ActivityLog;
        const { error } = await supabase.from('activity_logs').upsert(
          {
            organization_id: log.organizationId,
            site_id: log.siteId,
            classroom_id: log.classroomId,
            child_id: log.childId,
            author_id: log.authorId,
            type: log.type,
            title: log.title,
            notes: log.notes,
            payload: log.payload,
            occurred_at: log.occurredAt,
            requires_parent_ack: log.requiresParentAck,
            client_mutation_id: item.id,
          },
          { onConflict: 'client_mutation_id' }
        );
        if (error) throw error;
        syncedIds.push(item.id);
        onLocalSync?.(item);
      }
    } catch {
      remaining.push({ ...item, attempts: item.attempts + 1, status: 'failed' });
    }
  }

  writeOfflineQueue(remaining);
  return { syncedIds, conflicts, remaining };
}

