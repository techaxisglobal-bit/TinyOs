import {
  enqueueOfflineMutation,
  flushOfflineQueue,
  readOfflineQueue,
  resolveOfflineConflict,
  writeOfflineQueue,
} from '@/lib/offlineQueue';
import { appStorage } from '@/lib/storage';
import type { AttendanceRecord } from '@/lib/types/domain';

describe('Offline Mutation Queue', () => {
  beforeEach(() => {
    appStorage.remove('TINYOS_OFFLINE_MUTATION_QUEUE_V1');
    writeOfflineQueue([]);
  });

  it('queues attendance mutations with idempotency keys and flushes in demo mode', async () => {
    const rec: AttendanceRecord = {
      id: 'att-1',
      organizationId: 'org-1',
      siteId: 'site-1',
      classroomId: 'room-1',
      childId: 'child-1',
      attendanceDate: '2026-12-06',
      status: 'checked_in',
      verificationMethod: 'hold',
      clientMutationId: 'mut-test-1',
    };

    enqueueOfflineMutation('attendance_upsert', rec);
    expect(readOfflineQueue()).toHaveLength(1);

    const synced: string[] = [];
    const result = await flushOfflineQueue((m) => synced.push(m.id));
    expect(result.syncedIds).toEqual(['mut-test-1']);
    expect(synced).toEqual(['mut-test-1']);
    expect(readOfflineQueue()).toHaveLength(0);
  });

  it('supports conflict resolution (discard_local and keep_local)', () => {
    writeOfflineQueue([
      {
        id: 'mut-conflict-1',
        kind: 'attendance_upsert',
        payload: {
          id: 'att-2',
          organizationId: 'org-1',
          siteId: 'site-1',
          classroomId: 'room-1',
          childId: 'child-2',
          attendanceDate: '2026-12-06',
          status: 'checked_in',
        },
        createdAt: '2026-12-06T12:00:00Z',
        attempts: 1,
        status: 'conflict',
        conflictReason: 'Already checked out on server',
      },
    ]);

    const kept = resolveOfflineConflict('mut-conflict-1', 'keep_local');
    expect(kept[0].status).toBe('queued');

    const discarded = resolveOfflineConflict('mut-conflict-1', 'discard_local');
    expect(discarded).toHaveLength(0);
  });
});

