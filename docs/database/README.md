# Database Foundation

- Status: Implemented
- Phase: 3
- Database: PostgreSQL 16 with pgvector 0.8.2
- ORM: Prisma 7.8

## Scope

This phase establishes the platform's shared persistence layer. It contains
only identity-adjacent records, tenant boundaries, authorization primitives,
sessions, settings, and audit history. Campaign, contact, research, AI,
embedding, queue, and email records remain deferred to their owning phases.

PostgreSQL is the system of record. The database package owns Prisma and
exports domain schemas, repository interfaces, repository implementations, and
a unit of work. Application and presentation modules must consume repository
interfaces; they must not import Prisma directly.

## Entity relationship overview

```text
User 1 ── * Membership * ── 1 Organization 1 ── * Workspace
                    │                    │             │
                    └── Role (by organization + key)  ├── Setting
                                         │             └── AuditLog
User 1 ── * Session ── active Organization/Workspace
User 1 ── * AuditLog (optional actor)
Organization 1 ── * Setting (organization or workspace scope)
```

### Ownership boundaries

- An `Organization` is the tenant, account, membership, and future billing
  boundary.
- A `Workspace` is an operational partition within one organization.
- V1 membership is organization-scoped. Organization members inherit access
  to its workspaces; a second workspace-membership model is intentionally not
  introduced without a product requirement.
- A `Role` belongs to one organization. The composite membership foreign key
  `(organization_id, role_key)` prevents assigning a role from another tenant.
- Composite workspace foreign keys prevent sessions, settings, and audit logs
  from linking an organization to another organization's workspace.

### Foundation entities

| Entity       | Responsibility                                                           |
| ------------ | ------------------------------------------------------------------------ |
| User         | Platform identity profile                                                |
| Organization | Tenant and future billing boundary                                       |
| Workspace    | Operational scope under an organization                                  |
| Role         | Organization-owned permission set                                        |
| Membership   | One user's role and status in one organization                           |
| Session      | Better Auth-compatible session core plus active tenant/workspace context |
| Account      | Better Auth credential and future OAuth provider identity                |
| Verification | One-time email verification and password reset records                   |
| AuditLog     | Append-oriented security and activity history                            |
| Setting      | Typed-at-the-boundary JSON value at organization or workspace scope      |

## Schema conventions

- Physical table and column names use `snake_case`; Prisma and TypeScript
  properties use `camelCase`.
- Tables are plural. Primary keys and foreign keys use native PostgreSQL UUID.
- Timestamps are `TIMESTAMPTZ(6)` and are stored in UTC.
- Mutable entities have `created_at`, `updated_at`, `version`, and, where
  historical recovery is valuable, `deleted_at`.
- PostgreSQL triggers maintain `updated_at` even for writes outside Prisma.
- Stable machine keys use lowercase dot/colon/dash-safe syntax. Slugs use
  lowercase kebab case.
- Metadata columns must contain JSON objects. Setting values may contain any
  valid JSON value.
- Database enums use lowercase values so persisted values are stable across
  TypeScript naming changes.

The committed migration also enforces normalized email addresses, positive
versions, slug/key formats, tenant-safe compound references, and active
workspace/session consistency. Zod schemas enforce the same input and output
contracts before and after repository calls.

## Deletion and update strategy

`User`, `Organization`, `Workspace`, `Role`, `Membership`, and `Setting` use
soft deletion. Repository reads exclude deleted rows and versioned writes use
`WHERE id = ? AND version = ?` before incrementing the version. A zero-row
write raises `OptimisticConcurrencyError`, preventing silent lost updates.

Email addresses, organization slugs, workspace slugs, role keys, and
organization membership identities remain reserved after soft deletion. This
preserves stable identity and prevents a new record from accidentally
inheriting historical references. A future explicit restoration or
anonymization use case may change that policy through a new migration.

Better Auth sessions use hard deletion for revocation. Expired sessions may be
hard-deleted by retention maintenance. Audit logs preserve the security event
history and expose only append/list operations through their repository.

Hard-delete foreign-key behavior is deliberate:

- owned operational rows generally cascade with their parent;
- audit history restricts organization/workspace hard deletion;
- a deleted audit actor becomes `NULL` so the event survives;
- membership role deletion is restricted;
- deleted active session context becomes `NULL`.

Normal application flows use soft deletion, so hard cascades are reserved for
controlled retention, tests, and administrative erasure workflows.

## Indexing strategy

Indexes follow demonstrated foundation access paths:

- globally unique normalized user email and session token;
- unique organization slug;
- workspace slug, role key, and membership uniqueness within an organization;
- tenant plus soft-delete/status indexes for active list queries;
- session user/expiry and cleanup indexes;
- descending audit indexes for organization, workspace, and actor timelines;
- security-audit action and descending timestamp;
- audit entity and correlation lookup indexes;
- setting scope indexes.

PostgreSQL partial unique indexes enforce one active default workspace per
organization and one active setting key per organization or workspace scope.
These constraints live in SQL because they cannot be expressed completely in
the Prisma schema.

Phase 3 created no speculative vector, full-text, or high-cardinality indexes.
Phase 5 later added query-backed lead-directory full-text/trigram indexes; see
the [lead indexing strategy](../leads/README.md#search-and-indexes).

## pgvector

The first migration runs:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

The extension is never installed by a container initialization script. This
keeps development, CI, staging, and production schema evolution identical.
No vector columns or embedding tables exist in Phase 3. Their model,
dimensions, distance operator, and indexing strategy remain deferred until the
RAG contract is selected.

The database role used for the first production deployment must be allowed to
create the `vector` extension, or a database administrator must make that
extension available before `prisma migrate deploy`.

## Prisma client lifecycle

`@outreach-iq/database` creates Prisma with the PostgreSQL driver adapter and a
bounded connection pool. Non-production runtimes cache one client on
`globalThis` to survive development hot reloads. Production composition roots
own one client, connect before accepting traffic, and disconnect on graceful
shutdown.

Repository factories accept Prisma's transaction-client contract. This keeps
repositories independently constructible and lets the same implementation run
inside or outside a transaction.

## Repository and transaction pattern

Business logic depends on contracts such as `UserRepository` and
`OrganizationRepository`. Only the database package's infrastructure folder
may translate those calls to Prisma. Repositories:

- parse command input with Zod;
- enforce active-record behavior;
- map persistence values back through domain schemas;
- surface concurrency and missing-record errors;
- avoid leaking generated Prisma models into application services.

Foundation use cases execute through `PrismaUnitOfWork`; Phase 5 lead use cases
use the parallel `PrismaLeadUnitOfWork`. Both expose transaction-bound
repositories:

```ts
await unitOfWork.execute(async (repositories) => {
  const organization = await repositories.organizations.create(input);
  await repositories.auditLogs.append({
    action: "organization.created",
    entityId: organization.id,
    entityType: "organization",
    organizationId: organization.id,
  });
});
```

The callback receives transaction-bound repositories rather than a raw Prisma
client. The transaction commits only when the callback resolves and rolls back
all writes when it throws. Isolation level and timeout may be selected for use
cases that need stronger guarantees; PostgreSQL's default is used otherwise.
External API calls and future queue publication must not occur inside a
database transaction. Reliable queue handoff will use a transactional outbox
in the phase that introduces BullMQ.

## Migration strategy

Migration SQL is immutable after it has reached a shared environment.

### Development

1. Edit `prisma/schema.prisma`.
2. Run `npm run db:migrate:dev -- --name descriptive_change`.
3. Review the generated SQL. Add PostgreSQL-only constraints or indexes to that
   new migration before applying it elsewhere.
4. Run `npm run db:generate`.
5. Run unit and database integration tests.
6. Commit the schema, migration, generated-client source exclusion, and tests
   together.

Use a new migration to fix a committed migration. Never edit migration history
already deployed outside a disposable local environment.

### Production

1. Back up and test restore procedures for the target environment.
2. Run `npm ci` during the build to generate the client.
3. Run `npm run db:migrate:deploy` once as a release job.
4. Run `npm run db:migrate:status` and the deployment health checks.
5. Start application replicas only after the migration job succeeds.

`prisma migrate dev`, `prisma db push`, and automatic schema mutation at
application startup are prohibited in production. Destructive or
long-running changes must use an expand/migrate/contract sequence in later
phases.

## Seed strategy

`npm run db:seed` is a no-op unless `SEED_USER_EMAIL` is configured. When all
seed variables are present, the seed runs transactionally and idempotently. It
creates:

- one development user without credentials;
- one organization;
- owner, admin, manager, and member system roles;
- one default workspace;
- an owner membership.

The seed is development bootstrap data, not production provisioning and not an
authentication implementation.

## Environment variables

| Variable                      | Required | Description                                              |
| ----------------------------- | -------- | -------------------------------------------------------- |
| `DATABASE_URL`                | Runtime  | PostgreSQL URL used by the Prisma driver connection pool |
| `DATABASE_DIRECT_URL`         | Migrate  | Direct PostgreSQL URL used by Prisma CLI migrations      |
| `DATABASE_POOL_MAX`           | No       | Maximum connections per process; default `10`, max `100` |
| `DATABASE_CONNECT_TIMEOUT_MS` | No       | New-connection timeout; default `5000`                   |
| `DATABASE_IDLE_TIMEOUT_MS`    | No       | Idle pooled-connection timeout; default `10000`          |
| `TEST_DATABASE_URL`           | Tests    | Dedicated, disposable migrated integration-test database |
| `SEED_USER_EMAIL`             | Seed     | Enables the optional development seed                    |
| `SEED_USER_NAME`              | Seed     | Seed user's display name                                 |
| `SEED_ORGANIZATION_NAME`      | Seed     | Seed organization name                                   |
| `SEED_ORGANIZATION_SLUG`      | Seed     | Seed organization slug                                   |
| `SEED_WORKSPACE_NAME`         | Seed     | Seed default workspace name                              |
| `SEED_WORKSPACE_SLUG`         | Seed     | Seed default workspace slug                              |

For managed poolers, use a pooled runtime URL for `DATABASE_URL` and a direct
database URL for `DATABASE_DIRECT_URL`. Never point `TEST_DATABASE_URL` at a
development, staging, or production database because integration tests delete
foundation rows between cases.

## Local workflow

```bash
cp .env.example .env
npm install
npm run infra:up
npm run db:migrate:dev
npm run db:seed
npm run test
npm run test:integration
```

The test database in `TEST_DATABASE_URL` must exist and must receive migrations
before integration tests:

```bash
createdb outreach_iq_test
DATABASE_URL="$TEST_DATABASE_URL" \
DATABASE_DIRECT_URL="$TEST_DATABASE_URL" \
npm run db:migrate:deploy
```

Use database-specific credentials appropriate to the local environment. The
Compose service provides PostgreSQL and pgvector, but it intentionally does not
create the second test database.

## Row-level security

Phase 4 added transaction-local organization/workspace settings and stable SQL
helper functions. `PrismaUnitOfWork.executeInTenant` applies them on the same
transaction used by repository callbacks. Policies remain disabled until
separate migration and restricted runtime roles are deployed. See the
[authentication RLS activation plan](../authentication/README.md#rls-preparation-and-activation).

## Future expansion

- Phase 4 added Better Auth account, verification, authentication-rate-limit,
  and tenant-session requirements through its own migration.
- Organization services will enforce tenant authorization and role lifecycle
  rules above these repositories.
- Phase 5 added company, contact, taxonomy, custom-field, note, mapping,
  duplicate-rule, and import records through an independent migration.
- Phase 6 added immutable research snapshots, facts, evidence, and provenance.
- Phases 7 and 8 added AI execution telemetry, immutable prompt versions,
  model routes, and append-only intelligence artifacts with normalized evidence
  and dependency lineage.
- Phase 10 added encrypted sender identities, compliance profiles,
  suppressions, immutable delivery messages/events/attempts, a transactional
  outbox, webhook inbox, and single-use OAuth state. Composite foreign keys,
  transition validation, and append-only triggers preserve tenant ownership
  and history. See the
  [outbound delivery guide](../outbound-delivery/README.md).
- Campaign, analytics, and reply-intelligence tables will live in their owning
  modules and arrive through later migrations.
- Embedding tables will use pgvector while preserving the source-to-fact-to-
  claim evidence chain documented in the Phase 2 readiness decisions.
- If modules are later extracted into services, repository contracts and
  module public APIs remain the boundary; shared tables are not accessed
  directly across services.

## Manual verification

1. Start PostgreSQL with `npm run infra:up`.
2. Apply migrations to an empty database with
   `npm run db:migrate:deploy`.
3. Run `npm run db:migrate:status`; it should report the schema up to date.
4. Run `SELECT extversion FROM pg_extension WHERE extname = 'vector';`; it
   should return `0.8.2` with the pinned local image.
5. Run `npm run db:seed` without seed values; it should safely skip.
6. Configure all seed values and run the command twice; record counts should
   not change on the second run.
7. Run `npm run test` and then `npm run test:integration` with a dedicated test
   database.
8. Confirm a stale versioned soft-delete/update raises an optimistic
   concurrency error and that the record is hidden from repository reads.
