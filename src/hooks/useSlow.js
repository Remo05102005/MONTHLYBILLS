import { useEffect, useState } from 'react';

/** True once `busy` has been true for this long without a break. */
export default function useSlow(busy, millis) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return undefined;
    const timer = setTimeout(() => setSlow(true), millis);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [busy, millis]);
  return slow;
}
