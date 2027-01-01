import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const PROJECT_ID = 'aadhyayavyaya';
export const DATABASE = 'https://aadhyayavyaya-default-rtdb.asia-southeast1.firebasedatabase.app';

export const tokenOf = (request) => (request.headers.get('authorization') || '').replace(/^Bearer /i, '');

/** Who asks: { uid }. Fails without a valid sign-in. This needs Google's public keys, and not the database. */
export const verifyUser = async (request) => {
  const token = tokenOf(request);
  if (!token) throw new Error('no token');
  const app = getApps()[0] || initializeApp({ projectId: PROJECT_ID });
  return getAuth(app).verifyIdToken(token);
};
