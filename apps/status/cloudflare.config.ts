import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => ({
  worker: {
    name: "trainlcd-status",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-02",
    compatibilityFlags: ["nodejs_compat"],
    domains: ["status.trainlcd.app"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      STATUS_SNAPSHOTS: bindings.kv(),
      DB: bindings.d1({
        name: "trainlcd-status",
        id:
          mode === "development"
            ? "00000000-0000-4000-8000-000000000001"
            : process.env.STATUS_D1_DATABASE_ID,
      }),
      STATUS_UPDATE_API_KEY: bindings.secret(),
      STATUS_ADMIN_PASSWORD: bindings.secret(),
      STATUS_ADMIN_SESSION_SECRET: bindings.secret(),
      ALLOWED_SNAPSHOT_ORIGINS: bindings.text(process.env.ALLOWED_SNAPSHOT_ORIGINS ?? "https://trainlcd.app"),
      STATUS_RECENT_INCIDENTS_LIMIT: bindings.text(process.env.STATUS_RECENT_INCIDENTS_LIMIT ?? "20"),
    },
  },
}));
