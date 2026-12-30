import { useCallback, useState } from 'react';

const SLOW_MS = 3000;

/**
 * Without internet a save neither works nor fails: Firebase holds it back, and a form that waits for it hangs.
 * So the page goes on at once, `waiting` tells when a save is still held back, and `onError` runs if it is refused.
 */
export default function useSaving() {
  const [held, setHeld] = useState(0);

  const save = useCallback((promise, onError) => {
    let isHeld = false;
    const timer = setTimeout(() => { isHeld = true; setHeld((n) => n + 1); }, SLOW_MS);
    return Promise.resolve(promise).then(() => true, (error) => {
      console.error('Not saved:', error);
      onError();
      return false;
    }).finally(() => {
      clearTimeout(timer);
      if (isHeld) setHeld((n) => n - 1);
    });
  }, []);

  return { save, waiting: held > 0 };
}
