#!/usr/bin/env bash
# Builds a copy of the app that talks to the pretend database on this computer. The app's own code is not changed.
set -euo pipefail
cd "$(dirname "$0")"

rm -rf .app
mkdir .app
cp -r ../src ../public ../scripts ../package.json ../database.rules.json .app/
ln -s ../../node_modules .app/node_modules

# The live project's name goes everywhere, so this copy has no way to reach the live database.
live=aadhyayavyaya
grep -rl "$live" .app/src .app/public --include='*.js' --include='*.html' | xargs sed -i "s/$live/demo-checks/g"
cat >> .app/src/firebase/config.js <<'JS'

/* eslint-disable import/first */
import { connectAuthEmulator } from 'firebase/auth';
import { connectDatabaseEmulator } from 'firebase/database';
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
connectDatabaseEmulator(realtimeDb, '127.0.0.1', 9000);
JS

(cd .app && CI=false GENERATE_SOURCEMAP=false DISABLE_ESLINT_PLUGIN=true REACT_APP_GEMINI_API_KEY=none npm run build)

# The site's own list of allowed addresses (netlify.toml), with this computer added.
node - <<'JS'
const fs = require('fs');
const crypto = require('crypto');
const settings = fs.readFileSync('../netlify.toml', 'utf8');
const file = '.app/build/index.html';
const html = fs.readFileSync(file, 'utf8');
for (const [, script] of html.matchAll(/<script>([^]*?)<\/script>/g)) {
  const hash = `'sha256-${crypto.createHash('sha256').update(script).digest('base64')}'`;
  if (!settings.includes(hash)) {
    console.error(`A script in public/index.html is new. In netlify.toml, script-src needs ${hash}`);
    process.exit(1);
  }
}
const policy = settings.match(/Content-Security-Policy = "([^"]+)"/)[1]
  .replace(/; frame-ancestors [^;]+/, '')
  .replace(/(connect-src|script-src|frame-src)/g, '$1 http://127.0.0.1:* ws://127.0.0.1:*');
fs.writeFileSync(file, html.replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${policy}">`));
JS

if grep -rq "$live" .app/build --include='*.js' --include='*.html'; then
  echo "The test copy still names the live database. Stopping."
  exit 1
fi
