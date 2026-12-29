# Aadhayavyaya widget for Android

A small app with one Home screen widget. It adds expenses to Aadhayavyaya, also without internet.
It needs Android 8 or newer and no other app.

## Build

GitHub builds it on every push that changes `android-app/`: **Actions > Android widget > the latest run >
Artifacts > aadhayavyaya-widget**. The workflow can also be started by hand there.

On a computer with JDK 17 and the Android SDK (Android Studio has both):

```
cd android-app
./gradlew testDebugUnitTest assembleDebug
```

The app is then in `app/build/outputs/apk/debug/app-debug.apk`.

## Install

1. Copy the APK to the phone and open it. Allow the installation when Android asks.
2. Open the app and tap **Connect**. The browser opens; log in and come back.
3. Tap **Add widget to Home screen**. Hold the widget to resize it: 2x2, 4x2, 2x4 and 4x4 each have a layout.

Each GitHub build of the debug app is signed with a new key, so Android refuses to install it over an older
one. Uninstalling also removes expenses that still wait to be sent: open the app and check that nothing is
waiting first. A release build does not have this problem.

## Release

1. Raise `versionCode` and `versionName` in `app/build.gradle.kts`.
2. In Android Studio: **Build > Generate Signed App Bundle / APK**. Make a key the first time and keep it safe,
   outside this repository: every later version needs the same one.
3. Send the APK to people, or the bundle (AAB) to Google Play.

## How it works

- `core/` is plain Kotlin with unit tests: the form, the queue, and the sending.
- An expense goes into a file on the phone first and leaves it only when the database has confirmed it.
  WorkManager sends it when there is internet, also after a restart. Its id never changes, so it cannot be added twice.
- The widget key is made on the phone and is not in any backup. It can be revoked in the web app under
  **Profile > Phone Widget**. Then the widget shows only **Connect** again and keeps what waits.
- An expense that the database refuses 3 times while the login is good is set aside. The app shows it, to try again or remove it.
