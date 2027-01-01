# Browser checks

Opens every page of the web app on a pretend phone and fails when one crashes or stays empty. It also adds an expense and a to-do and checks that they are still there after loading the app again. `crash.spec.js` breaks the app on purpose and checks that the person gets a message and a way on, and that the note about it (`src/utils/appErrors.js`) holds nothing private. `chat.spec.js` asks the assistant with a pretend model and opens past chats again. `attach.spec.js` adds an expense from a photo of a bill in that chat, and sends other files. `form.spec.js` goes through the add expense form: what is missing, the text of Others, own subcategories, changing an entry, writing a note and closing without saving. `dates.spec.js` checks the day of an entry: after midnight in an app that stayed open, and on another day that is chosen. `notes.spec.js` writes, changes and deletes an overall note, also without internet. `backup.spec.js` cuts the app off from the main database and empties that database, with the real backup server. `together.spec.js` checks where the parts meet: no internet, undo, the reports, two accounts on one phone and a new version while the app is open.

It runs by itself on every pull request (`.github/workflows/web.yml`). It uses a pretend database on the same computer (the Firebase emulators, with the real `database.rules.json`), and its browser cannot reach anything on the internet, so the live data is never touched.

To run it by hand (needs Java 11 or newer, and Node 24):

```
npm ci
cd e2e
npm ci
npx playwright install chromium
npm run build
npm test
```

To try the app by hand with the same pretend database, run `npm run build` and `npm start` here, and open http://127.0.0.1:5000. Any made-up email address works for signing up.

A new page in `src/App.js` is checked without a change here.

The checks also run with the site's own list of allowed addresses (`Content-Security-Policy` in `netlify.toml`). If the app needs a new address, or the script in `public/index.html` changes, a check or `npm run build` here names it, and it has to be added there first.
