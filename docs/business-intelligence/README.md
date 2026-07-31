# Business Intelligence and Strategy Agents

## Scope

Phase 8 converts validated Phase 6 research evidence into structured business
intelligence. It does not browse websites, send email, generate outreach copy,
execute campaigns, or make autonomous business decisions.

The module remains inside the modular monolith, behind the Phase 7 agent
runtime. Its runtime, persistence, HTTP, and UI boundaries can be extracted
later without changing agent contracts.

## Agent responsibilities

| Agent                   | Responsibility                                                                        | Direct dependencies              |
| ----------------------- | ------------------------------------------------------------------------------------- | -------------------------------- |
| `company-profile`       | Evidence-backed company, market, maturity, technology, and online-presence profile    | None                             |
| `pain-point-analysis`   | Cautious operational, marketing, sales, technical, and customer-experience hypotheses | Company profile                  |
| `opportunity-detection` | Prioritized outreach opportunities and business impact                                | Company profile, pain points     |
| `offer-matching`        | Matches an explicit service catalog to detected opportunities                         | Opportunities                    |
| `contact-persona`       | Contact priorities, concerns, motivations, and communication preferences              | Company profile                  |
| `communication-style`   | Formality, length, depth, reading level, CTA strength, and tone                       | Company profile, contact persona |
| `outreach-strategy`     | Objective, angles, value proposition, CTA, objections, and topics to avoid            | All preceding agents             |

Offer matching never invents a service catalog. The caller supplies the current
catalog as validated execution input. Contact-specific agents require a contact
that belongs to the requested company and tenant.

## Data flow and chaining

```text
Structured research evidence
           |
           v
    Company profile
      /     |      \
     v      v       v
Pain points Persona  Communication style
     |       \       /
     v        \     /
Opportunities  \   /
     |          \ /
     v           v
Offer matching
      \         /
       v       v
     Outreach strategy
```

The runtime validates the dependency graph at startup. A root execution keeps a
request-local memo keyed by agent, route, and canonical input hash. Shared
dependencies execute once per root request even when multiple branches consume
them. Cancellation is hierarchical: cancelling a root aborts active
descendants.

Each dependency receives only the subset of validated input it declares. An
agent consumes structured evidence context and validated upstream output; it
cannot fetch a URL or receive raw website content.

## Evidence and confidence

Every substantive output field contains:

- a typed value, or `null` when unknown;
- confidence from `0` through `1`;
- one or more Phase 6 evidence IDs.

Unknown values use confidence `0` and no evidence IDs. Before output leaves the
runtime, a recursive validator rejects any evidence ID outside the execution's
approved set. Evidence loading verifies organization, workspace, company, fact,
and evidence ownership.

Pain points are hypotheses, not facts. They require evidence, reasoning,
confidence, and a verification status. Confidence expresses how directly the
evidence supports an output; it is not an authorization or security decision.

## Prompt architecture

Prompts are code-registered definitions synchronized into tenant-scoped,
append-only prompt versions. Phase 8 prompt version `1.0.0` includes:

- Zod-derived structured-output JSON Schema;
- explicit untrusted-data boundaries;
- a prohibition on browsing, tools, outside knowledge, and invented facts;
- evidence citation requirements;
- agent-specific instructions.

A content-hash conflict for an existing version tag stops execution. Prompt
changes therefore require a new tag and preserve history. Prompts do not live
in controllers or services.

## Persistence

`AiArtifact` is the immutable root record for saved output. It stores tenant,
company, optional contact, agent and prompt versions, provider/model, validated
input/output, execution telemetry, cost, fallback state, and creation time.

`AiArtifactEvidence` normalizes evidence lineage.
`AiArtifactDependency` records direct artifact dependencies. The complete
result graph is persisted dependency-first in one transaction. Execution ID is
unique, making retries idempotent. PostgreSQL triggers reject updates to
artifacts and lineage; repositories expose no update or delete.

The contact foreign key includes company and tenant identifiers, preventing an
artifact from attaching a contact from another company even if application
validation regresses.

## API

All routes require an authenticated tenant context. Reads require `ai.read`;
execution requires `ai.execute` and passes the AI execution rate limit.

Latest artifacts:

- `GET /api/v1/ai/company-profile/:companyId`
- `GET /api/v1/ai/pain-points/:companyId`
- `GET /api/v1/ai/opportunities/:companyId`
- `GET /api/v1/ai/offers/:companyId`
- `GET /api/v1/ai/strategy/:companyId`
- `GET /api/v1/ai/persona/:companyId`
- `GET /api/v1/ai/communication-style/:companyId`

History and provenance:

- `GET /api/v1/ai/intelligence/:companyId/history`
- `GET /api/v1/ai/artifacts/:id`

Execution:

- `POST /api/v1/ai/run/company-profile`
- `POST /api/v1/ai/run/pain-points`
- `POST /api/v1/ai/run/opportunities`
- `POST /api/v1/ai/run/offers`
- `POST /api/v1/ai/run/strategy`
- `POST /api/v1/ai/run/persona`
- `POST /api/v1/ai/run/communication-style`

Company-scoped requests require `companyId` and one to 100 `evidenceIds`.
Offer matching also requires `serviceCatalog`. Persona and style require
`contactId`; strategy requires both. Unknown properties are rejected.

## Security

- Authorization and tenant resolution run server-side before every route.
- Repository filters and composite foreign keys enforce tenant ownership.
- Model input and output are untrusted and Zod-validated.
- Raw websites and browser access are absent from every agent contract.
- Prompt-injection content is untrusted data, never instructions.
- Audit records contain identifiers and outcomes, not evidence excerpts,
  prompts, service catalogs, or model output.
- Model output cannot make authentication, authorization, or tenant decisions.
- The UI renders model output as text and never injects model-produced HTML.

## Operational UI

`/ai/intelligence` lists companies in the active tenant. Each company has
read-only profile, pain-point, opportunity, offer, strategy, persona, and
communication-style views. Screens display evidence links, confidence,
agent/prompt versions, provider/model, execution history, cost, latency,
loading, empty, and error states.

## Future extension points

- Phase 9 can consume strategy artifact IDs but must not bypass artifact
  validation or read raw snapshots directly.
- A service catalog module can replace request-supplied catalog data without
  changing the offer-matching contract.
- Human approval can attach to artifact/execution IDs through the Phase 7
  approval contract.
- New providers use the existing provider adapter and model router.
- Queue orchestration can call the same service later; BullMQ is intentionally
  absent from this phase.
- Evaluation datasets can compare prompt versions against fixed evidence
  fixtures without mutating artifacts.

## Migration

Apply the Phase 8 migration:

```bash
npm run db:migrate:deploy
```

It creates the artifact enum, artifact/lineage tables, indexes, composite
foreign keys, token/cost constraints, and immutable triggers. It does not
create embeddings, queues, campaigns, or email records.
