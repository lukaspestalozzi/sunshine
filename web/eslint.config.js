// ESLint of the website (architecture section 1): typescript-eslint's type-checked recommendations,
// the import layers of `src/`, and the rule that only the ports touch the browser's clock, network,
// storage, location, visibility and wake lock, so that the e2e build can simulate all of them.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, 'src');

/**
 * The layers of `src/` and what each may import (architecture section 1). `packages`: whether bare
 * package imports are allowed. Unlisted folders are free (main.ts, tests, the e2e world).
 */
const LAYERS = {
  core: { may: ['core'], packages: false },
  engine: { may: ['core', 'engine'], packages: true },
  ports: { may: ['core', 'ports', 'e2e'], packages: false },
  'ports/browser': { may: ['core', 'ports', 'ports/browser', 'e2e'], packages: false },
  services: { may: ['core', 'engine', 'ports', 'services'], packages: true },
  app: { may: ['core', 'engine', 'ports', 'services', 'app', 'ui', 'e2e'], packages: true },
  ui: { may: ['core', 'engine', 'ports', 'services', 'app', 'ui', 'e2e'], packages: true },
  e2e: { may: [], packages: false },
};

/** The layer of a file under src/, or null. */
function layerOf(file) {
  const rel = path.relative(src, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  const parts = rel.split(path.sep);
  if (parts[0] === 'ports' && parts[1] === 'browser') return 'ports/browser';
  return parts.length > 1 && parts[0] in LAYERS ? parts[0] : null;
}

const layersPlugin = {
  rules: {
    imports: {
      meta: { type: 'problem', schema: [], messages: { forbidden: '{{from}} may not import {{what}} ({{target}}).' } },
      create(context) {
        const from = layerOf(context.filename);
        if (from === null) return {};
        const allowed = LAYERS[from];
        const check = (node, source) => {
          if (typeof source !== 'string') return;
          if (source === '#ports') {
            context.report({
              node,
              messageId: 'forbidden',
              data: { from, what: 'the ports of a build', target: source },
            });
            return;
          }
          if (!source.startsWith('.')) {
            if (!allowed.packages)
              context.report({ node, messageId: 'forbidden', data: { from, what: 'packages', target: source } });
            return;
          }
          const resolved = path.resolve(path.dirname(context.filename), source);
          const target = layerOf(resolved.endsWith('.ts') || resolved.endsWith('.tsx') ? resolved : `${resolved}.ts`);
          const rel = path.relative(src, resolved);
          if (target === null) {
            const what = rel.startsWith('..') ? 'code outside src/' : 'that file';
            if (rel.startsWith('..') || rel === 'main')
              context.report({ node, messageId: 'forbidden', data: { from, what, target: source } });
            return;
          }
          if (!allowed.may.includes(target))
            context.report({ node, messageId: 'forbidden', data: { from, what: target, target: source } });
        };
        return {
          ImportDeclaration: (node) => check(node, node.source.value),
          ExportAllDeclaration: (node) => check(node, node.source.value),
          ExportNamedDeclaration: (node) => node.source && check(node, node.source.value),
          ImportExpression: (node) => node.source.type === 'Literal' && check(node, node.source.value),
        };
      },
    },
  },
};

const BROWSER_ONLY = 'only src/ports/browser/ may touch it (architecture section 1)';

const restrictedGlobals = [
  'setTimeout',
  'setInterval',
  'clearTimeout',
  'clearInterval',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'requestAnimationFrame',
].map((name) => ({ name, message: `${name}: ${BROWSER_ONLY}; use the ports.` }));

const restrictedProperties = [
  ['Date', 'now'],
  ['navigator', 'geolocation'],
  ['navigator', 'permissions'],
  ['navigator', 'onLine'],
  ['navigator', 'wakeLock'],
  ['document', 'visibilityState'],
  ['document', 'hidden'],
  ['window', 'setTimeout'],
  ['window', 'setInterval'],
  ['window', 'clearTimeout'],
  ['window', 'clearInterval'],
  ['window', 'fetch'],
  ['window', 'localStorage'],
  ['window', 'indexedDB'],
  ['window', 'requestAnimationFrame'],
  ['globalThis', 'setTimeout'],
  ['globalThis', 'fetch'],
  ['performance', 'now'],
].map(([object, property]) => ({ object, property, message: `${object}.${property}: ${BROWSER_ONLY}.` }));

const LOCAL_TIME = [
  'getFullYear',
  'getMonth',
  'getDate',
  'getDay',
  'getHours',
  'getMinutes',
  'getSeconds',
  'getMilliseconds',
  'getTimezoneOffset',
  'getYear',
  'setFullYear',
  'setMonth',
  'setDate',
  'setHours',
  'setMinutes',
  'setSeconds',
  'setMilliseconds',
  'toLocaleString',
  'toLocaleDateString',
  'toLocaleTimeString',
  'toDateString',
  'toTimeString',
].join('|');

const restrictedSyntax = [
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'new Date() reads the device clock: use the clock port (S).',
  },
  {
    selector: "CallExpression[callee.name='Date']",
    message: 'Date() reads the device clock: use the clock port (S).',
  },
  {
    selector: `CallExpression[callee.property.name=/^(${LOCAL_TIME})$/]`,
    message: 'Local-time Date methods depend on the device zone and locale: use core/time with an explicit zone.',
  },
  {
    selector: "MemberExpression[property.name='timeZone'][object.callee.property.name='resolvedOptions']",
    message: 'The device zone is read once, by the platform port (DOM-15).',
  },
];

export default defineConfig(
  { ignores: ['dist/', 'dist-e2e/', 'node_modules/', 'test-results/', 'reports/', '.features-gen/'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: root },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    // The case runner and the step definitions are trust-critical test code with their own review
    // (PROJ-3); they get the recommendations that need no type information.
    files: ['test/cases/**', 'test/bdd/**'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { layers: layersPlugin },
    rules: {
      'layers/imports': 'error',
      'no-restricted-globals': ['error', ...restrictedGlobals],
      'no-restricted-properties': ['error', ...restrictedProperties],
      'no-restricted-syntax': ['error', ...restrictedSyntax],
    },
  },
  {
    // The production ports are the browser's: they may touch it.
    files: ['src/ports/browser/**'],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off', 'no-restricted-syntax': 'off' },
  },
  {
    // Drawing and real-time motions run on frames; the engine times its own work (PERF-1).
    files: ['src/ui/motion.ts', 'src/ui/map/renderer.ts', 'src/ui/time/tape-motion.ts', 'src/engine/**'],
    rules: {
      'no-restricted-globals': ['error', ...restrictedGlobals.filter((r) => r.name !== 'requestAnimationFrame')],
      'no-restricted-properties': [
        'error',
        ...restrictedProperties.filter((r) => !(r.object === 'performance' && r.property === 'now')),
      ],
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
