import { defineConfig } from 'astro/config';
import partytown from '@astrojs/partytown';
import preact from '@astrojs/preact';

export default defineConfig({
  output: 'static',
  build: { inlineStylesheets: 'always' },
  srcDir: './src',
  integrations: [
    partytown({ config: { forward: ['dataLayer.push'] } }),
    preact({
      compat: true,
    }),
  ],
});
