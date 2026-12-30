# Security

Please do not open a public issue for a security problem. Report it privately:
[Report a vulnerability](https://github.com/Remo05102005/MONTHLYBILLS/security/advisories/new).
If that page does not open for you, open an issue that only asks for a private contact, without any details.

Say what is affected and how to repeat it. Please test only with your own account, or with the
[pretend database](README.md#run-it-on-your-computer), and never with other people's data.

Only the version on `main` gets fixes. It is the one that is live.

## Good to know

- The Firebase settings in `src/firebase/config.js` are public on purpose. Every Firebase web app sends them to the
  browser. The database rules (`database.rules.json`) decide who can read and write what.
- The key for the assistant is a secret. It is only on the server, as `GEMINI_API_KEY`, and never in this repository.
