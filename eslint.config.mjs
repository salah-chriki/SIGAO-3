// eslint-config-next 16 ships flat configs: imported as they are (FlatCompat cannot wrap them any more)
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const eslintConfig = [
  {
    ignores: [
      '.next/**',
      // other build folders (NEXT_DIST_DIR), e.g. .next-release from the Windows Server release build
      '.next-*/**',
      'node_modules/**',
      'out/**',
      'build/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'storybook-static/**',
      'reports/**',
      'docs/**',
      'public/**',
      'next-env.d.ts',
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      // Allow intentionally unused args/vars when prefixed with `_`.
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      // French UI copy uses literal quotes in JSX text; escaping them adds noise without catching bugs.
      'react/no-unescaped-entities': 'off',
      // All logging goes through src/lib/logger.ts: it masks personal data and secrets, levels the output and,
      // on the server, writes structured JSON carrying the correlation id.
      'no-console': 'error',
    },
  },
  {
    // Playwright fixtures call `use()`, which is not a React hook.
    files: ['e2e/**'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
    },
  },
  {
    // Config files loaded by Node/Tailwind may use CommonJS plugins.
    files: ['*.config.{ts,mjs,js,cjs}', '.storybook/**'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    // Tests, e2e and tooling scripts: relax rules that only matter for app code.
    files: [
      '**/__tests__/**',
      '**/*.test.{ts,tsx}',
      '**/*.spec.{ts,tsx}',
      'e2e/**',
      'scripts/**',
      'src/test/**',
      '**/*.stories.{ts,tsx}',
      '.storybook/**',
    ],
    rules: {
      'no-console': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@next/next/no-img-element': 'off',
    },
  },
];

export default eslintConfig;
