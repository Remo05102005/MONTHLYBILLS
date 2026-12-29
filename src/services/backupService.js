// Backups of the whole database, for the admin: share the file or download it.

// Top-level nodes making up the whole database. /users holds every user's data;
// /public_shares holds shared conversations (optional - may be unreadable).
const fetchNode = async (databaseUrl, node, idToken) => {
  const response = await fetch(`${databaseUrl}/${node}.json?auth=${idToken}`);
  if (!response.ok) {
    const errorText = await response.text();
    console.error('Firebase response error:', node, response.status, errorText);
    throw new Error(`Failed to fetch ${node} (${response.status}): ${errorText}`);
  }
  return response.json();
};

/**
 * Fetch the whole database (all users) as raw JSON. Admin-only in practice:
 * Firebase rules must restrict reads of /users to the admin account.
 */
export const fetchFullDatabase = async (currentUser, databaseUrl) => {
  const idToken = await currentUser.getIdToken();
  const users = await fetchNode(databaseUrl, 'users', idToken);
  if (!users) {
    throw new Error('No data found in database');
  }
  let publicShares = null;
  try {
    publicShares = await fetchNode(databaseUrl, 'public_shares', idToken);
  } catch (e) {
    console.warn('Skipping public_shares in backup:', e.message);
  }
  return { users: withoutWidgetKeys(users), public_shares: publicShares };
};

/**
 * A widget key can add expenses to its owner's account, so it does not belong in a file that is sent around.
 * After a restore, people connect their widgets again (see WIDGET_SETUP.md).
 */
export const withoutWidgetKeys = (value) => {
  if (Array.isArray(value)) return value.map(withoutWidgetKeys);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => name !== 'widgetToken' && name !== 'widgetTokens')
      .map(([name, item]) => [name, withoutWidgetKeys(item)])
  );
};

const backupFilename = () => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `firebase-backup-${timestamp}.json`;
};

/**
 * Share the full backup via the device share sheet (WhatsApp, Drive, mail...).
 * Falls back to a file download when file sharing isn't supported.
 */
export const shareBackupJson = async (currentUser, databaseUrl) => {
  const data = await fetchFullDatabase(currentUser, databaseUrl);
  const filename = backupFilename();
  const file = new File([JSON.stringify(data, null, 2)], filename, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Database backup' });
      return 'shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
      // A large backup can take longer to load than the browser lets a tap open the share sheet.
      if (e.name !== 'NotAllowedError') throw e;
    }
  }
  downloadFile(file);
  return 'downloaded';
};

/** Download the full backup directly as a JSON file. */
export const downloadBackupJson = async (currentUser, databaseUrl) => {
  const data = await fetchFullDatabase(currentUser, databaseUrl);
  downloadFile(new File([JSON.stringify(data, null, 2)], backupFilename(), { type: 'application/json' }));
};

const downloadFile = (file) => {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Not at once: some browsers are still reading the file then, and the backup would be empty.
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
