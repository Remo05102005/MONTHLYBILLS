const MESSAGES = {
  'auth/network-request-failed': 'No internet. Check your connection and try again.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/invalid-email': 'This email address does not look right. Check it and try again.',
  'auth/missing-email': 'Enter your email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/email-already-in-use': 'This email already has an account. Sign in instead.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/password-does-not-meet-requirements': 'This password is too simple. Use a longer one with letters and numbers.',
  'auth/user-disabled': 'This account is switched off.',
  'auth/user-not-found': 'No account uses this email. Check it, or create an account.',
};

// Firebase says any of these when the email and the password do not belong together.
const WRONG_PASSWORD = ['auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials'];

export const isWrongPassword = (error) => WRONG_PASSWORD.includes(error?.code);

/** What went wrong, in words for the person. The technical text of Firebase is never shown. */
export const authMessage = (error, otherwise = 'Something went wrong. Please try again.') => MESSAGES[error?.code] || otherwise;
