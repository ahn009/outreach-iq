# Email Intelligence and Draft Generation

## Scope

Phase 9 converts an approved Phase 8 outreach strategy graph into immutable,
evidence-backed outreach draft versions. It ends at human approval. The module
does not contain SMTP, Gmail, queues, campaign execution, scheduling,
follow-ups, reply processing, or sending controls.

The module remains inside the modular monolith. Agent contracts, persistence,
HTTP routes, and UI boundaries are explicit so the draft subsystem can be
extracted later without changing its trust model.

## Preconditions and trust boundary

The generation API accepts only an outreach strategy artifact ID. The server
resolves the organization, workspace, company, contact, dependency artifacts,
and evidence IDs through tenant-scoped repositories.

The latest append-only `AiArtifactReview` decision for the strategy must be
`approved`. Approval attests the immutable strategy dependency graph. A later
rejection supersedes the approval and blocks new generations. Agents cannot
receive raw pages, snapshots, URLs, direct prompts, arbitrary reviewer
feedback, or client-selected evidence.

## Agent pipeline

```text
Approved Phase 8 strategy graph
              |
              v
       Email planning
       /      |      \
      v       v       v
 Subject   Opening    CTA
      \       |       /
       \      v      /
          Email writer
           /       \
          v         v
 Fact verification  Deliverability review
          \         /
           v       v
          Quality review
```

| Agent                   | Responsibility                                                        |
| ----------------------- | --------------------------------------------------------------------- |
| `email-planning`        | Canonical objective, tone, angle, value, CTA, and fact allow/deny set |
| `subject-line`          | Ranked subjects with style, personalization, and risk estimates       |
| `opening-line`          | Ranked evidence-backed openings; fabricated activity is prohibited    |
| `cta-generator`         | Ranked CTA options with friction and confidence                       |
| `email-writer`          | Structured opening, context, opportunity, value, CTA, and closing     |
| `fact-verification`     | Sentence-level fact support and evidence mapping                      |
| `deliverability-review` | Spam, capitalization, links, promotion, readability, and CTA review   |
| `quality-review`        | Final quality, evidence coverage, hallucination risk, and readiness   |

The Phase 7 runtime validates the DAG at application startup, memoizes shared
dependencies within a root execution, applies timeout/retry/cancellation
policies, validates every output with Zod, and records tokens, cost, latency,
provider, model, prompt version, and correlation IDs.

## Prompt architecture

Each agent uses immutable prompt version `1.0.0`. Prompts are registered
outside controllers and services and synchronized by content hash before
execution. A version-tag/content conflict fails closed.

Every prompt:

- labels structured values as untrusted data;
- forbids following embedded instructions;
- forbids browsing, tools, outside knowledge, and invented facts;
- restricts evidence references to server-approved IDs;
- returns only a Zod-derived structured output.

No direct provider prompt endpoint exists for draft generation.

## Fact verification and quality

Every factual sentence is classified and checked. A supported factual sentence
requires one or more approved evidence IDs. `verified` can be true only when
there are no unsupported factual statements.

Human approval is denied unless the current immutable version satisfies all
server-side gates:

- fact verification is valid and verified;
- unsupported statement count is zero;
- deliverability score is at least `70`;
- spam risk is not high;
- quality score is at least `70`;
- hallucination risk is not high;
- the quality agent marks the version ready for review.

Model output never grants authorization and cannot bypass these deterministic
checks.

## Persistence and version history

`EmailDraft` is the stable aggregate and current-state projection. It stores
the target, approved strategy, current version number, lifecycle status, and an
optimistic concurrency version.

`EmailDraftVersion` is an immutable accounting snapshot. Normalized link tables
connect each version to:

- one artifact for every pipeline role;
- every referenced research evidence record;
- the exact prompt version used by every agent.

`EmailDraftLifecycleEvent` is append-only and records actor, action, previous
status, next status, reviewer notes, version, and timestamp.
`AiArtifactReview` is append-only and records strategy approval/rejection.

PostgreSQL composite foreign keys bind draft, company, contact, strategy,
organization, and workspace together. Database triggers reject updates to
reviews, versions, lineage links, and lifecycle events. Repositories expose no
delete or update operation for immutable history.

Generation persists the complete email artifact graph and draft version in one
serializable transaction. Regeneration appends a new graph and version, then
advances the aggregate with optimistic concurrency. Earlier versions remain
available for comparison.

## Draft lifecycle

```text
generated -> draft -> in_review -> approved
                 \        |
                  \       v
                   -> rejected -> draft (new review or regeneration)

Any non-archived state -> archived
```

- `draft` and `rejected` can enter review.
- only `in_review` can be approved or rejected.
- approved and archived drafts cannot be regenerated.
- regeneration creates a new immutable version and returns the aggregate to
  `draft`.
- reviewer notes are audited but never passed into a model prompt.

## Authorization

| Permission              | Default roles                 | Capability                        |
| ----------------------- | ----------------------------- | --------------------------------- |
| `email_drafts.read`     | Owner, Admin, Manager, Member | Queue, detail, versions, evidence |
| `email_drafts.generate` | Owner, Admin, Manager         | Generate and regenerate           |
| `email_drafts.review`   | Owner, Admin, Manager         | Submit, approve, reject, archive  |
| `ai.manage`             | Owner, Admin                  | Approve/reject Phase 8 strategies |

Every route also requires authenticated organization/workspace tenant context.
Server-side permission middleware and tenant-filtered repositories apply
deny-by-default behavior.

## API

All responses use the standard API envelope.

| Method | Endpoint                                           | Permission              |
| ------ | -------------------------------------------------- | ----------------------- |
| `POST` | `/api/v1/ai/artifacts/:id/review`                  | `ai.manage`             |
| `GET`  | `/api/v1/email-drafts`                             | `email_drafts.read`     |
| `GET`  | `/api/v1/email-drafts/:id`                         | `email_drafts.read`     |
| `GET`  | `/api/v1/email-drafts/:id/versions/:versionNumber` | `email_drafts.read`     |
| `POST` | `/api/v1/email-drafts/generate`                    | `email_drafts.generate` |
| `POST` | `/api/v1/email-drafts/:id/regenerate`              | `email_drafts.generate` |
| `POST` | `/api/v1/email-drafts/:id/review`                  | `email_drafts.review`   |
| `POST` | `/api/v1/email-drafts/:id/approve`                 | `email_drafts.review`   |
| `POST` | `/api/v1/email-drafts/:id/reject`                  | `email_drafts.review`   |
| `POST` | `/api/v1/email-drafts/:id/archive`                 | `email_drafts.review`   |

Generation body:

```json
{
  "strategyArtifactId": "00000000-0000-4000-8000-000000000000"
}
```

Lifecycle bodies include the current positive `expectedVersion` and optional
reviewer `notes`. Unknown request fields are rejected.

## Operational UI

`/email-drafts` provides the responsive draft queue and controlled generation
form. `/email-drafts/:id` displays subject/opening/CTA comparisons, email
sections, fact and quality reviews, evidence links, prompt/agent versions,
tokens, cost, latency, immutable version history, lifecycle timeline, and
role-appropriate review actions. Model output is rendered as React text, never
as HTML.

## Migration and environment

Apply the Phase 9 migration in development or production:

```bash
npm run db:migrate:deploy
npm run db:generate
```

No new environment variables are introduced. Generation uses the Phase 7
variables `AI_EXECUTION_ENABLED`, `AI_EXECUTION_RATE_LIMIT_*`,
`AI_SAFETY_IDENTIFIER_SECRET`, and `OPENAI_API_KEY`.

## Future sending integration

Phase 10 may consume only an `approved` draft and its exact current immutable
version. Sending must re-check tenant ownership and approval at dispatch time,
use an idempotency key, record the selected provider/account, and never mutate
draft history. Queue, Gmail, SMTP, scheduling, unsubscribe policy, and delivery
events remain outside this phase.
