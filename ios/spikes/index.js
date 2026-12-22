// Node 22 runs `node --test ios/spikes/` by loading this folder as one module: this file loads
// every test/*.test.mjs, so that the command runs them all.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const folder = path.join(__dirname, 'test');
const files = fs.readdirSync(folder).filter((name) => name.endsWith('.test.mjs')).sort();
if (files.length === 0) throw new Error('no test file found');
files.reduce((before, name) => before.then(() => import(pathToFileURL(path.join(folder, name)).href)), Promise.resolve());
