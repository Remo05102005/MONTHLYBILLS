# Contributing

Thank you for helping. Small, focused changes are the easiest to review and merge.

## Report a problem or an idea

[Open an issue](https://github.com/Remo05102005/MONTHLYBILLS/issues/new/choose). For a problem, say what you did, what
happened and what you expected. Leave out private details, such as your expenses or your email address.
Report security problems [privately](SECURITY.md).

## Change the code

1. Fork the repository and make a branch.
2. Run the app with the pretend database, as in the [README](README.md#run-it-on-your-computer).
3. Make the change. Add a test if it fixes a bug or adds a calculation.
4. Run the checks:

   ```bash
   npm run lint
   npm test
   npm run build
   node --test netlify/ai.test.mjs   # only after a change in netlify/
   ```

   The [browser checks](e2e/README.md) need more time. GitHub runs all of them on your pull request.
5. Open a pull request and say what changes for the person who uses the app.

## What we care about

- **Simple first.** The app is for everyday use on a phone. A new feature has to be worth the space it takes.
- **Never lose data.** Records are written only through `src/firebase`, which keeps them on the phone until the database
  has confirmed them. A delete goes to the trash, so that it can be undone.
- **Fast to open.** Large libraries, such as charts and PDFs, load only when they are needed.

`src/architecture.test.js` checks the last two, and that every file in `src` is used. More in
[How the code fits together](docs/architecture.md).

By contributing, you agree that your work is published under the [MIT license](LICENSE).
Please be kind and respectful to everyone here.
