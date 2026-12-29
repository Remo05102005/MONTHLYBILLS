import { useEffect, useRef } from 'react';

const SETTLE = 150; // coming back fires several events at once
const SPACING = 3000; // however often the person switches, not more than one call in this time

/** Calls back when the person returns to this tab, or when the internet does. */
export default function useOnReturn(callback) {
  const latest = useRef(callback);
  useEffect(() => { latest.current = callback; });

  useEffect(() => {
    let timer = null;
    let last = 0;
    const returned = () => {
      if (document.visibilityState === 'hidden') return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        last = Date.now();
        latest.current();
      }, Math.max(SETTLE, last + SPACING - Date.now()));
    };
    document.addEventListener('visibilitychange', returned);
    window.addEventListener('focus', returned);
    window.addEventListener('online', returned);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', returned);
      window.removeEventListener('focus', returned);
      window.removeEventListener('online', returned);
    };
  }, []);
}
