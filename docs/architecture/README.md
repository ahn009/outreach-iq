# Architecture

Architecture documents are living decision records. A document may define
future boundaries before its implementation phase, but it must clearly
distinguish current behavior from planned behavior.

| Document                                         | Status                          | Purpose                                                                    |
| ------------------------------------------------ | ------------------------------- | -------------------------------------------------------------------------- |
| [Phase 1 foundation](phase-1-foundation.md)      | Implemented                     | Runtime, tooling, application, and infrastructure baseline                 |
| [Phase 2 readiness](phase-2-readiness.md)        | Accepted; partially implemented | Agent, queue, evidence, research, vector, and modular-monolith boundaries  |
| [Database foundation](../database/README.md)     | Implemented                     | Foundational schema, migrations, repositories, transactions, and pgvector  |
| [Authentication](../authentication/README.md)    | Implemented                     | Identity, credentials, sessions, RBAC, tenant context, and RLS preparation |
| [Research infrastructure](../research/README.md) | Implemented                     | Safe public collection, immutable snapshots, provenance, and evidence      |

The technical PDF remains the product specification. These documents clarify
implementation decisions where the PDF offers multiple choices or where a
current security, maintainability, or operational concern requires refinement.
