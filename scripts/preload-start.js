// Runs after `rsbuild build`. The app starts with a small file that asks for the rest (src/index.js). This names
// the rest in index.html, so that the browser fetches everything at once. Without it the app works too, only slower.
// It also takes comments and indents out of index.html, because phones fetch that file at every start.
const fs = require('fs');
const path = require('path');

const build = path.resolve(process.env.BUILD_PATH || 'build');
const page = path.join(build, 'index.html');

const small = fs.readFileSync(page, 'utf8').replace(/<!--[^]*?-->/g, '').replace(/\n\s+/g, '\n');
fs.writeFileSync(page, small);

try {
  const { files } = JSON.parse(fs.readFileSync(path.join(build, 'asset-manifest.json'), 'utf8'));
  const main = fs.readFileSync(path.join(build, files['main.js']), 'utf8');
  // src/index.js has one import(), which became calls like n.e(780)
  const parts = [...new Set([...main.matchAll(/\b\w+\.e\((\d+)\)/g)].map((match) => match[1]))]
    .map((id) => Object.values(files).find((file) => file.startsWith(`/static/js/${id}.`) && file.endsWith('.js')));
  if (!parts.length || parts.length > 6 || parts.includes(undefined)) throw new Error(`parts of the start not found: ${parts}`);

  // The typefaces (src/theme.js) too, or the first words would show in another one. public/sw.js saves what is named here.
  const fonts = Object.values(files).filter((file) => file.endsWith('.woff2'));

  const links = parts.map((file) => `<link rel="preload" as="script" href="${file}"/>`)
    .concat(fonts.map((file) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${file}"/>`)).join('');
  if (!small.includes('<script defer')) throw new Error('no place for them in index.html');
  fs.writeFileSync(page, small.replace('<script defer', `${links}<script defer`));
  console.log(`The start loads together: ${[...parts, ...fonts].join(' ')}`);
} catch (error) {
  console.warn('index.html stays as it is:', error.message);
}
