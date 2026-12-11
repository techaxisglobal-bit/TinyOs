import { useCallback, useRef, useState } from 'react';

import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';

/**
 * Shared pull-to-refresh controller backed by appStore sync + TanStack Query invalidation.
 */
export function usePullToRefresh(customRefresh?: () => Promise<void> | void) {
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);

  const onRefresh = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    haptics.light();
    try {
      if (customRefresh) {
        await customRefresh();
      } else {
        await useAppStore.getState().refreshData();
      }
      if (!process.env.JEST_WORKER_ID) {
        await new Promise((resolve) => setTimeout(resolve, 260));
      }
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, [customRefresh]);

  return { refreshing, onRefresh };
}

