import { useCallback, useRef } from 'react';
import { withTimeLimit } from '../firebase/widget';

export const NO_ANSWER = 'No answer yet. Keep the app open: this is sent as soon as there is internet.';

/**
 * Saving for a form. A second tap while the first is on its way does nothing, so nothing is saved twice.
 * Without internet the database waits instead of failing: then the form may close after a few seconds, because the
 * change is already on the screen and is sent later.
 *
 * save(work) starts `work` and returns 'saved', 'waiting' (no answer yet) or 'busy' (a second tap). It throws when the
 * database refuses. `onLateError` is called when that happens only after 'waiting'.
 */
export default function useSaveOnce(onLateError, seconds = 8) {
  const busy = useRef(false);
  const late = useRef(onLateError);
  late.current = onLateError;

  return useCallback(async (work) => {
    if (busy.current) return 'busy';
    busy.current = true;
    try {
      const started = work();
      try {
        await withTimeLimit(started, seconds);
        return 'saved';
      } catch (error) {
        if (!error.timedOut) throw error;
        started.catch((err) => {
          console.error('Not saved after a long wait:', err);
          late.current?.();
        });
        return 'waiting';
      }
    } finally {
      busy.current = false;
    }
  }, [seconds]);
}
