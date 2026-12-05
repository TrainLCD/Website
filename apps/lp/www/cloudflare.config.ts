import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'trainlcd-www',
    tailConsumers: [{ workerName: 'trainlcd-worker-alerts' }],
    compatibilityDate: '2026-11-02',
    domains: ['www.trainlcd.app'],
    workersDev: false,
  },
});
