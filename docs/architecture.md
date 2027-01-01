# How the code fits together

```
pages and components  >  store  >  src/firebase  >  Realtime Database
          |                             |
     core, utils                 outbox and savedCopy
   (calculations)                (work without internet)
```

`src/architecture.test.js` checks these rules on every pull request:

- Only `src/firebase` talks to the database. Two old exceptions are named in the test.
- Data and calculation code does not depend on screens.
- Large libraries are not in the first load.
- Files do not import each other in a circle.
- Every file is used.

## Data

Everything of a person is under `users/{uid}`:

| Path | What it holds |
| --- | --- |
| `transactions/MM_yyyy/{id}` | expenses, income and notes, by month, so that Home loads only one month |
| `notes/{id}` | overall notes, which belong to no day |
| `customSubcategories/{category}` | the person's own subcategories |
| `todos`, `weights`, `measurements`, `daily`, `settings` | the to-do and weight pages |
| `sessions` | chats with the assistant |
| `trash` | deleted records that can be put back |
| `widgetTokens` | the connected widgets |
| `appErrors` | notes about crashes, without private text |

`widgets` and `widgetOwners`, beside `users`, belong to the [phone widget](widget.md). Dates are stored as ISO text: the
database silently drops `Date` objects.

## Without internet

- **Saving:** `outbox.js` keeps each change on the phone until the database has confirmed it. New code that writes a
  person's records has to use `saveSafely`, or `addData` and `updateData` in `database.js`.
- **Showing:** `savedCopy.js` keeps lists as they were last seen. They show at once and are then replaced.
- **Opening:** `public/sw.js` keeps the app's own files. Its first comment says how to switch it off. Never just delete it.
- **Deleting:** `trash.js` moves a record instead of removing it.

If Firebase itself is away, the app goes on with a [second copy on another server](backup.md).

A read from Firebase without internet neither answers nor fails, it waits. `utils/withTimeLimit.js` puts an end to that.

## The look

A khata, the red cloth account book of Indian shops: cloth with pearls and gold thread on top, gilt-edged paper below.

- `src/khata.js` has the materials: colours, cloth, borders, paper, gold letters. `src/theme.js` gives them to every button, window and field. Only `App.js` loads the theme.
- `Cover`, `Heading`, `Empty`, `Pictures` and `Loader` in `src/components` are the parts of a page. The PDFs take the same colours from `src/utils/reportPaper.js`.
- `html2canvas` makes pictures of some windows. It knows neither repeating gradients nor letters filled with one, so textures are small SVG pictures, and `plainFoil` is for those windows.
- Nothing may stay animated after it has arrived (no `both` or `forwards`): it would cost work with every scroll.

## Going live

Netlify builds `main` and puts it live within minutes. `scripts/netlify-skip-build.sh` skips the build when nothing on the
site changed. `/build.txt` on the site names the commit that is live.

The Android app shows the website, so a change to the web app needs no new Android version. See the
[Android README](../android-app/README.md) for a release.

Load a page or a large part with `utils/lazyPage.js`, not with `React.lazy`: an app that was open during an update then
finds the new files by itself.
