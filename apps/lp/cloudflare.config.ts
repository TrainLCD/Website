import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'trainlcd-lp',
    compatibilityDate: '2026-11-02',
    domains: ['trainlcd.app'],
  },
});
