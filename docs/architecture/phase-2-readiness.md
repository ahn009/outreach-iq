# Phase 2 Readiness: Architecture Decisions

- Status: Accepted
- Decision date: 2026-07-26
- Scope: Architecture amendment before Phase 2

## Purpose

This document defines boundaries for the AI pipeline, asynchronous work,
evidence lineage, research extraction, vector storage, and modular monolith.
It does not implement product modules, queues, agents, database tables, or
scrapers ahead of their scheduled phases.

The decisions extend the technical specification without changing its product
workflow.

## System shape

Outreach IQ remains a modular monolith for V1. The API and workers are separate
runtime entry points built from the same codebase and deployed independently
only when workload scaling requires it.

```text
Next.js web
    |
Express API
    |
Application orchestration
    |
    +-- synchronous domain services
    |
    +-- transactional outbox --> BullMQ queues --> worker entry points
                                      |
                                      +-- research engine
                                      +-- specialized AI agents
                                      +-- email engine
                                      +-- analytics
                                              |
                               PostgreSQL + pgvector / Redis
```

The modular monolith is not a collection of loosely organized services. Each
domain owns its business rules and persistence interfaces. Deployable
processes compose modules through public application interfaces.

## Decision 1: Specialized AI agents

### Decision

AI behavior will be implemented as specialized, schema-constrained agents
coordinated by an application-level pipeline. A single general-purpose
generation service is explicitly rejected.

An agent is a testable application component with:

- one defined responsibility;
- a versioned input schema and output schema;
- a versioned prompt;
- an AI provider port rather than a direct SDK dependency;
- evidence requirements for factual output;
- model, token, latency, and cost telemetry;
- deterministic validation and retry behavior.

Agents do not call repositories, enqueue the next job, or choose their own
tenant context. The orchestrator loads authorized inputs, invokes an agent,
validates its output, persists the result, and advances the workflow.

### Planned agent responsibilities

| Agent              | Responsibility                                            | Required output                                 |
| ------------------ | --------------------------------------------------------- | ----------------------------------------------- |
| Profile Builder    | Convert extracted facts into a normalized company profile | Profile fields with supporting fact IDs         |
| Pain Point Analyst | Identify evidence-supported business problems             | Candidate pain points, confidence, evidence IDs |
| Opportunity Mapper | Match verified needs to the sender's capabilities         | Ranked opportunities and evidence IDs           |
| Email Strategist   | Select style, tone, length, value angle, and CTA          | Structured email strategy                       |
| Email Writer       | Create a draft from approved strategy and evidence        | Subject, body, and claim manifest               |
| Fact Verifier      | Check every factual draft claim against evidence          | Verified, review-required, or rejected claims   |
| Quality Evaluator  | Check spam, structure, voice, and policy rules            | Quality score and actionable findings           |
| Follow-up Writer   | Add new value using conversation and engagement context   | Follow-up draft and claim manifest              |

Tone optimization and brand voice are reusable policies/tools used by agents,
not independent agents. This avoids fragmenting the pipeline into trivial LLM
calls.

Research acquisition is deterministic wherever possible. An LLM-based
extractor may normalize ambiguous content, but it cannot become the authority
for source facts.

### Pipeline rule

The generation queue may run Email Strategist, Email Writer, Fact Verifier,
and Quality Evaluator as an in-process chain. These remain separate components
and tests; they do not require four additional queues.

## Decision 2: Six BullMQ workload queues

### Decision

BullMQ will use six queues aligned to workload and scaling characteristics:

1. `research`
2. `analysis`
3. `generation`
4. `sending`
5. `follow-ups`
6. `analytics`

Environment and version are applied through a queue prefix, producing logical
names such as `outreach-iq:development:research:v1`.

| Queue      | Owns                                                                      | Typical result                       |
| ---------- | ------------------------------------------------------------------------- | ------------------------------------ |
| Research   | Fetching, static extraction, browser fallback, fact extraction            | Source snapshots and extracted facts |
| Analysis   | Profile building, pain points, and opportunity mapping                    | Evidence-linked analysis             |
| Generation | Strategy, draft writing, fact verification, and quality evaluation        | Reviewable email draft               |
| Sending    | Provider rate limits, suppression checks, delivery, bounce classification | Immutable send record                |
| Follow-ups | Due-sequence decisions, reply checks, and follow-up generation requests   | Scheduled or cancelled next step     |
| Analytics  | Event normalization and metric aggregation                                | Campaign and organization aggregates |

### Job contract

Queue payloads contain identifiers, not source documents or generated email
bodies. Every job contract includes:

- `schemaVersion`;
- `organizationId`;
- the relevant aggregate ID;
- `correlationId`;
- `causationId` when event-triggered;
- an idempotency key or deterministic BullMQ `jobId`;
- the input revision used to produce the job.

Large and sensitive inputs remain in PostgreSQL or approved object storage.
Redis is transport and coordination infrastructure, not the system of record.

### Reliability rules

- A transactional outbox bridges database writes and queue publication where
  losing a job would leave persisted workflow state incomplete.
- Workers are idempotent and verify current aggregate state before side
  effects.
- Results are persisted before the next stage is published.
- Retries use queue-specific exponential backoff and distinguish transient
  failures from permanent validation or policy failures.
- BullMQ failed-job sets are the initial dead-letter mechanism. Separate
  dead-letter queues are added only if operational evidence requires them.
- Sending uses provider-specific deduplication keys and an immutable send
  attempt ledger to prevent duplicate email delivery.
- Queue concurrency, rate limits, retention, and retry counts come from
  validated environment configuration.

Separate queues are justified because browser research, LLM analysis, provider
sending, scheduled follow-ups, and analytics have materially different
resource, priority, and rate-limit profiles.

## Decision 3: Evidence-based research and claims

### Decision

Every factual statement made by an AI agent must be traceable through an
evidence chain:

```text
AI claim
  -> claim-evidence link
    -> extracted fact
      -> immutable source snapshot
        -> canonical source URL
```

The future database model will separate the following concepts:

| Entity          | Purpose                                               | Essential attributes                                                                  |
| --------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Research Source | Canonical public source identity                      | Canonical URL, domain, source type                                                    |
| Source Snapshot | Immutable observation at a point in time              | Content hash, captured time, fetch method, HTTP metadata, storage reference           |
| Extracted Fact  | Normalized statement derived from a snapshot          | Predicate/value, concise excerpt or locator, extraction method, extraction confidence |
| AI Claim        | Factual assertion proposed for analysis or email copy | Claim text, agent/prompt/model versions, status, confidence                           |
| Claim Evidence  | Many-to-many claim support                            | Fact ID, support strength, relationship type                                          |

Generated drafts also store a claim manifest that maps factual spans or
structured claim IDs to their evidence. Human reviewers can navigate from a
claim to the source and the snapshot used at generation time.

### Confidence policy

Confidence is not accepted solely because an LLM reports a number. It is
calculated from:

- source reliability;
- extraction confidence;
- information freshness;
- corroboration by independent sources;
- directness of evidence;
- consistency across evidence.

Initial policy follows the specification:

- below `0.50`: exclude;
- `0.50` through `0.69`: allow only with a human-review flag;
- `0.70` and above: eligible for automatic use, subject to claim verification.

Thresholds are named policy configuration and versioned with generated
artifacts. Confidence never bypasses prohibited-claim rules.

### Storage and tenancy

- Immutable snapshots use content hashes so identical captures can be
  deduplicated.
- Public company facts may be reusable across organizations.
- Private CRM data, sender configuration, analysis, claims, and drafts remain
  organization-scoped.
- Cross-organization reuse never exposes which tenant requested or used a
  public source.
- Source excerpts are concise. Full content is retained only when permitted
  and required by the retention policy.

## Decision 4: HTTP-first research with browser fallback

### Decision

Research uses the least expensive deterministic method that can produce
reliable content.

```text
URL safety and policy checks
  -> rate-limited HTTP fetch
  -> metadata / JSON-LD / static DOM extraction
  -> content quality gate
  -> Playwright fallback only when required
  -> normalization and immutable snapshot
```

### HTTP path

The primary path will:

- reject unsafe schemes, private-network targets, and redirect-based SSRF;
- respect robots directives and per-domain rate limits;
- enforce response time, redirect, content-type, and body-size limits;
- capture HTTP status, canonical URL, ETag, Last-Modified, and content hash;
- extract structured data, metadata, headings, visible content, and links;
- sanitize untrusted markup before further processing.

Structured extraction is attempted before AI extraction. Candidate libraries
will be selected during the research phase; no parsing dependency is added in
Phase 2.

### Playwright escalation criteria

Playwright is used only when the static response:

- is an application shell with insufficient meaningful text;
- explicitly requires client rendering for the target content;
- contains structured indicators that the relevant data is populated after
  JavaScript execution; or
- fails a deterministic content-quality threshold while remaining a valid,
  permitted public page.

Browser workers have lower concurrency and tighter time/memory limits. They
block unnecessary media, fonts, and advertising resources where safe. The
system does not bypass authentication, CAPTCHA, paywalls, robots policies, or
other access controls.

The fetch method is stored on every snapshot so quality, cost, and fallback
rates can be measured.

## Decision 5: PostgreSQL pgvector for RAG

### Decision

PostgreSQL remains the system of record and gains pgvector support. Local
infrastructure uses the pinned
`pgvector/pgvector:0.8.2-pg16-bookworm` image.

Phase 3 will enable the extension through a committed Prisma migration:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

Container initialization scripts will not own schema changes. Migrations must
behave consistently in development, CI, staging, and production.

### Embedding model

The future embedding record will include:

- source chunk or fact ID;
- content hash;
- provider and model identifier;
- embedding dimensions;
- embedding pipeline version;
- creation timestamp;
- tenant scope where applicable;
- vector value.

Embedding dimensions are intentionally deferred until the provider/model
contract is selected. Changing models creates new embedding records; vectors
from incompatible models are never compared.

Exact similarity search is sufficient initially. An HNSW cosine index is added
only after query patterns, row counts, recall requirements, and filtering
behavior are measured. pgvector does not replace evidence links: retrieval
finds candidate context, while the claim-evidence chain establishes
traceability.

## Decision 6: Extractable modular-monolith boundaries

### Module ownership

Planned API domains include authentication, organizations, campaigns,
contacts, research, AI, email, follow-ups, analytics, and integrations.

Each module is structured around:

```text
module/
  domain/             Entities, value objects, domain rules
  application/        Use cases, ports, orchestration
  infrastructure/     Prisma repositories and provider adapters
  presentation/       Express routes, controllers, validation
  index.ts            Explicit public surface
```

Small modules may omit a directory until it contains real code. Empty
architectural ceremony is not required.

### Dependency rules

- Presentation depends on application interfaces, not repositories.
- Application depends on domain and declared ports.
- Infrastructure implements ports and is wired at a composition root.
- A module cannot import another module's infrastructure or Prisma repository.
- Cross-module synchronous calls use the owning module's public application
  interface.
- Cross-module asynchronous communication uses versioned integration events.
- Database tables have a single owning module even though one PostgreSQL
  database is shared.
- Cross-module transactions are coordinated in the application layer and kept
  exceptional.

The queue worker entry points are composition roots, not domain modules.
Moving a module to a separate service later should require replacing ports and
event transports, not rewriting its business rules.

## Observability and security requirements

Every API request, queue job, agent invocation, source fetch, claim, and send
attempt propagates the same correlation ID where possible. Structured logs and
metrics include organization ID only where access controls and data-handling
policies allow it.

Research content, imported fields, CRM data, and previous email text are
untrusted inputs. Agent adapters enforce data/instruction separation, output
schema validation, prompt-injection scanning, and evidence allowlists.

Secrets and OAuth tokens never enter queue payloads, prompts, logs, source
snapshots, or claim evidence.

## Implementation sequencing

| Phase                          | Work authorized by this decision                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Current amendment              | Pin pgvector-enabled PostgreSQL image and document boundaries                                             |
| Phase 2                        | Create only justified module/package directories, public surfaces, and dependency rules                   |
| Phase 3                        | Enable `vector`; model foundational tenancy and persistence conventions                                   |
| Campaign and processing phases | Add BullMQ infrastructure, outbox, queue contracts, and workers incrementally                             |
| Research phase                 | Implement HTTP-first acquisition, extraction, snapshots, facts, and browser fallback                      |
| AI phase                       | Implement agent ports, specialized agents, prompt versions, claims, evidence verification, and embeddings |
| Email phases                   | Implement approval, sending idempotency, follow-up scheduling, and provider adapters                      |
| Analytics phase                | Implement normalized events and aggregates                                                                |

## Rejected alternatives

- **Microservices for V1:** adds deployment, tracing, consistency, and
  operational cost before independent scaling is proven necessary.
- **One generic AI service:** obscures responsibilities, evidence guarantees,
  prompts, tests, and quality metrics.
- **One shared queue:** couples unrelated rate limits, priorities, retry
  policies, and scaling profiles.
- **A queue per agent:** creates orchestration overhead without a distinct
  workload boundary.
- **Browser-first scraping:** increases latency, resource consumption, and
  failure surface for content available over HTTP.
- **A separate vector database now:** duplicates operational concerns while
  PostgreSQL already owns the relevant records and consistency boundaries.
- **LLM confidence alone:** is not calibrated evidence and cannot establish
  provenance.

## Future validation criteria

An implementation conforming to these decisions must demonstrate:

- compile-time module boundaries and no cross-module repository imports;
- versioned, Zod-validated queue payloads with no `any`;
- idempotent retry tests for each side-effecting worker;
- source-to-claim lineage tests;
- rejection of unsupported and low-confidence claims;
- HTTP-path tests before Playwright fallback tests;
- SSRF, redirect, size, timeout, and content-type protections;
- migration verification that the `vector` extension is installed;
- retrieval evaluation that measures recall and preserves evidence links.

## Primary references

- [pgvector](https://github.com/pgvector/pgvector)
- [BullMQ API documentation](https://api.docs.bullmq.io/)
- [Playwright documentation](https://playwright.dev/docs/intro)
