# Research Infrastructure

Phase 6 implements the factual research layer used by future OutreachIQ
analysis and generation agents. It does not call an LLM, infer information,
schedule work, execute campaigns, or send email. Its output is public evidence
with explicit source and snapshot lineage.

## Architecture

Research remains a module in the V1 modular monolith. Its boundaries are
transport, URL policy, robots policy, extraction, providers, quality,
storage, repositories, orchestration, HTTP controllers, and UI. Each boundary
is injected and independently testable. A later queue worker can call
`ResearchService` without moving collection rules into a worker.

```text
Authenticated API request
  -> tenant + RBAC + rate limit
  -> company-owned root URL
  -> URL/DNS/robots policy
  -> bounded HTTP fetch
  -> content detection + structured extraction
  -> quality gate
  -> optional isolated Playwright fallback
  -> content-addressed gzip blob
  -> atomic snapshot + metadata + fact + evidence persistence
  -> research profile and audit events
```

`POST /research/jobs` is synchronous and bounded by `maxSources`, response-size
limits, redirect limits, transport timeouts, and rate limiting. BullMQ workers
are intentionally deferred. Phase 7 can enqueue the same service operation
without changing its repository or extraction contracts.

## Provider abstraction

`ResearchProvider` receives a fetched document and normalized extraction result
and returns newly discovered source candidates. Current providers cover:

- company website, about, service, contact, and blog pages;
- sitemap XML;
- `robots.txt`;
- RSS and Atom-style public feeds.

Provider contracts are not tied to HTTP controllers or Prisma. Future Google
Business Profile, LinkedIn Company, public news, review, and social providers
must implement the same factual-output rule. Provider credentials and licensing
requirements belong in their adapters, not in the research domain.

## Fetch and security pipeline

HTTP is always attempted first. Static HTML is parsed without executing page
scripts. Browser fallback is eligible only for HTML that fails the quality gate
and only when `PLAYWRIGHT_EXECUTABLE_PATH` is configured.

The URL policy:

- allows only HTTP/HTTPS on ports 80 and 443;
- rejects credentials in URLs;
- resolves every destination and redirect;
- rejects any non-public, private, loopback, link-local, multicast, reserved,
  or otherwise non-unicast address;
- pins the request dispatcher to the validated DNS results;
- validates redirects manually;
- restricts navigation to the root registrable domain.

HTTP bodies are streamed through a decompressed-byte cap. Binary and unsupported
types, empty bodies, excessive bodies, failed statuses, redirect overflow, and
timeouts produce sanitized `ResearchError` records. Retryable network and 5xx
failures receive one bounded retry. Raw stack traces are never returned by the
API.

Browser contexts block downloads, service workers, images, media, fonts, and
cross-domain or unsafe requests. Browser DNS is pinned to the public address
validated before launch, and fallback subresources must use the exact source
hostname. The browser sandbox is not disabled. The fallback does not bypass
authentication, CAPTCHAs, paywalls, or robots rules.

`robots.txt` is evaluated using the configured, declared user agent. A missing
file allows collection. An explicit disallow denies collection. Timeouts and
server failures deny collection conservatively.

## Extraction and validation

The HTML extractor normalizes Unicode-compatible decoded text and whitespace,
removes executable/non-content elements, and creates Markdown. It collects:

- title, description, author, canonical URL, language, publish/modified dates,
  and robots metadata;
- headings and navigation;
- internal and public social links;
- image URL and alt metadata only;
- Open Graph, JSON-LD, and Microdata;
- visible public email addresses and phone-number candidates.

The XML provider disables entity processing and limits traversal. Collection
sizes are capped to prevent a page, sitemap, or structured-data block from
causing unbounded memory or database growth.

The quality score uses visible content, Markdown, title, headings, and internal
links. It decides only whether static extraction is adequate; it does not
represent truth. A browser result replaces the static extraction only when its
score is higher.

## Snapshot lifecycle and storage

`ResearchSnapshot`, `SourceMetadata`, `ResearchFact`, `ResearchEvidence`, and
`ResearchError` are append-only. PostgreSQL `BEFORE UPDATE` triggers reject
mutation even if application code accidentally issues an update.

The raw response is gzip-compressed and written with owner-only permissions to:

```text
<organization>/<workspace>/<hash-prefix>/<sha256>.html.gz
```

The database stores the opaque blob key, content hash, compressed and raw sizes,
content type, HTTP status, redirects, safe response metadata, extracted
Markdown, language, encoding, duration, fetch method, quality score, and
extraction version. Duplicate bytes reuse the content-addressed blob and the
new immutable snapshot references `duplicateOfSnapshotId`.

The authenticated snapshot API returns Markdown and safe provenance metadata.
It never returns raw HTML, the internal storage key, or raw response headers.
For multi-instance production deployment, replace the injected local storage
adapter with private object storage; the repository model does not change.

Blob creation precedes the database transaction. A database failure can leave
an unreferenced content-addressed blob, which is safe and can later be removed
by a reconciliation job. Database records are never committed with a missing
blob.

## Evidence model

```text
Company -> ResearchProfile -> ResearchFact -> ResearchEvidence
                     |               |               |
                     +---- Job ------+               |
ResearchSource -> ResearchSnapshot ------------------+
                         |
                   SourceMetadata
```

Every fact has one evidence record created in the same transaction. A fact
contains its typed value, display value, deterministic fingerprint, extraction
method, confidence, observation time, company/profile/job/source/snapshot IDs,
and tenant IDs. Evidence repeats the immutable snapshot/source link and adds:

- exact source URL;
- bounded source excerpt;
- selector, attribute, pattern, or structured-data locator;
- evidence type;
- extraction method;
- confidence and observation time;
- deterministic fingerprint.

Confidence describes extraction certainty, not a model opinion. No phase-6
record is AI generated. Snapshots retain the original material required to
re-run a newer extraction version without rewriting history.

## Database strategy

All research entities carry organization and workspace identifiers. Composite
foreign keys prevent cross-tenant relationships. Repositories include the
tenant scope in every lookup and write. The research unit of work sets
`app.organization_id` and `app.workspace_id` transaction-local settings in
preparation for RLS.

Indexes support tenant/job timelines, company/type fact lookup, source/hash
deduplication, error reporting, and latest snapshot lookup. Partial unique
indexes enforce one active canonical source and one active profile per company.
Mutable job/source/profile rows use versions. Evidence artifacts are version 1
and immutable.

The migration also adds `research.read` and `research.manage` to system roles.
Members receive read access; managers, admins, and owners receive management
access.

## API

All routes require a trusted origin check, authenticated session, tenant
context, and server-side permission:

| Method | Endpoint                               | Permission        | Purpose                                     |
| ------ | -------------------------------------- | ----------------- | ------------------------------------------- |
| POST   | `/api/v1/research/jobs`                | `research.manage` | Run a bounded company research job          |
| GET    | `/api/v1/research/jobs`                | `research.read`   | Paginated job history                       |
| GET    | `/api/v1/research/jobs/:id`            | `research.read`   | Job timeline, failures, snapshots, evidence |
| GET    | `/api/v1/research/profiles/:companyId` | `research.read`   | Current factual profile and facts           |
| GET    | `/api/v1/research/sources/:id`         | `research.read`   | Safe source metadata                        |
| GET    | `/api/v1/research/snapshots/:id`       | `research.read`   | Safe immutable snapshot view                |
| GET    | `/api/v1/research/evidence/:id`        | `research.read`   | Evidence excerpt and lineage                |

The create payload accepts only a tenant-owned `companyId` and a `maxSources`
from 1 through 20. It does not accept an arbitrary URL, which prevents the
endpoint from becoming an authenticated network scanner. The root is derived
from the company website/domain and revalidated.

## Audit events

The module records job creation and completion, snapshot creation, and source
failure. Events include tenant, actor, request, and correlation context.
Evidence and fact counts are included without copying raw page content into the
audit log.

## Configuration

| Variable                             | Default                | Purpose                              |
| ------------------------------------ | ---------------------- | ------------------------------------ |
| `RESEARCH_HTTP_TIMEOUT_MS`           | `10000`                | HTTP headers/body timeout            |
| `RESEARCH_BROWSER_TIMEOUT_MS`        | `15000`                | Browser navigation timeout           |
| `RESEARCH_MAX_REDIRECTS`             | `5`                    | Manually validated redirect cap      |
| `RESEARCH_MAX_RESPONSE_BYTES`        | `5242880`              | Decompressed body/output cap         |
| `RESEARCH_RATE_LIMIT_MAX`            | `10`                   | Job creations per window/user/tenant |
| `RESEARCH_RATE_LIMIT_WINDOW_SECONDS` | `3600`                 | Rate-limit window                    |
| `RESEARCH_STORAGE_DIRECTORY`         | `storage/research`     | Private local blob root              |
| `RESEARCH_USER_AGENT`                | development identifier | HTTP and robots identity             |
| `PLAYWRIGHT_EXECUTABLE_PATH`         | unset                  | Enables browser fallback             |

The storage directory must not be web-served and should be mounted on durable
private storage. Production user agents should include a real operator contact
URL.

## Migration and verification

```bash
npm run db:generate
npm run db:migrate:deploy
npm run db:migrate:status
npm run test
npm run test:integration
npm run typecheck
npm run lint
npm run build
```

For a fresh-database verification, create a disposable database, point both
`DATABASE_URL` and `DATABASE_DIRECT_URL` to it, and run
`npm run db:migrate:deploy`. Confirm:

```sql
SELECT extversion FROM pg_extension WHERE extname = 'vector';
SELECT tgname FROM pg_trigger
WHERE tgname LIKE 'trg_prevent_research_%';
```

Attempting to update any snapshot, metadata, fact, evidence, or research error
must fail with an immutable-record database error.

## Future roadmap

Phase 7 may introduce specialized analysis agents that consume facts and
evidence, never raw untrusted content as trusted instructions. It must preserve
snapshot citations in every derived claim. Later work can add queue-driven
execution, provider-specific credentials, scheduled refresh, object storage,
cross-tenant public blob deduplication, extraction reprocessing, public news,
reviews, Google Business Profile, LinkedIn Company, and social providers.

RAG embeddings remain intentionally absent. A later embedding model should
index immutable evidence chunks with tenant scope, snapshot ID, locator,
extraction version, and content hash so retrieval never loses provenance.
