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

## Release

Raise `versionCode` and `versionName` in `app/build.gradle.kts` and push a branch named `release/...`. The workflow builds the app and
commits it to the branch as `public/download/aadhayavyaya-widget.apk`; merging to `main` brings it live.

**The signing key.** Android installs an update only if it has the same signature as the version on the phone. The
workflow takes the permanent key from two repository secrets (Settings > Secrets and variables > Actions):

- `WIDGET_KEY_BASE64`: a keystore with a key named `widget`, as base64
- `WIDGET_KEY_PASSWORD`: its password, the same for the store and the key

Keep a copy of both outside GitHub: without them no update is possible. While they are missing, each build has a
throwaway signature. Such a version works, but it has to be uninstalled before a newer one can be installed, and
that also removes expenses that still wait to be sent.

## How it works

- `core/` is plain Kotlin with unit tests: the form, the queue, and the sending.
- An expense goes into a file on the phone first and leaves it only when the database has confirmed it.
  WorkManager sends it when there is internet, also after a restart. Its id never changes, so it cannot be added twice.
- The widget key is made on the phone and is not in any backup. It can be revoked in the web app under
  **Widgets**. Then the widget shows only **Connect** again and keeps what waits.
- An expense that the database refuses 3 times while the login is good is set aside. The app shows it, to try again or remove it.
- The moving sign beside Save is the status. A tap checks the server and the key in the widget itself (`StatusJob`,
  `core/StatusCheck.kt`): check mark = online, cross = no internet, exclamation mark = server problem, arrow = expenses
  wait, and the tap also sends them. The launcher draws the movement; the app does not run for it.
- When the app is opened it reads `download/version.json` of the website, at most every 6 hours, and shows a line if there
  is a newer version. The line opens the **Widgets** page; the app never installs anything itself.
