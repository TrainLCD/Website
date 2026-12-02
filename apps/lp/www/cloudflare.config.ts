import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'trainlcd-www',
    compatibilityDate: '2026-11-02',
    domains: ['www.trainlcd.app'],
    workersDev: false,
  },
});
