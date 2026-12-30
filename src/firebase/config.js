import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence } from 'firebase/auth';
import { getDatabase, ref } from 'firebase/database';
import { checkAccount, skipAccountCheck } from '../utils/quickStart';

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBPiKr1Oj3aMMsduowa-iFmspuWC5Ir1YY",
  authDomain: "aadhyayavyaya.firebaseapp.com",
  databaseURL: "https://aadhyayavyaya-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "aadhyayavyaya",
  storageBucket: "aadhyayavyaya.firebasestorage.app",
  messagingSenderId: "878451712583",
  appId: "1:878451712583:web:5ae89577b94a5aa76d0762",
  measurementId: "G-W1N37SKFF1"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
// The same as getAuth, but without its helper for sign-in windows (Google and others). The app signs in with an
// email address only, and on phones every start waited for that helper to load from Google.
const endSkipping = skipAccountCheck();
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
});
auth.authStateReady().finally(endSkipping).then(() => checkAccount(auth));
export const realtimeDb = getDatabase(app);
// The first use of the database opens its connection. Done here, it opens as soon as the account is known, while the
// first screen is still being drawn. In a timeout, because the tests first point it to a database of their own.
setTimeout(() => ref(realtimeDb), 0);

// Initialize Analytics (only in supported environments)
// Loaded after the app has started, so that it does not hold up the first screen.
if (process.env.NODE_ENV === 'production') {
  setTimeout(() => {
    import('firebase/analytics')
      .then(async ({ getAnalytics, isSupported }) => { if (await isSupported()) getAnalytics(app); })
      .catch(() => {});
  }, 4000);
}


export default app;
