import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

/**
 * Next.js 用の ESLint フラット設定
 */
const config = [
  {
    ignores: ['.vinext/**', '.cloudflare/**', '.wrangler/**', 'dist/**', '.next/**', 'node_modules/**'],
  },
  ...nextCoreWebVitals,
  {
    rules: {
      '@next/next/no-page-custom-font': 'off',
    },
  },
];

export default config;
