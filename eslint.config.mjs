import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

// "npm run lint" stops a pull request for the mistakes that break the app when it runs, such as a name that does
// not exist. The rest of the list only gives warnings, because old code has some of them.

// They exist in every browser window, so a forgotten variable with such a name would go unnoticed.
const EASILY_MISTAKEN = ['addEventListener', 'blur', 'close', 'closed', 'confirm', 'event', 'external', 'find', 'focus',
  'frames', 'history', 'innerHeight', 'innerWidth', 'length', 'location', 'name', 'open', 'opener', 'origin', 'parent',
  'print', 'removeEventListener', 'screen', 'scroll', 'scrollTo', 'scrollX', 'scrollY', 'self', 'status', 'stop', 'top'];

const warnings = Object.fromEntries(Object.keys(js.configs.recommended.rules).map((rule) => [rule, 'warn']));

export default [
  { ignores: ['build/', 'e2e/', 'android-app/', 'public/'] },
  {
    files: ['src/**/*.js'],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, process: 'readonly' },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...warnings,
      'no-empty': 'off',
      'no-undef': 'error',
      'no-const-assign': 'error',
      'no-dupe-keys': 'error',
      'no-import-assign': 'error',
      'no-restricted-globals': ['error', ...EASILY_MISTAKEN],
      'no-unused-vars': ['warn', { varsIgnorePattern: '^React$', args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      eqeqeq: ['warn', 'smart'],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: ['src/**/*.test.js'],
    languageOptions: { globals: { ...globals.jest, ...globals.node } },
  },
];
