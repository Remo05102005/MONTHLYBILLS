import { useEffect } from 'react';
import { sendWaiting } from '../firebase/outbox';
import useOnReturn from './useOnReturn';

/** Sends what waits on the phone: at the start, and when the person or the internet comes back. */
export default function useSendWaiting(uid) {
  useEffect(() => { if (uid) sendWaiting(uid); }, [uid]);
  useOnReturn(() => { if (uid) sendWaiting(uid); });
}
