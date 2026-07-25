# Outreach IQ

Production-oriented AI sales outreach platform built from
`documentation-for-outreach-iq.pdf`.

Phase 1 provides the monorepo, frontend and API runtimes, shared package
boundaries, pgvector-ready local infrastructure, strict quality tooling, and
CI. Product features are intentionally deferred to their documented
implementation phases.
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
npm run dev
```

The web app runs at `http://localhost:3000`; the API runs at
`http://localhost:4000`.

## Commands

| Command                    | Purpose                                     |
| -------------------------- | ------------------------------------------- |
| `npm run audit:production` | Fail on high-severity production advisories |
| `npm run dev`              | Run web and API development servers         |
| `npm run build`            | Build all deployable applications           |
| `npm run test`             | Run unit and integration tests              |
| `npm run typecheck`        | Run strict TypeScript checks                |
| `npm run lint`             | Run the repository lint rules               |
| `npm run format:check`     | Verify formatting                           |
| `npm run check`            | Run the complete local/CI quality gate      |
| `npm run infra:up`         | Start PostgreSQL and Redis                  |
| `npm run infra:down`       | Stop local infrastructure                   |

## Environment variables

| Variable                   | Required       | Purpose                                |
| -------------------------- | -------------- | -------------------------------------- |
| `NODE_ENV`                 | Yes            | `development`, `test`, or `production` |
| `API_HOST`                 | Yes            | API bind address                       |
| `API_PORT`                 | Yes            | API listening port                     |
| `LOG_LEVEL`                | Yes            | Pino log level                         |
| `CORS_ORIGINS`             | Yes            | Comma-separated allowed web origins    |
| `NEXT_PUBLIC_API_BASE_URL` | Yes            | Browser-visible API base URL           |
| `POSTGRES_USER`            | Local infra    | Local PostgreSQL user                  |
| `POSTGRES_IMAGE`           | Local infra    | Pinned PostgreSQL and pgvector image   |
| `POSTGRES_PASSWORD`        | Local infra    | Local PostgreSQL password              |
| `POSTGRES_DB`              | Local infra    | Local PostgreSQL database              |
| `POSTGRES_PORT`            | Local infra    | Local PostgreSQL host port             |
| `DATABASE_URL`             | Database phase | Prisma connection string               |
| `REDIS_PORT`               | Local infra    | Local Redis host port                  |
| `REDIS_URL`                | Queue phase    | Redis connection string                |

Use `.env.example` as the canonical development template. Never commit `.env`.

## Foundation API

All API responses use the documented response envelope.

| Method | Endpoint         | Description                |
| ------ | ---------------- | -------------------------- |
| `GET`  | `/api/v1/health` | Process health and version |
| `GET`  | `/api/v1/ready`  | Readiness for traffic      |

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
- [Technical specification](documentation-for-outreach-iq.pdf)

## Phase status

- [x] Phase 1: Project foundation
- [ ] Phase 2: Folder/domain structure expansion
- [ ] Phase 3: Database
- [ ] Phase 4: Authentication
- [ ] Remaining product modules
