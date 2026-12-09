import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient } from '@tanstack/react-query';

import { querySyncStorage } from './storage';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30,
      gcTime: 1000 * 60 * 60 * 24,
      retry: 1,
    },
  },
});

export const mmkvPersister = createSyncStoragePersister({
  storage: querySyncStorage,
  key: 'TINYOS_QUERY_CACHE_V1',
});

