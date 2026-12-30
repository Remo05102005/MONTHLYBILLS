// The Android app (android-app/) shows this website and adds its name to the browser's: "... AadhayavyayaApp/1.2".

/** The version of the Android app that this page runs in, such as "1.2". Null in a browser. */
export const androidAppVersion = () => /\bAadhayavyayaApp\/([\w.]{1,15})/.exec(navigator.userAgent)?.[1] ?? null;
