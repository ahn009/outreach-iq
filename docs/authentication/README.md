# Identity, Authentication, and Tenant Context

- Status: Implemented
- Phase: 4
- Authentication engine: Better Auth 1.6.25
- Credential hashing: Argon2id

## Scope and boundaries

The authentication module owns credentials, verification and reset tokens,
database sessions, identity profile updates, security audit events, tenant
resolution, and reusable permission policies. It does not own campaigns,
contacts, research, AI, queues, email delivery, or any product business logic.

The application remains a modular monolith. Controllers depend on an
`AuthenticationService`; the service depends on repository and gateway
contracts; Better Auth and Prisma adapters stay in infrastructure files. Future
modules consume the request context and permission middleware rather than
querying identity tables themselves.

Two schema corrections were required while integrating Better Auth:

1. A security event can occur before an organization is known, so
   `AuditLog.organizationId` is nullable. A database constraint still requires
   an organization whenever a workspace is present.
2. Better Auth revokes database sessions by deleting them. The earlier custom
   `revokedAt` representation was removed so there is one authoritative
   revocation model. Audit logs preserve the security history.

## Authentication flow

### Registration and verification

1. `POST /auth/register` validates and normalizes input.
2. Better Auth creates the user and Argon2id credential account with automatic
   sign-in disabled.
3. The application provisions the organization, default workspace, four system
   roles, owner membership, and registration audit event in one transaction.
4. If tenant provisioning fails, the newly created credential identity is
   removed as a compensating action; its signed verification token can no
   longer resolve a user.
5. A verification notification is produced. Development writes a mode-`0600`
   JSON artifact under `AUTH_NOTIFICATION_DIRECTORY`; production must replace
   this port and cannot use file delivery.
6. `POST /auth/verify-email` consumes the one-time Better Auth token. Login is
   rejected until verification succeeds.

Existing-email registration receives the same
`verification_required` response shape and does not provision a second tenant.

### Login and tenant resolution

1. `POST /auth/login` validates the credential through Better Auth.
2. Better Auth creates a PostgreSQL-backed session. A database hook resolves
   the user's earliest active membership and default workspace and stores those
   identifiers on the session.
3. The application reloads the session and tenant aggregate through
   repositories.
4. The controller forwards Better Auth's `Set-Cookie` headers and returns the
   user, session metadata, organization, workspace, membership, role, and
   permission list.

Failed credential responses are deliberately generic and email addresses are
represented in global audit metadata only by a SHA-256 fingerprint.

## Session lifecycle

- Sessions are random, opaque, PostgreSQL-backed Better Auth sessions.
- The browser receives only the signed cookie; API envelopes never return the
  raw session token.
- `AUTH_SESSION_EXPIRES_IN_SECONDS` controls absolute lifetime.
- `AUTH_SESSION_UPDATE_AGE_SECONDS` controls rolling database-session renewal.
- `rememberMe: false` creates a browser-session cookie while the server-side
  session still has an enforced expiry.
- Cookie caching is disabled so database revocation is immediately visible.
- Logout deletes the current session. Logout-all deletes every session for the
  user. Password reset revokes all sessions.
- Concurrent sessions are supported and independently validated.
- Expired sessions fail authentication and may be removed by retention
  maintenance.

Better Auth does not need a separate refresh-token table for this stateful
model. Rolling session renewal is the refresh mechanism.

## Cookie and CSRF strategy

The session cookie is `HttpOnly`, `SameSite=Lax`, and scoped to `/`. Production
adds `Secure`. Cross-domain cookies are not enabled. CORS allows credentials
only for configured `CORS_ORIGINS`.

All state-changing authentication routes run trusted-request validation:

- an `Origin` header must match a configured web origin when present;
- `Sec-Fetch-Site: cross-site` is rejected when `Origin` is absent;
- Better Auth also receives the trusted-origin configuration.

This defends cookie-authenticated writes without introducing a second
JavaScript-readable CSRF token. If a future deployment requires
`SameSite=None` or cross-subdomain cookies, add an explicit synchronizer token
before changing the cookie policy.

## Authorization model

Permissions, not role-name conditionals, are the authorization primitive.
`requirePermission(permission)` checks the resolved active role.

| Role    | Intended capability                                                       |
| ------- | ------------------------------------------------------------------------- |
| Owner   | All foundation permissions, including ownership transfer                  |
| Admin   | Organization administration without ownership transfer                    |
| Manager | Workspace operations, member visibility, and workspace-setting management |
| Member  | Read access to the organization, workspace, members, and settings         |

The canonical permission registry and system-role templates live in
`@outreach-iq/database`. Seeds and runtime provisioning consume the same
templates, preventing permission drift. New product modules must add explicit
permission values and policy tests; they must not hardcode role names.

## Request and tenant context

Every protected request resolves:

- request ID and correlation ID;
- authenticated user and server-side session;
- active organization and workspace;
- active membership and role;
- role permission list.

The context is attached once to `request.authentication`. A missing, suspended,
soft-deleted, or cross-tenant relationship rejects the request before
controller logic. Future services receive this context from their controller
or middleware boundary and must not repeat authentication queries.

## API

All routes are mounted below `/api/v1/auth` and use the standard `{ "data": … }`
or `{ "error": … }` envelope.

| Method  | Route              | Authentication | Result                                       |
| ------- | ------------------ | -------------- | -------------------------------------------- |
| `POST`  | `/register`        | Public         | Creates identity and tenant; verification    |
| `POST`  | `/login`           | Public         | Creates session and returns tenant context   |
| `POST`  | `/verify-email`    | Public         | Consumes verification token                  |
| `POST`  | `/forgot-password` | Public         | Always returns a generic accepted response   |
| `POST`  | `/reset-password`  | Public         | Consumes reset token and revokes sessions    |
| `POST`  | `/logout`          | Required       | Revokes the current session                  |
| `POST`  | `/logout-all`      | Required       | Revokes all sessions                         |
| `POST`  | `/change-password` | Required       | Changes credential; optionally revokes peers |
| `GET`   | `/me`              | Required       | Returns complete identity and tenant context |
| `GET`   | `/session`         | Required       | Returns non-secret session metadata          |
| `PATCH` | `/profile`         | Required       | Updates name and/or profile image            |

The Next.js application has a typed, Zod-validating client in
`apps/web/src/lib/authentication-api.ts`. OAuth providers can later be added
behind the gateway without changing these session and context contracts.

## Rate limiting

Credential, verification, and reset endpoints use an atomic PostgreSQL window
counter. Each request consumes a route/client-address bucket and, when an email
is present, a separate route/normalized-email bucket. Only hashed bucket keys
are stored. This works across application replicas without introducing Redis
or BullMQ before their owning phase. Responses expose standard limit,
remaining, and retry headers.

PostgreSQL is appropriate for personal-use V1 volume. Before public SaaS scale,
move only this repository implementation to a dedicated distributed limiter
when measurements show database write pressure.

## Audit logging

The module records registration, login, failed login, logout, password change,
password reset request, password reset completion, email verification, profile
update, and global session revocation. Events include request and correlation
IDs, actor and tenant when known, client address, user agent, outcome, and
non-secret metadata. Passwords, raw session tokens, verification tokens, and
reset tokens are never stored in audit metadata or logs.

## RLS preparation and activation

The Phase 4 migration creates:

- `app_current_organization_id()`;
- `app_current_workspace_id()`.

`PrismaUnitOfWork.executeInTenant` sets both values with transaction-local
`set_config(..., true)`, preventing tenant state from leaking through pooled
connections. Repository callbacks remain transaction-bound and will work when
policies are enabled.

RLS remains disabled until a deployment supplies separate roles:

1. a migration owner that bypasses policies;
2. a restricted runtime role that cannot bypass RLS;
3. a maintenance role with explicitly reviewed access.

Activation must use an expand-and-test migration: add policies in permissive
observation tests, validate every tenant repository through
`executeInTenant`, force RLS for the runtime role, then add policy regression
tests for cross-tenant reads and writes. Global authentication tables and
pre-tenant audit events need deliberate policies rather than a blanket tenant
predicate.

## Security notes

- Argon2id defaults to 64 MiB, three iterations, and one lane; configuration
  enforces minimum memory and iteration costs.
- Passwords are 12-128 characters and are never logged.
- Input is parsed with Zod and validation errors contain paths/messages, not
  submitted values.
- The API derives the client address from the socket or the explicitly
  configured trusted-proxy hop count and overwrites Better Auth's internal
  client-IP header, preventing arbitrary caller spoofing.
- Cookie and authorization failures use generic messages.
- Better Auth's in-process limiter is disabled because server API calls bypass
  it; the PostgreSQL limiter is the authoritative implementation.
- Structured request logging redacts cookies and `Set-Cookie`.

## Environment variables

| Variable                          | Required   | Description                                    |
| --------------------------------- | ---------- | ---------------------------------------------- |
| `BETTER_AUTH_SECRET`              | Production | At least 32 random characters                  |
| `BETTER_AUTH_URL`                 | Yes        | Canonical API origin                           |
| `AUTH_WEB_URL`                    | Yes        | Web origin used in verification/reset links    |
| `AUTH_SESSION_EXPIRES_IN_SECONDS` | No         | Session lifetime; default 30 days              |
| `AUTH_SESSION_UPDATE_AGE_SECONDS` | No         | Rolling renewal interval; default 1 day        |
| `AUTH_RATE_LIMIT_MAX`             | No         | Attempts per authentication window             |
| `AUTH_RATE_LIMIT_WINDOW_SECONDS`  | No         | Authentication rate window                     |
| `ARGON2_MEMORY_COST_KIB`          | No         | Argon2 memory; default 65536 KiB               |
| `ARGON2_TIME_COST`                | No         | Argon2 iterations; default 3                   |
| `ARGON2_PARALLELISM`              | No         | Argon2 lanes; default 1                        |
| `AUTH_NOTIFICATION_MODE`          | Dev only   | `file` or `disabled`; file is rejected in prod |
| `AUTH_NOTIFICATION_DIRECTORY`     | Dev only   | Ignored local notification-artifact directory  |
| `CORS_ORIGINS`                    | Yes        | Comma-separated trusted browser origins        |
| `TRUST_PROXY_HOPS`                | No         | Trusted reverse-proxy hops; default `0`        |
| `NEXT_PUBLIC_API_BASE_URL`        | Web        | Browser-visible API URL ending in `/api/v1`    |

Production needs an email notification adapter before enabling self-service
verification and password reset. That adapter is a Phase 5 prerequisite, not
an email-sending implementation in this phase.

## Testing

Unit tests cover schemas, service orchestration, policies, middleware,
controllers, cookies, Argon2id, and development notification storage.
PostgreSQL integration tests cover repositories, transactions, rate limiting,
tenant resolution, cleanup, RLS context helpers, and the full API lifecycle.

Run:

```bash
npm run test
npm run test:integration
```

`TEST_DATABASE_URL` must reference a migrated disposable database. Integration
tests delete application records.

## Future OAuth

OAuth account columns already follow Better Auth's adapter contract, but no
provider is configured. Adding Google or Microsoft later requires provider
secrets, callback origin review, account-linking policy, provider-specific
audit events, and integration tests. The application request context and RBAC
model do not change.
