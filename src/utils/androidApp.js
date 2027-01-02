// The Android app (android-app/) shows this website and adds its name to the browser's: "... AadhayavyayaApp/1.2".

/** The version of the Android app that this page runs in, such as "1.2". Null in a browser. */
export const androidAppVersion = () => /\bAadhayavyayaApp\/([\w.]{1,15})/.exec(navigator.userAgent)?.[1] ?? null;

/** Whether this page can open the camera. The Android app can since its version 1.7, browsers always. */
export const canTakePhoto = () => {
  const version = androidAppVersion();
  if (!version) return true;
  const [major, minor = 0] = version.split('.').map(Number);
  return major > 1 || (major === 1 && minor >= 7);
};

/** Tells the Android app something for its phone notifications (core/Notices.kt there). In a browser it does nothing. */
export const tellPhone = (message) => {
  try {
    window.aadhayavyayaPhone?.postMessage(JSON.stringify(message));
  } catch { /* a notification is never worth a fault in the page */ }
};
