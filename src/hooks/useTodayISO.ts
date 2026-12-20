import { useEffect, useState } from 'react';
import { getTodayISO } from '../types/health';

/**
 * Returns today's YYYY-MM-DD date string and refreshes automatically at midnight
 * or when the app tab/PWA returns to the foreground.
 */
export function useTodayISO(): string {
  const [today, setToday] = useState<string>(() => getTodayISO());

  useEffect(() => {
    const syncToday = () => {
      const next = getTodayISO();
      setToday((prev) => (prev === next ? prev : next));
    };

    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      2,
    );
    const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());

    const timer = window.setTimeout(syncToday, msUntilMidnight);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncToday();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', syncToday);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', syncToday);
    };
  }, [today]);

  return today;
}
