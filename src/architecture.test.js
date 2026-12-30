/**
 * @jest-environment node
 */
import fs from 'fs';
import path from 'path';

// How the app is put together, checked on every pull request. A rule that fails here names the file and says why
// the rule is there. The lists of exceptions are old cases: they may get shorter, not longer.

const SRC = __dirname;
const HEAVY = ['recharts', 'jspdf', 'jspdf-autotable', 'html2canvas', 'pdfjs-dist'];
// Screens use everything below them, and nothing below knows a screen.
const SCREENS = ['pages', 'components', 'App.js'];
const BELOW_SCREENS = ['firebase', 'store', 'utils', 'services', 'constants', 'core', 'ai'];

// The first reads old shared chats, which belong to no account. The second notes errors, also when src/firebase is broken.
const USES_DATABASE_ITSELF = ['pages/SharedConversation.js', 'utils/appErrors.js'];
const NOT_USED = ['components/ExpenditureList.js', 'test-sessions.js', 'test-sharing.js', 'utils/storage.js'];

const walk = (folder) => fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(folder, entry.name);
  return entry.isDirectory() ? walk(full) : [full];
});
const nameOf = (file) => path.relative(SRC, file).split(path.sep).join('/');
const files = walk(SRC).filter((file) => file.endsWith('.js') && !/\.test\.js$|setupTests\.js$/.test(file));

const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const resolve = (from, target) => {
  const full = path.resolve(path.dirname(from), target);
  const found = [full, `${full}.js`, path.join(full, 'index.js')].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  return found && nameOf(found);
};

/** { file: { now: what it needs to start, later: what it loads with import() } } */
const imports = Object.fromEntries(files.map((file) => {
  const code = withoutComments(fs.readFileSync(file, 'utf8'));
  const read = (pattern) => [...code.matchAll(pattern)]
    .map(([, target]) => (target.startsWith('.') ? resolve(file, target) : target))
    .filter(Boolean);
  return [nameOf(file), {
    now: read(/^\s*(?:import|export)\s(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm),
    later: read(/\bimport\(\s*['"]([^'"]+)['"]/g),
  }];
}));

const folderOf = (name) => name.split('/')[0];

/** Every file and library reached from `starts`, with the file that asked for it first. */
const reach = (starts, kinds) => {
  const askedBy = new Map(starts.map((name) => [name, null]));
  const open = [...starts];
  while (open.length) {
    const name = open.shift();
    kinds.flatMap((kind) => imports[name]?.[kind] || []).forEach((next) => {
      if (askedBy.has(next)) return;
      askedBy.set(next, name);
      open.push(next);
    });
  }
  return askedBy;
};

test('the check sees the app', () => {
  expect(reach(['index.js'], ['now', 'later']).has('App.js')).toBe(true);
  expect(imports['App.js'].later).toContain('pages/Report.js');
});

test('large libraries are only loaded when they are needed, so that the app starts fast', () => {
  // index.js may hand over to another file at once, so what it loads counts too.
  const atStart = reach(['index.js', ...imports['index.js'].later], ['now']);
  const wrong = HEAVY.filter((library) => atStart.has(library)).map((library) => `${library}, from ${atStart.get(library)}`);
  expect(wrong).toEqual([]);
});

test('no files need each other in a circle, because then one of them starts half empty', () => {
  const circles = [];
  const done = new Set();
  const visit = (name, trail) => {
    if (trail.includes(name)) { circles.push([...trail.slice(trail.indexOf(name)), name].join(' > ')); return; }
    if (done.has(name)) return;
    (imports[name]?.now || []).forEach((next) => imports[next] && visit(next, [...trail, name]));
    done.add(name);
  };
  Object.keys(imports).forEach((name) => visit(name, []));
  expect(circles).toEqual([]);
});

test('only src/firebase talks to the database, so that no save goes around the offline copy', () => {
  const wrong = Object.keys(imports)
    .filter((name) => folderOf(name) !== 'firebase' && [...imports[name].now, ...imports[name].later].includes('firebase/database'))
    .filter((name) => !USES_DATABASE_ITSELF.includes(name));
  expect(wrong).toEqual([]);
});

test('data and calculations do not depend on screens', () => {
  const wrong = Object.keys(imports)
    .filter((name) => BELOW_SCREENS.includes(folderOf(name)))
    .flatMap((name) => imports[name].now.filter((next) => SCREENS.includes(folderOf(next)) && imports[next]).map((next) => `${name} needs ${next}`));
  expect(wrong).toEqual([]);
});

test('every file is used', () => {
  const used = reach(['index.js'], ['now', 'later']);
  expect(Object.keys(imports).filter((name) => !used.has(name) && !NOT_USED.includes(name))).toEqual([]);
});
