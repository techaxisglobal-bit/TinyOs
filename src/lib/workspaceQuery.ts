import { useQuery, type QueryClient } from '@tanstack/react-query';

import { queryClient } from './queryClient';

export interface WorkspaceSyncSnapshot {
  syncedAt: number;
}

export const WORKSPACE_SYNC_QUERY_KEY = ['tinyos', 'workspace-sync'] as const;

export function getWorkspaceSyncQueryKey(
  userId: string | null | undefined,
  role: string | null | undefined
) {
  return [...WORKSPACE_SYNC_QUERY_KEY, userId ?? 'anon', role ?? 'guest'] as const;
}

/**
 * Runs a cached and request-deduped workspace sync through TanStack Query.
 * Concurrent pull-to-refresh or foreground sync triggers share the same in-flight promise
 * and reuse cached sync state within `staleTime`.
 */
export async function fetchWorkspaceSyncSnapshot(
  options: {
    userId: string | null | undefined;
    role: string | null | undefined;
    isOnline: boolean;
    runSync: () => Promise<void>;
  },
  client: QueryClient = queryClient
): Promise<WorkspaceSyncSnapshot> {
  const queryKey = getWorkspaceSyncQueryKey(options.userId, options.role);
  return client.fetchQuery({
    queryKey,
    staleTime: 1000 * 30,
    queryFn: async () => {
      if (options.isOnline) {
        await options.runSync();
      }
      return {
        syncedAt: Date.now(),
      };
    },
  });
}

/**
 * React Query subscription for workspace sync state inside authenticated screens.
 */
export function useWorkspaceSyncQuery(
  userId: string | null | undefined,
  role: string | null | undefined,
  isOnline: boolean,
  runSync: () => Promise<void>,
  enabled = true
) {
  return useQuery({
    queryKey: getWorkspaceSyncQueryKey(userId, role),
    enabled: Boolean(enabled && userId),
    staleTime: 1000 * 30,
    queryFn: async (): Promise<WorkspaceSyncSnapshot> => {
      if (isOnline) {
        await runSync();
      }
      return {
        syncedAt: Date.now(),
      };
    },
  });
}
