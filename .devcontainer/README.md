# TrainLCD development container

Open the repository in the Dev Container using VS Code. The Node.js 24 container runs `npm ci`, applies the local D1 schema and loads sample services and incidents. Run `npm run dev` to start the status Worker on port 3000 and Astro on port 4321.

Local D1 and KV state is kept under `apps/status/.cloudflare/state`. Put development secrets in `apps/status/.dev.vars`. See the [status app guide](../apps/status/README.md) for data migration, tests and deployment.
