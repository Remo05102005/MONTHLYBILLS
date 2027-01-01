# Your own copy

This sets up the app with your own database, on your own address. The free plans of Firebase and Netlify are enough to
start. Only want to try the code? The [README](../README.md#run-it-on-your-computer) has a shorter way, without accounts.

## 1. Firebase

1. Make a project in the [Firebase console](https://console.firebase.google.com) and add a web app to it.
2. Turn on **Authentication** with email and password, and make a **Realtime Database**. Choose a location outside the
   United States, or add `https://*.firebaseio.com` and `wss://*.firebaseio.com` to the list of allowed addresses
   (`Content-Security-Policy`) in `netlify.toml`.
3. Put your project's settings into `src/firebase/config.js`.
4. Add yourself under Authentication > Users. Put the user id that you see there in place of the one in
   `src/constants/admin.js` and `database.rules.json`. **This account can read everybody's data** and make backups.
5. Copy `database.rules.json` into Realtime Database > Rules and press **Publish**.

## 2. Your addresses

Replace the original project and address with yours in these files:

| File | What |
| --- | --- |
| `netlify/lib/firebase.mjs` | `PROJECT_ID` and `DATABASE`: your Firebase project |
| `public/_redirects` | the database address, for the widget |
| `public/index.html` | the database address in `preconnect` |
| `src/utils/serverAddress.js` | `SITE`: your website |
| `netlify.toml` | the website in `connect-src` |
| `android-app/app/build.gradle.kts` | `APP_URL`, and an `applicationId` of your own |

## 3. Netlify

Connect the repository in Netlify. `netlify.toml` has all build settings. For the assistant, add `GEMINI_API_KEY` as
described in [The assistant](ai-assistant.md). Without it, everything else works.

## 4. Android

The app and the widget are optional. The [Android README](../android-app/README.md) explains the build and the signing key.
The app file in `public/download` is made for the original website, so build your own before you offer it.
