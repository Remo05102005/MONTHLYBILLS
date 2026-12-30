import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

// Builds the app. Other parts of the app count on the names of the files it makes:
// public/sw.js (asset-manifest.json and /static/), src/utils/appErrors.js (main.*.js, 123.*.chunk.js),
// scripts/preload-start.js (main.js) and the cache header in netlify.toml (/static/).
export default defineConfig(({ command }) => ({
  plugins: [pluginReact()],
  source: {
    entry: { main: './src/index.js' },
    // Libraries are written for new browsers too. Older phones ("browserslist" in package.json) need them translated.
    include: [{ and: [/[\\/]node_modules[\\/]/, { not: /[\\/]node_modules[\\/](core-js|@swc[\\/]helpers)[\\/]/ }] }],
  },
  // Settings of the computer that builds, such as keys, stay out of the public code: no REACT_APP_ or other name is put in.
  html: { template: './public/index.html', scriptLoading: 'defer' },
  server: { port: 3000 },
  splitChunks: { preset: 'none', chunks: 'async' },
  output: {
    distPath: { root: process.env.BUILD_PATH || 'build', js: 'static/js', jsAsync: 'static/js', css: 'static/css', cssAsync: 'static/css', image: 'static/media', svg: 'static/media', font: 'static/media', media: 'static/media' },
    filename: { html: 'index.html', js: '[name].[contenthash:8].js' },
    cleanDistPath: true,
    // The notes about crashes need these to name the place in the code.
    sourceMap: { js: command === 'build' && process.env.GENERATE_SOURCEMAP !== 'false' ? 'source-map' : 'cheap-module-source-map' },
    manifest: {
      filename: 'asset-manifest.json',
      generate: ({ files }) => ({
        files: Object.fromEntries(files
          .filter(({ path }) => !path.endsWith('.LICENSE.txt'))
          .map(({ path, isInitial, name }) => [isInitial && name === 'main.js' ? 'main.js' : path.slice(1), path])),
      }),
    },
  },
  tools: {
    rspack: (config) => {
      if (command !== 'build') return;
      config.output.chunkFilename = 'static/js/[id].[contenthash:8].chunk.js';
      config.optimization.chunkIds = 'deterministic';
      config.optimization.moduleIds = 'deterministic';
    },
  },
}));
