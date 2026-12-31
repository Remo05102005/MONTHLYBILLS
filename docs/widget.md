# The phone widget

The widget adds expenses without opening the app. Each widget has its own key
(token), which is connected to one account by signing in once. The key does not expire. It can be
revoked in **Widgets**, which opens from the profile page, one widget at a time or all at once.

| The key can | The key cannot |
| --- | --- |
| create expenses in its owner's account | read, edit or delete transactions |
| read the owner's category and subcategory names | add income, or write to any other account |

## 1. Add the database rules (once)

Firebase console > Realtime Database > Rules.

**Do not replace your current rules.** Copy the current ones somewhere safe, then
merge in the three parts of `database.widget-rules.json`:

1. `widgetOwners`: add it beside `users`.
2. `widgets`: add it beside `users`.
3. `transactions`: add it inside `users` > `$uid`, beside the `.read` and
   `.write` that are already there. If your rules call that level something
   other than `$uid`, use that name in the `transactions` rule too.

Then press **Publish**.

Check the rest while you are there: `users/$uid` should be readable and writable
only by its owner (`auth != null && auth.uid === $uid`). If any signed-in user can
read all of `users`, they can also read the widget keys stored in it.

`database.rules.json` holds the complete rules as they were published on 29 December 2026. Change the rules there
first, then publish them, so that there is always a copy.

## 2. The Android app

GitHub Actions builds the app from `android-app/`. On a branch named `release/...` it also signs it and commits it as
`public/download/aadhayavyaya-widget.apk`. A merge to `main` then brings it live on the **Widgets** page.
See the [Android app's README](../android-app/README.md) for releases and the signing key.

## 3. Connect

Tap **Connect** in the widget; the Android app opens. Sign in: the widget is connected by itself. If you are signed in already, tap
**Connect** on the page. The page then leads back to the Android app.

## Notes

- With weak or no internet, an expense waits on the phone and is sent once the internet is back. Each one has a
  fixed name, so sending it twice cannot add it twice.
- Expenses are saved to `users/{uid}/transactions/MM_YYYY`, like those from the app, with an extra `widgetToken`
  field that the rules check.
- The web app shows new widget expenses when the person comes back to its Home page.
- After an expense is edited in the web app, it no longer has a `widgetToken`, so the widget cannot write over it. An
  expense that is deleted, or moved to another month, before the widget had the answer to sending it, can come back once.
- Category names are copied to the widget when it is connected, when the web app's Home page is opened and when
  subcategories are changed.
- Backups leave the widget keys out. After you restore one, delete `widgets` and `widgetOwners` in the database, so
  that no old key goes on working unseen. People then tap **Connect** again.
