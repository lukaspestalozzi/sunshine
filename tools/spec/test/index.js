// Node 22 runs `node --test tools/spec/test/` by loading this folder as one module: this file
// loads every *.test.mjs beside it, so that the command runs them all. (CommonJS on purpose, see
// package.json here: a folder is only loaded through an index.js.)
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const files = fs.readdirSync(__dirname).filter((name) => name.endsWith('.test.mjs')).sort();
if (files.length === 0) throw new Error('no test file found');
files.reduce((before, name) => before.then(() => import(pathToFileURL(path.join(__dirname, name)).href)), Promise.resolve());
