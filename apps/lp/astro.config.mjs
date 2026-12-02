import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

export default defineConfig({
  output: 'static',
  build: { inlineStylesheets: 'always' },
  srcDir: './src',
  integrations: [
    preact({
      compat: true,
    }),
  ],
});
