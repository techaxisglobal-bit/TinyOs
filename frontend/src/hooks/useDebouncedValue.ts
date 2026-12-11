import { useEffect, useState } from 'react';

/**
 * Debounces rapid input state (such as search queries) so heavy filtering and list renders
 * wait until typing pauses briefly.
 */
export function useDebouncedValue<T>(value: T, delayMs = 160): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [delayMs, value]);

  return debounced;
}
