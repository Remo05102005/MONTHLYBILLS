<p align="center"><img src="public/logo192.png" width="96" alt="Aadhayavyaya logo: a gold rupee coin in a white pocket"></p>

<h1 align="center">Aadhayavyaya</h1>

<p align="center">
  A simple expense tracker for the web and Android.<br>
  It works without internet, has a Home screen widget, and an assistant that answers questions about your spending.
</p>

<p align="center">
  <a href="https://aadhayavyaya.netlify.app"><b>Open the app</b></a> ·
  <a href="https://aadhayavyaya.netlify.app/download/aadhayavyaya-widget.apk"><b>Download for Android</b></a> ·
  <a href="CONTRIBUTING.md"><b>Contribute</b></a>
</p>

<p align="center">
  <a href="https://github.com/Remo05102005/MONTHLYBILLS/actions/workflows/web.yml"><img src="https://github.com/Remo05102005/MONTHLYBILLS/actions/workflows/web.yml/badge.svg?branch=main" alt="Web app checks"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
</p>

<p align="center">
  <img src="docs/images/home.png" width="24%" alt="Home: the month at a glance">
  <img src="docs/images/book.png" width="24%" alt="Book mode: one day on each page">
  <img src="docs/images/report.png" width="24%" alt="The monthly report">
  <img src="docs/images/assistant.png" width="24%" alt="The assistant answers with a chart">
</p>

The app calls itself by its first name, Common Man. The pictures show made-up data.

## What it does

- **Expenses and income** by category and subcategory, with your own subcategories.
- **Notes** on a day, like a small diary. The monthly report collects them in a Diary section.
- **Overall notes** that belong to no day, in a section of their own.
- **Works offline.** What you add without internet waits on the phone and is sent later, once and only once.
- **Backup by itself.** A second server holds a copy of everything, and the app goes on with it if the main database fails.
- **Monthly report** as a page and as a PDF that you can share.
- **Assistant.** Ask "Where did my money go this month?", or send a photo of a bill. It answers with numbers and charts,
  and saves nothing until you tap Save.
- **Android app** with a Home screen widget that adds an expense without opening the app.
- **To-do list** and **weight tracker** on pages of their own.
- **Book mode**, chosen in the profile: Home becomes a khata, the red account book of Indian shops, with one day on each page.
- **Undo** for deleted records.

## Run it on your computer

You need Node.js 24 and Java 11 or newer. This runs the app with a pretend database on your computer, so it needs no
account and no keys:

```bash
git clone https://github.com/Remo05102005/MONTHLYBILLS.git
cd MONTHLYBILLS
npm ci
cd e2e
npm ci
npm run build
npm start
```

Open http://127.0.0.1:5000 and sign up with any made-up email address. Everything is gone when you stop it. After a
change in the code, run `npm run build` again.

`npm start` in the main folder is different: it reloads by itself, but it talks to the live database of the app.
To run the app for yourself, with your own database, see [Your own copy](docs/self-hosting.md).

## How it is built

| Part | Made with |
| --- | --- |
| Web app | React 18, Material UI, Redux Toolkit, Rsbuild |
| Data and sign-in | Firebase Realtime Database and Authentication |
| Assistant | Google Gemini, behind a Netlify function that holds the key |
| Android app and widget | Kotlin |
| Checks | Jest, Playwright with the Firebase emulators, Android emulators |

```
src/            the web app
  pages/        one file for each page
  components/   parts of the pages
  ai/           the assistant: its agents and tools
  core/         calculations, without screen or database
  firebase/     the only code that talks to the database, and the saving without internet
  store/        what the open pages share (Redux)
  utils/        reports, PDFs and small helpers
netlify/        the server part of the assistant
android-app/    the Android app and widget
e2e/            checks in a real browser
public/         files that are served as they are, also the finished Android app
scripts/        build steps
docs/           guides
```

## Guides

- [How the code fits together](docs/architecture.md)
- [Your own copy](docs/self-hosting.md): Firebase, Netlify and the keys
- [The assistant](docs/ai-assistant.md)
- [The phone widget](docs/widget.md) and [the Android app](android-app/README.md)
- [The browser checks](e2e/README.md)

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Please report security
problems [privately](SECURITY.md).

## License

[MIT](LICENSE)
