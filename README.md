# TrainLCD Website Monorepo

![Billboard](.github/images/billboard.png)

[![Node.js 24](https://img.shields.io/badge/node-24-3c873a.svg)](https://nodejs.org/) [![npm v10](https://img.shields.io/badge/npm-10.x-CB3837.svg)](https://www.npmjs.com/) [![Turbo](https://img.shields.io/badge/Turbo-Repo-4B32C3.svg)](https://turbo.build/repo)

This repository hosts the official TrainLCD landing page, feedback form, and system status page in a single monorepo. The LP is built with Astro, while the real-time status dashboard runs on Next.js 16 and React 19.

## Table of Contents

1. [Project Overview](#project-overview)
2. [Key Features](#key-features)
3. [Repository Structure](#repository-structure)
4. [Tech Stack](#tech-stack)
5. [Getting Started](#getting-started)
6. [Environment Variables](#environment-variables)
7. [Available Scripts](#available-scripts)
8. [Development Workflow](#development-workflow)
9. [Architecture Notes](#architecture-notes)
10. [Database & Seeding](#database--seeding)
11. [Contributing](#contributing)
12. [License](#license)

## Project Overview

- **`apps/lp` (Landing Page)**: Astro + Preact site optimized for static delivery. Used for the public product introduction and announcements.
- **`apps/status` (Status Page)**: Next.js App Router app. Cloudflare D1 stores services and incident history. Workers KV serves snapshots to polling clients.
- **[`apps/questionnaire`](apps/questionnaire/README.md) (Feedback Form)**: Cloudflare Worker serving feedback.trainlcd.app and forwarding submissions to the TrainLCD API.
- **Shared Tooling**: Turbo Repo orchestrates tasks, and shared ESLint/TypeScript settings live under `packages/`.

## Key Features

- 🚆 **Real-time monitoring**: `apps/status` automatically refreshes by polling the snapshot API every 30 seconds.
- 🌏 **Localization**: `detectLocale()` inspects `Accept-Language` headers and switches between Japanese and English (`apps/status/app/server/lib/locale.ts`).
- 🧠 **Static + dynamic hybrid**: The LP ships as static assets, while the status app serves fresh data via SSR.
- 🧰 **Centralized lint/TS config**: `packages/eslint-config` and `packages/typescript-config` keep code quality consistent.
- 🧪 **Vitest coverage**: Snapshot and event APIs include dedicated unit/integration tests inside `__tests__` folders.

## Repository Structure

```plaintext
Website/
├── apps/
│   ├── lp/                # Astro landing page
│   ├── questionnaire/     # Feedback form Worker and static assets
│   └── status/            # Status Worker and D1 migrations
├── packages/
│   ├── eslint-config/     # Shared ESLint rules
│   └── typescript-config/ # Shared TS config
├── prisma/                # Legacy PostgreSQL schema
├── .github/workflows/     # CI (code-quality, etc.)
├── turbo.json             # Turbo pipeline definition
└── README.md
```

## Tech Stack

| Layer | Tools |
| --- | --- |
| Monorepo management | Turbo Repo, npm Workspaces |
| Landing page | Astro 7, Preact 10, Sharp |
| Status app | Next.js 16 (App Router), React 19, Tailwind CSS |
| Data | Cloudflare D1 and Workers KV |
| Real-time | Snapshot API and client polling |
| Testing & linting | Vitest 4, ESLint 9 |

## Getting Started

```bash
npm ci                          # Install all workspace dependencies
npm run db:migrate              # Initialize local D1
npm run db:seed                 # Load local sample services and incidents
npm run lint                    # Run ESLint across the repo via Turbo
cd apps/status && npm run test  # Execute status app tests (Vitest)
```

Use Node.js 24.22 or later in the 24.x series and npm 10+ in local environments. `npm run dev` launches the dev servers defined in `turbo.json`, so multiple apps can run in parallel.

## Environment Variables

| Name | Purpose | Example |
| --- | --- | --- |
| `STATUS_D1_DATABASE_ID` | Optional override for the configured D1 binding at build time | UUID of the migrated database |
| `DATABASE_URL` | Source for the one-time PostgreSQL import | Read-only PostgreSQL URL |
| `STATUS_UPDATE_API_KEY` | API credential for status mutations | Worker secret |
| `STATUS_ADMIN_PASSWORD`, `STATUS_ADMIN_SESSION_SECRET` | Admin login and session signing | Worker secrets |
| `PUBLIC_STATUS_API_URL` | Optional LP snapshot URL at build time | `https://status.trainlcd.app/api/status/snapshot` |

Local Worker secrets belong in `apps/status/.dev.vars`. See the [cutover guide](apps/status/README.md) for production configuration.

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start all app dev servers through Turbo |
| `npm run build` | Build every app/package in the workspace |
| `npm run lint` | Run ESLint with `--max-warnings=0` |
| `npm run db:seed` | Load sample data into local D1 |
| `apps/lp: npm run dev` | Launch the Astro server (default port 4321) |
| `apps/status: npm run dev` | Launch the status Worker on port 3000 |
| `npm test -w trainlcd-questionnaire` | Run the feedback form and Worker tests |
| `apps/status: npm run test` | Run Vitest suites for APIs and server logic |

## Development Workflow

1. Run `npm install`, `npm run lint`, and `cd apps/status && npm run test` to ensure a clean baseline.
2. Implement changes and add/extend tests under `__tests__` (e.g., `apps/status/app/server/lib/__tests__`).
3. Before opening a PR, run `npm run lint`, `cd apps/status && npm run test`, and `npm run build`.
4. Confirm the checklist: zero lint errors, all tests green, new functionality covered by tests.

## Architecture Notes

- **Hosting**. The [landing page](apps/lp/README.md) uses Workers Static Assets. The [status app](apps/status/README.md) uses vinext on Workers.
- **Status updates**. Admin and API writes commit to D1. The public dashboard polls snapshots in Workers KV. A cache miss or an archived incident is served from D1.
- **i18n**. See [locale detection and bilingual status data](apps/status/I18N_IMPLEMENTATION.md).

## Database & Seeding

Run `npm run db:migrate` and `npm run db:seed` to initialize local D1. Production history comes from the [verified PostgreSQL import](apps/status/README.md).

## Contributing

- Discuss ideas via Issues/Discussions before large changes.
- Create feature branches such as `feature/<description>`.
- Ensure lint/tests/build all succeed before opening a PR.
- Include a summary, screenshots (if applicable), and test results in the PR description.

Refer to `AGENTS.md` and the implementation memos for deeper contributor guidelines.

## License

Distributed under the MIT License. See `LICENSE` for details.
