import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { backupInfo, isOnBackup, watchBackup } from '../firebase/standby';

/** Keeps the backup of this account up to date. After the first screen, so that it takes nothing away from it. */
export default function useBackup(uid) {
  useEffect(() => {
    if (!uid) return undefined;
    let stop = () => {};
    let isOver = false;
    const timer = setTimeout(() => {
      import('../firebase/backup')
        .then(({ startBackup }) => { if (!isOver) stop = startBackup(uid); })
        .catch(() => {}); // no internet: the next start tries again
    }, isOnBackup(uid) ? 0 : 4000);
    return () => { isOver = true; clearTimeout(timer); stop(); };
  }, [uid]);
}

/** What this phone knows of the backup: see src/firebase/standby.js. */
export const useBackupInfo = (uid) => useSyncExternalStore(watchBackup, useCallback(() => backupInfo(uid), [uid]));
