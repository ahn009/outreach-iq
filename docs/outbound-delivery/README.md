# Outbound Delivery Platform

## Scope

Phase 10 delivers only the current immutable version of a Phase 9 draft whose
status is `approved`. It provides sender identities, Gmail OAuth, compliance
validation, suppression, scheduling, a transactional outbox, BullMQ workers,
provider attempts, webhooks, and append-only delivery history.

Campaign sequencing, follow-up generation, reply intelligence, A/B testing,
lead scoring, and analytics remain outside this module.

## Architecture

```text
Approved draft
     |
     v
Delivery planner -- revalidates immutable artifacts and quality gates
     |
     v
Compliance + suppression + sender identity
     |
     v
Serializable transaction
  +-- Delivery projection
  +-- immutable DeliveryMessage
  +-- immutable DeliveryEvent
  `-- DeliveryOutboxEvent
             |
             v
       outbox poller
             |
             v
     BullMQ delivery/retry queues
             |
             v
 revalidate compliance and suppression
             |
             v
 Gmail provider adapter
             |
             v
 immutable attempt + state timeline
```

The module is a bounded part of the modular monolith. Controllers depend on
services, services depend on repository interfaces, and provider adapters and
queue publishers implement narrow ports. The API and delivery worker are
separate processes but share the same domain and persistence package. Those
boundaries permit later service extraction without changing the delivery
contract.

## Safety and idempotency

The caller supplies an idempotency key. The server hashes all delivery-planning
inputs and stores a tenant-unique `(workspace, idempotency key)` record.
Replaying the same key and inputs returns the original delivery. Reusing the
key with different inputs fails with `409`.

The database transaction commits the delivery, immutable message, initial
timeline event, and outbox event atomically. A crash after commit cannot lose
the enqueue request. The outbox relay publishes identifier-only jobs and marks
the event published only after BullMQ accepts it. BullMQ job IDs prevent
duplicate internal delivery jobs.

Gmail `users.messages.send` does not accept an idempotency key. Therefore,
exactly-once delivery cannot be guaranteed across an ambiguous network failure
after Gmail may have accepted the message. OutreachIQ uses a stable RFC
`Message-ID` and `X-OutreachIQ-Delivery-ID`, records the attempt as ambiguous,
and does not automatically resend it. An operator must reconcile the provider
mailbox before taking further action. This is intentional protection against
duplicate outbound email.

## Provider abstraction

`EmailProviderAdapter` exposes:

- provider identity and explicit capabilities;
- a provider-neutral message containing immutable content;
- a short-lived access credential;
- a normalized result containing provider message/thread IDs and safe
  response metadata;
- normalized errors identifying authentication, quota, rate-limit, provider,
  network, and ambiguity behavior.

Business services never import Gmail. `StaticProviderRegistry` resolves an
adapter at the worker boundary. SMTP, Microsoft Graph, SES, Resend, SendGrid,
and Mailgun can be added as adapters without changing delivery planning.

### Gmail

The initial Gmail adapter uses only:

```text
openid
email
https://www.googleapis.com/auth/gmail.send
```

Authorization uses PKCE, a random single-use state stored as a SHA-256 digest,
user/tenant/sender binding, a short expiry, and an application-relative return
path. Refresh tokens use AES-256-GCM envelope encryption with associated data
that binds ciphertext to the tenant and sender. Tokens are never returned by
the API or written to logs. Access tokens are cached in memory and refreshed
with single-flight coordination.

The authorized Google email must be verified and exactly match the normalized
sender identity. The token response must explicitly grant `gmail.send` and
provide a refresh token.

## Gmail event limitation

Gmail push notifications report mailbox history through Google Cloud Pub/Sub.
They are not transactional delivered, opened, clicked, bounced, or complaint
events. `/api/v1/webhooks/gmail` verifies the Pub/Sub OIDC token, service
account, audience, subscription, envelope, and notification before persisting
safe mailbox metadata. The webhook worker records Gmail mailbox history as
`ignored`; it never fabricates delivery events.

Future transactional providers may map verified events to the standard event
contract. Their adapters must explicitly advertise event capabilities.

## Sender identities and credentials

Sender identities are workspace-scoped and include display name, normalized
email, provider, signature, timezone, hourly/daily quotas, status, and
optimistic version. A partial unique index prevents the same active connected
Gmail account from being attached across active tenants.

Credential columns are all-or-none through a database check constraint. An
active Gmail identity additionally requires a verified OAuth subject,
encrypted refresh token, and `gmail.send` scope.

Keyring configuration accepts comma-separated `version:base64-key` entries.
The active version encrypts new credentials; previous versions remain
available for decryption during rotation. Every decoded key must be exactly 32
bytes.

## Scheduling and throttling

The scheduler supports:

- immediate dispatch;
- a future UTC instant with an IANA timezone;
- business-hour windows using ISO weekdays;
- DST-aware conversion through Luxon;
- cryptographically randomized bounded delays;
- a maximum schedule horizon of 365 days.

The worker atomically consumes Redis counters for provider, sender-hour,
sender-day, and recipient-domain limits. A blocked bucket consumes none of the
other buckets. BullMQ moves rate-limited work to a delayed state.

## Queue design

Queue names are versioned and use `DELIVERY_QUEUE_PREFIX`:

| Queue         | Current responsibility                                      |
| ------------- | ----------------------------------------------------------- |
| `delivery`    | Initial scheduled or immediate provider execution           |
| `retry`       | Definitively retryable provider failures                    |
| `webhook`     | Verified persisted provider events                          |
| `bounce`      | Reserved adapter boundary for future bounce processing      |
| `reply`       | Reserved only; reply intelligence is not implemented        |
| `tracking`    | Reserved adapter boundary for transactional tracking events |
| `dead-letter` | Exhausted queue jobs and operator reconciliation            |

Jobs contain only delivery/webhook IDs, tenant IDs, correlation ID, outbox ID,
operation, and schema version. They never contain message bodies, OAuth
credentials, or provider prompts. Completed and failed jobs use bounded
retention.

The API process writes the outbox. The dedicated delivery worker runs the
outbox poller and BullMQ workers:

```bash
npm run dev:delivery-worker
```

Run exactly one or more worker replicas against the same PostgreSQL and Redis
instances. BullMQ and optimistic database updates coordinate concurrent work.

## Delivery state machine

`Delivery` is an optimistic current-state projection. `DeliveryEvent` is the
immutable source timeline.

| From           | Allowed targets                                              |
| -------------- | ------------------------------------------------------------ |
| `pending`      | `queued`, `cancelled`, `failed`                              |
| `queued`       | `sending`, `deferred`, `cancelled`, `failed`                 |
| `sending`      | `sent`, `deferred`, `failed`                                 |
| `sent`         | `delivered`, `bounced`, `complained`, `unsubscribed`         |
| `delivered`    | `opened`, `clicked`, `bounced`, `complained`, `unsubscribed` |
| `opened`       | `clicked`, `bounced`, `complained`, `unsubscribed`           |
| `clicked`      | `bounced`, `complained`, `unsubscribed`                      |
| `deferred`     | `queued`, `cancelled`, `failed`                              |
| terminal state | no transition                                                |

Terminal states are `bounced`, `complained`, `unsubscribed`, `failed`, and
`cancelled`. PostgreSQL validates transitions and prevents mutation of
delivery identity fields. Message, event, attempt, and global-suppression rows
are append-only through triggers and repository contracts.

Every provider attempt has an immutable `started` record and a second immutable
result record. Retry history is never overwritten.

## Compliance and suppression

Planning and execution both validate:

- current immutable draft version is approved;
- contact is active and owns the draft target;
- contact has a normalized email;
- sender is active, tenant-owned, and connected;
- workspace compliance profile is enabled;
- legal company name, postal address, and unsubscribe notice exist;
- recipient is not globally or locally suppressed.

Suppression lookups use HMAC-SHA-256 digests with an independent secret.
Workspace rows retain the normalized address for operator review; global rows
store only the digest. Manual, bounce, complaint, and unsubscribe reasons are
supported. There is no bypass path.

Generated messages include plain-text and HTML compliance footers,
`List-Unsubscribe`, and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`.
The public unsubscribe URL:

- does not mutate state on `GET`, protecting against link scanners;
- accepts the standards-based form `POST`;
- returns a generic response for unknown tokens to avoid enumeration;
- creates a workspace suppression idempotently;
- cancels pending/queued/deferred work or transitions a sent message to
  unsubscribed when the state machine permits.

## Webhook processing

1. Rate-limit by source address.
2. Verify the provider signature or OIDC identity.
3. Validate the provider envelope and allowlisted subscription.
4. Normalize only safe fields.
5. Resolve the connected sender without trusting tenant IDs from the payload.
6. Persist under a provider/event unique key.
7. Queue only the persisted event ID.
8. Apply an allowed state transition in a serializable tenant transaction.
9. Add bounce/complaint/unsubscribe suppression when applicable.
10. Mark the webhook processed or ignored.

Unknown senders are acknowledged without persistence. Replayed provider event
IDs do not create duplicate timeline events.

## Persistence

Phase 10 adds:

- `sender_identities`
- `delivery_compliance_profiles`
- `global_suppressions`
- `workspace_suppressions`
- `deliveries`
- `delivery_messages`
- `delivery_events`
- `delivery_attempts`
- `delivery_outbox_events`
- `delivery_webhook_events`
- `delivery_oauth_states`

Composite foreign keys bind all tenant-owned relationships to both organization
and workspace. Repository methods require an explicit tenant scope. The
delivery unit of work also sets transaction-local PostgreSQL tenant variables
for future RLS activation.

Apply migrations:

```bash
npm run db:validate
npm run db:migrate:deploy
npm run db:generate
```

## API

Protected endpoints require an authenticated tenant context.

| Method            | Endpoint                                         | Permission                 |
| ----------------- | ------------------------------------------------ | -------------------------- |
| `POST`            | `/api/v1/deliveries/send`                        | `deliveries.send`          |
| `POST`            | `/api/v1/deliveries/schedule`                    | `deliveries.send`          |
| `POST`            | `/api/v1/deliveries/cancel`                      | `deliveries.manage`        |
| `GET`             | `/api/v1/deliveries`                             | `deliveries.read`          |
| `GET`             | `/api/v1/deliveries/:id`                         | `deliveries.read`          |
| `GET`             | `/api/v1/deliveries/:id/timeline`                | `deliveries.read`          |
| `GET`             | `/api/v1/sender-identities`                      | `deliveries.read`          |
| `POST`            | `/api/v1/sender-identities`                      | `delivery_settings.manage` |
| `PATCH`           | `/api/v1/sender-identities/:id`                  | `delivery_settings.manage` |
| `DELETE`          | `/api/v1/sender-identities/:id`                  | `delivery_settings.manage` |
| `POST`            | `/api/v1/sender-identities/:id/gmail/oauth`      | `delivery_settings.manage` |
| `GET`             | `/api/v1/sender-identities/gmail/oauth/callback` | `delivery_settings.manage` |
| `GET/PUT`         | `/api/v1/delivery-settings/compliance`           | role-dependent             |
| `GET/POST/DELETE` | `/api/v1/suppressions[/:id]`                     | role-dependent             |
| `GET`             | `/api/v1/delivery-providers/status`              | `deliveries.read`          |
| `GET`             | `/api/v1/delivery-queues/status`                 | `delivery_settings.manage` |
| `GET`             | `/api/v1/delivery-webhooks`                      | `delivery_settings.manage` |
| `POST`            | `/api/v1/webhooks/gmail`                         | verified Pub/Sub identity  |
| `GET/POST`        | `/api/v1/unsubscribe/:token`                     | public random token        |

All bodies and parameters are Zod validated. Unknown fields are rejected for
mutating protected routes. OAuth refresh tokens, encrypted credential fields,
suppression hashes, and unsubscribe tokens/hashes are never returned.

## Operational UI

- `/deliveries`: immediate delivery planning and queue state
- `/deliveries/scheduled`: scheduled delivery planning
- `/deliveries/:id`: message preview, provider IDs, attempts, and timeline
- `/sender-identities`: sender, Gmail connection, quota, and compliance setup
- `/delivery/providers`: explicit provider capability status
- `/delivery/suppressions`: add and remove workspace suppressions
- `/delivery/retries`: waiting, delayed, failed, and dead-letter queue state
- `/delivery/webhooks`: normalized webhook history

## Required environment

| Variable                                 | Purpose                                              |
| ---------------------------------------- | ---------------------------------------------------- |
| `DELIVERY_ENABLED`                       | Deny-by-default API/worker switch                    |
| `DELIVERY_CREDENTIAL_ENCRYPTION_KEYS`    | Versioned AES-256-GCM keyring                        |
| `DELIVERY_CREDENTIAL_ACTIVE_KEY_VERSION` | Key version for new ciphertext                       |
| `DELIVERY_SUPPRESSION_HASH_SECRET`       | Independent HMAC secret                              |
| `DELIVERY_UNSUBSCRIBE_BASE_URL`          | Public API base for unsubscribe URLs                 |
| `DELIVERY_QUEUE_PREFIX`                  | Environment-specific BullMQ key prefix               |
| `DELIVERY_OUTBOX_*`                      | Relay batch, retry, and polling controls             |
| `DELIVERY_WORKER_CONCURRENCY`            | Worker concurrency                                   |
| `DELIVERY_PROVIDER_SEND_TIMEOUT_MS`      | Provider request deadline                            |
| `DELIVERY_AMBIGUOUS_RECOVERY_MS`         | In-flight ambiguity reconciliation wait              |
| `DELIVERY_PROVIDER_RATE_*`               | Provider Redis throttle                              |
| `DELIVERY_DOMAIN_RATE_*`                 | Recipient-domain Redis throttle                      |
| `DELIVERY_WEBHOOK_RATE_LIMIT_*`          | Public webhook/unsubscribe rate limit                |
| `GMAIL_OAUTH_*`                          | OAuth client, redirect, and state expiry             |
| `GMAIL_PUBSUB_*`                         | Optional authenticated mailbox-history push settings |
| `REDIS_URL`                              | BullMQ and atomic rate-limit Redis                   |

Production validation rejects development credential keys/secrets and requires
Gmail OAuth credentials when delivery is enabled. Gmail Pub/Sub settings are
all-or-none.

## Operational runbooks

### Start or scale workers

1. Apply migrations.
2. Verify Redis and PostgreSQL readiness.
3. configure delivery encryption, HMAC, OAuth, and public URL values.
4. Set `DELIVERY_ENABLED=true`.
5. Start API replicas.
6. Start one or more `start:delivery-worker` processes.
7. Verify outbox rows advance to `published` and queue counts are visible.

### Rotate encryption keys

1. Append a new `version:base64-key` entry without removing old keys.
2. Set the new active version.
3. Restart API and workers.
4. Reauthorize or re-encrypt identities through a controlled migration.
5. Remove an old key only after no row references its version.

### Investigate an ambiguous send

1. Open the delivery timeline and confirm an `ambiguous` attempt.
2. Search the Gmail Sent mailbox for the stable `Message-ID`.
3. Do not requeue until acceptance is conclusively determined.
4. If accepted, reconcile provider IDs through an audited operator procedure.
5. If not accepted, create an explicit new delivery request and idempotency key.

### Recover failed queues

1. Inspect `/delivery/retries` and structured worker logs.
2. Correct provider authorization, Redis, database, or configuration failures.
3. Do not replay dead-letter jobs containing ambiguous send outcomes.
4. Replay only jobs whose provider result is known not to have succeeded.

## Future providers

Each future provider must implement the adapter, capability declaration, OAuth
or credential lifecycle, safe error mapping, signature verification, event
normalization, and provider-specific integration tests. Provider capabilities,
not product assumptions, determine which delivery states can be observed.
