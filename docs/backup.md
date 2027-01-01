# The backup database

Everything of a person is kept twice: in the main database (Firebase) and in Netlify's own storage
([Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs)), which does not depend on Firebase. It
needs no account, no key and no setting. Only the function `netlify/functions/backup.mjs` can reach it.

## How the copy is made

1. A save goes to the main database, as always. Nothing waits for the backup.
2. A few seconds later the phone tells the backup server **which** records changed (`POST /api/backup`), not what is in them.
3. The server reads those records from the main database, with that person's own sign-in, and puts them into the copy.

Once a day the server reads the whole account instead. The first whole copy of each day is kept for good.

## When the main database is away

| What happened | What the app does |
| --- | --- |
| The phone has no internet, or only its own way to Firebase is broken | As before: it shows what it saw last and keeps changes until the internet is back |
| Firebase answers neither the phone nor the server | It reads from the backup. Changes wait on the phone, and the server holds a copy of them, so other phones see them too |
| Firebase answers, but entries are missing that nobody deleted | The same. The copy does not follow. The profile offers to put them back |

Both sides have to agree, so weak internet never looks like a dead database. When Firebase answers again, the waiting
changes are sent, each one once, and the app goes back by itself. The profile tells about both.

"Missing" means: the copy has a record that is neither in the main database nor in its `trash`, where the app moves
everything it deletes. Only a whole list, a tenth of all entries or an empty account counts as damage.

## Signing in

The server checks Firebase's sign-in token without asking the database. If Firebase cannot sign anybody in any more,
phones that are signed in already use a pass that the server gave them before. It opens only their own copy, and only
while Firebase does not answer. A new phone cannot sign in during that time.

## The files

| File | What |
| --- | --- |
| `netlify/functions/backup.mjs` | the server: who asks, reading the main database, writing the copy |
| `netlify/lib/copy.mjs` | what is missing, what changed: only calculations |
| `src/firebase/backup.js` | the phone: when to ask, when to switch |
| `src/firebase/standby.js` | the phone: which database is in use, and reading from it |
| `src/components/BackupStatus.js` | the part in the profile |

Code that reads a person's data uses `getData`, `subscribeToData` or `readValue`, so that it works with both. Code that
writes uses `saveSafely` or `addData` and `updateData`. Anything else has to call `noteChanged`, or the copy gets it only
with the next daily one.

`GET /api/backup` tells when the last whole copy of any account was made. Chats with the assistant are in the copy, but
the app does not show them while it is on the backup.
