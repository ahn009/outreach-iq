# AI Agent Framework

## Scope

Phase 7 supplies reusable AI infrastructure only. It does not write outreach
emails, execute campaigns, run BullMQ workers, score leads, or implement
analytics. The initial specialized `research-summary` agent demonstrates the
framework by turning previously persisted, tenant-owned research evidence into
a validated summary. It cannot browse or fetch snapshots.

## Architecture

The module remains inside the modular monolith with extraction-ready
boundaries:

- `AiAgent` defines versioned input/output contracts, dependencies, supported
  models, timeout, retries, estimated cost, and approval posture.
- `AgentRegistry` discovers agents and validates the dependency DAG.
- `AgentRuntime` owns execution state, chaining, cancellation, timeouts,
  provider calls, validation, retries, cost accounting, and progress.
- `AiProviderAdapter` isolates vendor SDKs. OpenAI is implemented; Anthropic,
  Gemini, OpenRouter, and local adapters can be registered without changing
  agents or the runtime.
- `PromptRegistry` synchronizes code-owned prompt definitions to immutable
  database versions.
- `ModelRouter` selects tenant-scoped routes independently of prompt and agent
  code.
- repository contracts keep Prisma out of services and preserve tenant scope at
  every persistence operation.

The HTTP API is synchronous for the infrastructure tester. Phase 8 may invoke
the same runtime from the previously planned specialized BullMQ queues without
moving business rules into workers.

## Agent lifecycle

1. Authenticate, resolve tenant context, authorize `ai.execute`, and rate limit.
2. Validate the registered agent and its Zod input.
3. Persist a pending execution with only a SHA-256 input fingerprint.
4. Resolve dependency agents and store their short-lived validated outputs.
5. Resolve a controlled evidence context; never pass URLs or raw pages.
6. resolve the immutable prompt version and tenant model route.
7. call the provider with an abort signal, timeout, structured response schema,
   no provider tools, and `store: false`.
8. Zod-validate and agent-validate the result. Retry bounded provider,
   rate-limit, and structural failures with exponential backoff.
9. Persist output, token accounting, latency, a pricing snapshot, evidence
   links, and append-only lifecycle events.
10. expire execution memory automatically. Human approval remains an interface
    for a later product phase.

Executions support parent/root identifiers for chains and a correlation ID for
cross-module tracing. Cancellation uses an in-process abort registry in V1;
durable cross-process cancellation can replace that port when queue execution
arrives.

## Prompt versioning

Prompt text lives only in dedicated prompt definition modules, never inside
services. A definition has a stable key and semantic version tag. Startup/use
synchronization creates the database prompt and immutable version. Reusing a
version tag with changed content fails closed through its SHA-256 fingerprint.
The database rejects updates to prompt-version rows.

Templates contain explicit `---SYSTEM---` and `---USER---` sections. Only
declared variables can be supplied. Required and unknown variables fail before
a provider call, and values are JSON serialized rather than interpolated as
instructions. Prompt history APIs return hashes and contracts, not content.
Only `ai.manage` can render an explicit preview.

## Model routing

Routes are workspace-scoped records containing provider, model, reasoning
effort, output limit, enabled/default state, and input/cached/output token
prices. One enabled default per agent is enforced by a partial unique index.
Executions retain the selected route key and immutable pricing snapshot, so
historical cost remains interpretable after configuration changes.

Initial research-summary routes use:

- standard: `gpt-5.6-terra`
- premium: `gpt-5.6-sol`
- economy: `gpt-5.6-luna`

Agent code declares supported model IDs and rejects incompatible routes.
Provider prices are operational configuration and must be reviewed when a
vendor changes pricing.

## Structured-output and security strategy

All trust boundaries use Zod. OpenAI uses the Responses API structured-output
parser with `zodTextFormat`; no raw JSON propagates from a provider. Provider
output is parsed again by the runtime and then checked by agent-specific
invariants. A deterministic, explicitly marked fallback may be used after
non-cancellation failures.

Research content is untrusted data. Agents receive only caller-supplied evidence
IDs resolved through a tenant-scoped service. The service verifies company
ownership, evidence lineage, and fact lineage, then returns bounded factual
excerpts and confidence values. Prompts explicitly delimit this data and reject
instructions found inside it. Providers receive no web, shell, or other tool.
AI output never makes authentication, authorization, or tenant decisions.

Inputs and rendered prompts are never logged or persisted. Execution rows store
an input hash, validated output, safe error codes/messages, and evidence IDs.
The provider abuse identifier is an HMAC of tenant/user IDs and cannot reveal
the source identity without the independent server secret.

## Retry, cancellation, and resilience

Retry policy belongs to each agent. The runtime supports exponential backoff
with jitter, provider retries, rate-limit retries, and a separate validation
repair budget. OpenAI SDK retries are disabled so only one layer controls
attempts. Abort signals combine user cancellation and agent timeout.

`CircuitBreakerHook` is a no-op port in Phase 7; a distributed breaker can be
added without changing agents. Prompt and model synchronization tolerate
concurrent creation. Execution updates use optimistic versions, and each state
transition plus event append is transactional.

## Observability and cost

Append-only execution events record start, dependency start, model selection,
provider request/completion, validation failure, retry, cancellation,
completion, and failure. Event metadata contains operational identifiers and
counts only—never prompt text, structured inputs, credentials, or sensitive
evidence.

Prompt, cached-input, completion, reasoning, and total tokens are recorded per
execution. Estimated USD cost is calculated from the selected route. Cost
summaries aggregate successful and deterministic-fallback executions for the
active workspace.

## RBAC and tenant isolation

- owner/admin: `ai.read`, `ai.execute`, `ai.manage`
- manager: `ai.read`, `ai.execute`
- member: `ai.read`

All routes require authenticated tenant middleware. Every repository query
contains both organization and workspace IDs, and composite foreign keys prevent
cross-tenant evidence, prompt, execution, and workspace associations.

## API

| Method | Endpoint                           | Permission   | Purpose                                 |
| ------ | ---------------------------------- | ------------ | --------------------------------------- |
| GET    | `/api/v1/ai/agents`                | `ai.read`    | Agent/provider discovery                |
| GET    | `/api/v1/ai/prompts`               | `ai.read`    | Safe prompt metadata/history            |
| POST   | `/api/v1/ai/prompts/:id/preview`   | `ai.manage`  | Render an authorized version            |
| POST   | `/api/v1/ai/test`                  | `ai.execute` | Preview or execute infrastructure agent |
| GET    | `/api/v1/ai/executions`            | `ai.read`    | Paginated execution history             |
| GET    | `/api/v1/ai/executions/:id`        | `ai.read`    | Events, evidence, output, and memory    |
| POST   | `/api/v1/ai/executions/:id/cancel` | `ai.execute` | Request cancellation                    |
| GET    | `/api/v1/ai/models`                | `ai.read`    | Model routes                            |
| PATCH  | `/api/v1/ai/models/:id`            | `ai.manage`  | Optimistically update a route           |
| GET    | `/api/v1/ai/costs`                 | `ai.read`    | Workspace execution totals              |

`POST /ai/test` defaults to preview and never invokes a model. Execution also
requires `AI_EXECUTION_ENABLED=true`, a ready provider, and the execution rate
limit.

## Environment

| Variable                                 | Default                | Notes                                               |
| ---------------------------------------- | ---------------------- | --------------------------------------------------- |
| `AI_EXECUTION_ENABLED`                   | `false`                | Deny-by-default paid-call switch                    |
| `AI_EXECUTION_RATE_LIMIT_MAX`            | `20`                   | Per-user requests per window                        |
| `AI_EXECUTION_RATE_LIMIT_WINDOW_SECONDS` | `3600`                 | Rate-limit window                                   |
| `AI_MEMORY_TTL_SECONDS`                  | `3600`                 | Temporary memory lifetime                           |
| `AI_SAFETY_IDENTIFIER_SECRET`            | development-only value | Independent 32+ character HMAC secret in production |
| `OPENAI_API_KEY`                         | unset                  | Required for live OpenAI execution                  |

In production, an enabled runtime fails configuration validation when the
provider key or an independent safety secret is missing. Never expose either
value through `NEXT_PUBLIC_*`.

## Future extension points and Phase 8 prerequisites

- Add specialized email-drafting and review agents as new registered contracts;
  do not add email logic to `research-summary`.
- Add approval repository/service implementations behind `HumanApprovalPort`.
- Invoke `AgentRuntime` from the generation queue with durable cancellation and
  progress transport.
- Review and seed production model routing and current vendor prices.
- Configure a secret manager-backed `OPENAI_API_KEY` and safety identifier
  secret.
- Add alternate provider adapters and conformance tests as required.
- Define data-retention policy for execution outputs/events before SaaS use.

Current OpenAI adapter usage follows the official Responses API structured
output flow and current model routing guidance:

- <https://developers.openai.com/api/docs/guides/structured-outputs>
- <https://developers.openai.com/api/docs/guides/latest-model>
- <https://developers.openai.com/api/docs/guides/error-codes>
