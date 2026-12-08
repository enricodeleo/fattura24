const js = require('@eslint/js');

module.exports = [
  { ignores: ['lib/**', 'coverage/**', '.codegraph/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: {
        Buffer: 'readonly', console: 'readonly', process: 'readonly',
        setTimeout: 'readonly', clearTimeout: 'readonly', queueMicrotask: 'readonly',
        URLSearchParams: 'readonly', __dirname: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['error', { caughtErrors: 'none' }],
      'eqeqeq': 'error',
      'curly': ['error', 'multi-line'],
      'prefer-const': 'error',
    },
  },
];
