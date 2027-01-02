# Aadhayavyaya for Android

The web app as an Android app, with a Home screen widget that adds expenses, also without internet.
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
2. Open the app and log in.
3. Open your profile (the picture at the top right), then **Phone Widget**, and tap **Add widget to Home screen**. Tap **Connect** on the widget. Hold the widget to resize it: 2x2, 4x2, 2x4 and 4x4 each have a layout.

## Release

Raise `versionCode` and `versionName` in `app/build.gradle.kts` and push a branch named `release/...`. The workflow builds the app and
commits it to the branch as `public/download/aadhayavyaya-widget.apk`; merging to `main` brings it live.
The build starts only if the push to that branch brings a new commit that changes `android-app/`.
Phones with 1.9 or newer then tell of it in a notification, within about 6 hours.

**The signing key.** Android installs an update only if it has the same signature as the version on the phone. The
workflow takes the permanent key from two repository secrets (Settings > Secrets and variables > Actions):

- `WIDGET_KEY_BASE64`: a keystore with a key named `widget`, as base64
- `WIDGET_KEY_PASSWORD`: its password, the same for the store and the key

Keep a copy of both outside GitHub: without them no update is possible. While they are missing, each build has a
throwaway signature. Such a version works, but it has to be uninstalled before a newer one can be installed, and
that also removes expenses that still wait to be sent.

## How it works

- `AppActivity` shows the website itself, so a change to the web app is in the Android app at once, without an update. Only
  changes in `android-app/` need one. The website sees `AadhayavyayaApp/<version>` in the user agent.
- `assets/page.js` runs in the web app before its own code and hands the app what a WebView cannot do: save a file, share,
  copy a picture. `PageBridge` takes it, from pages of the website only. It also lets Back close an open dialog.
- "Take a photo" in the web app opens the phone's own camera app (`AppActivity.Files`), so this app has no camera permission. Never
  add `CAMERA` to the manifest: Android would then refuse to open the camera app until the person allows it here too.
- `Updater` updates the app without a browser, started from the line in the app, the blue arrow in the widget, or **Widget
  settings**. Android asks the person once to allow it ("Allow from this source"). From Android 12 on it installs without
  another question, before that Android asks each time. Android takes only a version with the same signature.
- `core/` is plain Kotlin with unit tests: the form, the queue, and the sending.
- An expense goes into a file on the phone first and leaves it only when the database has confirmed it.
  WorkManager sends it when there is internet, also after a restart. Its id never changes, so it cannot be added twice.
- The widget key is made on the phone and is not in any backup. It can be revoked in the web app under
  **Widgets**. Then the widget shows only **Connect** again and keeps what waits.
- An expense that the database refuses 3 times while the login is good is set aside. The app shows it, to try again or remove it.
- Until someone taps it, the connected widget is only a large moving logo and the small status sign (`widget_logo.xml`,
  `logo_moving.xml`). The first tap shows the form with everything that was in it, and asks the server once. Ten seconds after the
  last use the logo comes back (`Store.openFor`), by an alarm that never wakes the phone. Without a login, Connect stays in view.
- After Save the widget says only "Saved": the status sign and its words are away, and the sending goes on quietly.
- A tap on the moving sign beside Save, on Amount or Note, or beside the tiles opens the small form at once, without a check.
- Only the tap on the logo starts a check of the server and the key (`StatusJob`, `core/StatusCheck.kt`), once, and nothing waits
  for it: everything works without internet. A wave runs through the
  whole widget, and again in the color of the answer: check mark = online, cross = no internet, exclamation mark =
  server problem, arrow = expenses wait, and the check also sends them. The launcher draws all movement (`Widget.Pulse` and
  `Widget.Wave` in `styles.xml`); the app does not run for it, and without animations in the phone's settings it stands still.
- The widget moves once more after a save and when the small form closes, because the form may have covered it.
- `download/version.json` of the website says which version is the newest. The app and the widget's background work read it, at
  most every 6 hours.
- `Notices.kt` makes the notifications on the phone itself, without a push server: at 9 in the evening a reminder if nothing was
  added on this phone that day, a problem with the server or the backup, and a new version (each told once). `WorkManager` wakes it:
  `ReminderWork` each evening, `WatchWork` every 6 hours with internet. The web app tells the rest with `tellPhone`
  (`src/utils/androidApp.js`): that something was added, and how the backup is. From Android 13 on, the app asks for the permission
  once, when the person is signed in. Each kind has its switch in Android: **Widget settings > Notifications**.
