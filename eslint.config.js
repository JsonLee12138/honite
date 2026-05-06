import antfu from '@antfu/eslint-config';

export default antfu({
  typescript: true,
  react: true,
  formatters: true,
  stylistic: {
    indent: 2,
    quotes: 'single',
    semi: true,
  },
  rules: {
    'no-console': 'warn',
    '@typescript-eslint/no-explicit-any': 'off',
    'node/prefer-global/process': 'off',
    'node/prefer-global/buffer': 'off',
    'react-refresh/only-export-components': 'off',
    'antfu/no-top-level-await': 'off',
  },
  ignores: [
    'dist/',
    'build/',
    'node_modules/',
    'coverage/',
    '.commitlintrc.cjs',
    '.lintstagedrc',
    'docs/',
    'src/routeTree.gen.ts',
  ],
});
