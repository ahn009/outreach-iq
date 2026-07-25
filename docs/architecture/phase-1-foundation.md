# Phase 1: Project Foundation

## Scope

Phase 1 establishes the development and runtime boundaries required by the
technical specification. It intentionally excludes database modeling,
authentication, organizations, campaigns, queue processors, and AI features.

## Architecture

The repository is an npm-workspaces monorepo:

```text
apps/
  api/                 Standalone Express REST API
  web/                 Next.js App Router application
packages/
  config/              Runtime-neutral environment parsing
  shared-types/        Cross-boundary TypeScript contracts
infra/
  docker/              Local pgvector/PostgreSQL and Redis services
storage/               Git-ignored local development storage
```

The application uses a modular monolith for V1. Domain modules will remain
isolated behind controllers, services, and repositories. BullMQ jobs will
connect modules asynchronously without requiring each module to become an
independently deployed service.

## Architectural decisions

### Standalone Express API

The direct project requirements ask for Express or Next.js API routes, while
the PDF recommends Fastify. Express is selected because a standalone,
stateless API:

- scales independently from the Next.js frontend;
- shares runtime conventions with future BullMQ workers;
- keeps the documented `/api/v1` contract out of the presentation layer;
- leaves a clean migration path to separate services if scale requires it.

### npm workspaces and Turborepo

npm is part of the supported Node.js toolchain and is available without an
additional global install. Turborepo provides dependency-aware task execution
and caching without influencing application architecture.

### Next.js version

The PDF names Next.js 15. During foundation verification, the latest release in
that major resolved to production dependencies with active high-severity
PostCSS and Sharp advisories. The web application therefore uses the current
stable Next.js 16 release with React 19. This is a security maintenance
improvement; it does not change the specified App Router architecture. npm
overrides pin Next.js's bundled PostCSS and Sharp dependencies to their patched
releases until Next.js updates those transitive pins.

### Configuration validation

Configuration originates from environment variables. Zod validates variables
at process startup so invalid deployments fail fast. Secrets are never
committed.

### Observability baseline

The API emits structured logs with Pino, propagates or creates request IDs, and
redacts common secret-bearing fields. Future modules inherit this baseline.

## Deferred decisions

- Prisma schema and the `vector` extension migration were implemented in
  Phase 3. Row-level security activation moves to the authentication and
  tenant-context phase so policies can use a trustworthy request identity.
- Better Auth session and RBAC model: Phase 4.
- BullMQ connections and six workload queues: campaign/processing phases.
- Specialized AI agents and the OpenAI provider abstraction: AI pipeline
  phase.
- Production Terraform and deployment manifests: deployment phase.

The accepted boundaries for these deferred capabilities are defined in
[Phase 2 readiness decisions](phase-2-readiness.md).
