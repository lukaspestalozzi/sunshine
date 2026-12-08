import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'dist-test/', '.features-gen/', 'test-results/', 'playwright-report/', 'node_modules/'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      // The case harness and the step definitions handle JSON of open shape from the case files.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
);
