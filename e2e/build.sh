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

if grep -rq "$live" .app/build --include='*.js' --include='*.html'; then
  echo "The test copy still names the live database. Stopping."
  exit 1
fi
