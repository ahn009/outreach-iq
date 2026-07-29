# Outreach IQ

Production-oriented AI sales outreach platform built from
`documentation-for-outreach-iq.pdf`.

The implemented foundation provides the monorepo, frontend and API runtimes,
shared package boundaries, PostgreSQL 16 persistence, pgvector, strict quality
tooling, CI, Better Auth credentials, database sessions, RBAC,
organization/workspace tenant context, and the tenant-safe lead management and
import foundation. Phase 6 adds an HTTP-first public research pipeline with
immutable snapshots, source attribution, evidence confidence, robots
enforcement, and an isolated Playwright fallback.
The web runtime uses the current stable Next.js 16 because the PDF's Next.js 15
line currently resolves to dependencies with high-severity security advisories.

## Requirements

- Node.js 22-24
- npm 10+
- Docker with Docker Compose

## Getting started

```bash
cp .env.example .env
npm install
npm run infra:up
npm run db:migrate:dev
npm run dev
```

The web app runs at `http://localhost:3000`; the API runs at
`http://localhost:4000`. Create and migrate the database referenced by
`TEST_DATABASE_URL` before running database integration tests. See the
[database guide](docs/database/README.md#local-workflow).

## Commands

| Command                     | Purpose                                            |
| --------------------------- | -------------------------------------------------- |
| `npm run audit:production`  | Fail on high-severity production advisories        |
| `npm run dev`               | Run web and API development servers                |
| `npm run build`             | Build all deployable applications                  |
| `npm run test`              | Run unit tests with coverage                       |
| `npm run test:integration`  | Run PostgreSQL integration tests with coverage     |
| `npm run typecheck`         | Run strict TypeScript checks                       |
| `npm run lint`              | Run the repository lint rules                      |
| `npm run format:check`      | Verify formatting                                  |
| `npm run check`             | Run the database-independent local/CI quality gate |
| `npm run db:generate`       | Generate the typed Prisma client                   |
| `npm run db:migrate:dev`    | Create/apply a migration during development        |
| `npm run db:migrate:deploy` | Apply committed migrations in CI or production     |
| `npm run db:migrate:status` | Report migration state                             |
| `npm run db:seed`           | Run the optional idempotent development seed       |
| `npm run db:studio`         | Open Prisma Studio                                 |
| `npm run db:validate`       | Validate Prisma configuration and schema           |
| `npm run infra:up`          | Start PostgreSQL and Redis                         |
| `npm run infra:down`        | Stop local infrastructure                          |

## Environment variables

| Variable                      | Required    | Purpose                                          |
| ----------------------------- | ----------- | ------------------------------------------------ |
| `NODE_ENV`                    | Yes         | `development`, `test`, or `production`           |
| `API_HOST`                    | Yes         | API bind address                                 |
| `API_PORT`                    | Yes         | API listening port                               |
| `TRUST_PROXY_HOPS`            | No          | Number of trusted reverse-proxy hops             |
| `LOG_LEVEL`                   | Yes         | Pino log level                                   |
| `CORS_ORIGINS`                | Yes         | Comma-separated allowed web origins              |
| `NEXT_PUBLIC_API_BASE_URL`    | Yes         | Browser-visible API base URL                     |
| `BETTER_AUTH_SECRET`          | Production  | Authentication signing secret, at least 32 chars |
| `BETTER_AUTH_URL`             | Yes         | Canonical API origin                             |
| `AUTH_WEB_URL`                | Yes         | Canonical web origin for authentication links    |
| `AUTH_SESSION_*`              | No          | Session lifetime and rolling-renewal settings    |
| `AUTH_RATE_LIMIT_*`           | No          | Authentication attempt window and limit          |
| `ARGON2_*`                    | No          | Argon2id cost parameters                         |
| `AUTH_NOTIFICATION_*`         | Dev         | Development verification/reset artifact storage  |
| `LEAD_IMPORT_MAX_FILE_BYTES`  | No          | Maximum CSV/XLSX multipart file size             |
| `GOOGLE_SHEETS_ACCESS_TOKEN`  | Dev         | Optional read-only development access token      |
| `RESEARCH_HTTP_TIMEOUT_MS`    | No          | Per-request HTTP research timeout                |
| `RESEARCH_BROWSER_TIMEOUT_MS` | No          | Optional browser fallback navigation timeout     |
| `RESEARCH_MAX_REDIRECTS`      | No          | Maximum manually validated redirects             |
| `RESEARCH_MAX_RESPONSE_BYTES` | No          | Maximum decompressed research response bytes     |
| `RESEARCH_RATE_LIMIT_*`       | No          | Per-user research job request window and limit   |
| `RESEARCH_STORAGE_DIRECTORY`  | Runtime     | Private root for gzip snapshot blobs             |
| `RESEARCH_USER_AGENT`         | Yes         | Declared crawler user agent for HTTP and robots  |
| `PLAYWRIGHT_EXECUTABLE_PATH`  | No          | Enables browser fallback when configured         |
| `POSTGRES_USER`               | Local infra | Local PostgreSQL user                            |
| `POSTGRES_IMAGE`              | Local infra | Pinned PostgreSQL and pgvector image             |
| `POSTGRES_PASSWORD`           | Local infra | Local PostgreSQL password                        |
| `POSTGRES_DB`                 | Local infra | Local PostgreSQL database                        |
| `POSTGRES_PORT`               | Local infra | Local PostgreSQL host port                       |
| `DATABASE_URL`                | Runtime     | Pooled PostgreSQL application connection string  |
| `DATABASE_DIRECT_URL`         | Migration   | Direct PostgreSQL migration connection string    |
| `DATABASE_POOL_MAX`           | No          | Maximum connections per application process      |
| `DATABASE_CONNECT_TIMEOUT_MS` | No          | New database connection timeout                  |
| `DATABASE_IDLE_TIMEOUT_MS`    | No          | Idle pooled connection timeout                   |
| `TEST_DATABASE_URL`           | Tests       | Dedicated disposable integration-test database   |
| `SEED_*` variables            | Seed        | Optional development tenant bootstrap            |
| `REDIS_PORT`                  | Local infra | Local Redis host port                            |
| `REDIS_URL`                   | Queue phase | Redis connection string                          |

Use `.env.example` as the canonical development template. Never commit `.env`.

## API

All API responses use the documented response envelope.

| Method | Endpoint         | Description                |
| ------ | ---------------- | -------------------------- |
| `GET`  | `/api/v1/health` | Process health and version |
| `GET`  | `/api/v1/ready`  | Readiness for traffic      |

Authentication endpoints are mounted below `/api/v1/auth`: `register`,
`login`, `verify-email`, `forgot-password`, `reset-password`, `logout`,
`logout-all`, `change-password`, `me`, `session`, and `profile`. See the
[authentication guide](docs/authentication/README.md#api) for methods and
contracts.

Lead management endpoints for companies, contacts, tags, lists, notes, custom
fields, mappings, and imports are mounted directly below `/api/v1`. See the
[lead management guide](docs/leads/README.md#api).

Research jobs, profiles, snapshots, sources, and evidence are mounted under
`/api/v1/research`. See the [research infrastructure guide](docs/research/README.md).

Unknown routes return:

```json
{
  "error": {
    "code": "ROUTE_NOT_FOUND",
    "message": "Route GET /api/v1/unknown was not found."
  }
}
```

## Documentation

- [Architecture index](docs/architecture/README.md)
- [Phase 1 architecture](docs/architecture/phase-1-foundation.md)
- [Phase 2 readiness decisions](docs/architecture/phase-2-readiness.md)
- [Phase 3 database foundation](docs/database/README.md)
- [Phase 4 authentication and tenancy](docs/authentication/README.md)
- [Phase 5 lead management and imports](docs/leads/README.md)
- [Phase 6 research infrastructure](docs/research/README.md)
- [Technical specification](documentation-for-outreach-iq.pdf)

## Phase status

- [x] Phase 1: Project foundation
- [ ] Phase 2: Folder/domain structure expansion
- [x] Phase 3: Database foundation
- [x] Phase 4: Authentication
- [x] Phase 5: Lead management foundation
- [x] Phase 6: Research infrastructure
- [ ] Remaining product modules
