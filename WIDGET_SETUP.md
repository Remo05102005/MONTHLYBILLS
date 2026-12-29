# Phone widget setup

The widget adds expenses without opening the app. Each widget has its own key
(token), which is connected to one account by signing in once. The key does not expire. It can be
revoked in **Widgets** in the side menu.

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

## 2. Deploy this branch

The **Widgets** page says that the Android app is being prepared until
`ANDROID_APP_URL` in `src/constants/widget.js` has the address of the app.

## 3. Connect

Tap **Log in** in the widget. After you sign in, the widget is connected by
itself. If you are signed in already, tap **Continue as ...**. Then go to
your Home screen and tap any category on the widget.

## Notes

- With weak or no internet, an expense waits on the phone (up to 100) and is sent with
  the next tap once the internet is back. Each one has a fixed name, so sending it
  twice cannot add it twice.
- Expenses are saved to `users/{uid}/transactions/MM_YYYY`, like those from the app,
  with an extra `widgetToken` field that the rules check.
- Category names are copied to the widget when it is connected and each time the
  app's Home page is opened.
