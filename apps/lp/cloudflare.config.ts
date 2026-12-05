import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'trainlcd-lp',
    tailConsumers: [{ workerName: 'trainlcd-worker-alerts' }],
    compatibilityDate: '2026-11-02',
    domains: ['trainlcd.app'],
  },
});
