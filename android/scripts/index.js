// `node --test android/scripts/` (design D5.6, D7): Node 22 loads this folder as one module, so this
// file loads every *.test.mjs of test/ and the command runs them all. CommonJS on purpose (see
// package.json here): a folder is only loaded through an index.js.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const dir = path.join(__dirname, 'test');
const files = fs
  .readdirSync(dir)
  .filter((name) => name.endsWith('.test.mjs'))
  .sort();
if (files.length === 0) throw new Error('no test file found');
files.reduce((before, name) => before.then(() => import(pathToFileURL(path.join(dir, name)).href)), Promise.resolve());
