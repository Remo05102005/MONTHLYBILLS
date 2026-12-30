const presets = [
  ['@babel/preset-env', { targets: { node: 'current' }, modules: 'commonjs' }],
  ['@babel/preset-react', { runtime: 'automatic' }],
];

module.exports = {
  roots: ['<rootDir>/src'],
  testEnvironment: 'jsdom',
  setupFiles: ['whatwg-fetch'], // jsdom has no fetch, and Firebase asks for it as soon as it is loaded
  transform: { '\\.js$': ['babel-jest', { presets, babelrc: false, configFile: false }] },
  resetMocks: true, // each test starts with fresh pretend functions
};
