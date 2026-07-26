# Lead Management Foundation

Phase 5 provides OutreachIQ's tenant-scoped CRM directory and synchronous
import pipeline. It contains no AI, research, BullMQ workers, campaigns,
enrichment, analytics, or email delivery.

## Architecture

The modular monolith keeps these boundaries:

- `packages/database/src/domain` owns framework-independent Zod contracts.
- `packages/database/src/repositories/lead-contracts.ts` defines persistence
  ports; application services never receive a Prisma client.
- `packages/database/src/repositories/prisma` implements those ports.
- `apps/api/src/modules/leads/import` owns readers, mapping, validation,
  duplicate evidence, preview, and commit orchestration.
- `apps/api/src/modules/leads` owns tenant services, audit integration,
  controllers, schemas, and protected routes.
- `apps/web/src/app/(app)` consumes only REST contracts.

These contracts allow later extraction into services without introducing
distributed-system complexity in V1.

## Data model

```text
Organization 1 ── * Workspace
                     ├── * Company ── * Contact
                     │      ├── * CompanyTag * ── Tag
                     │      ├── * CompanyCustomValue * ── CustomField
                     │      └── * LeadNote
                     ├── * Contact
                     │      ├── * ContactTag * ── Tag
                     │      ├── * ContactCustomValue * ── CustomField
                     │      └── * LeadNote
                     ├── * LeadList ── * LeadListMember ── Company | Contact
                     ├── * ColumnMapping
                     ├── * DuplicateRuleSet
                     └── * ImportJob
                              ├── * ImportRow
                              └── * ImportError
```

Every workspace record stores `organization_id` and `workspace_id`. Composite
foreign keys prevent cross-tenant company, contact, tag, list, custom-value,
note, and import references. Repository methods also require `TenantScope` and
apply it to every read or mutation.

Companies and contacts have UUID keys, timestamps, positive optimistic
`version` values, and soft deletion. Dependent joins cascade. A contact may
exist without a company; a populated `company_id` must reference a company in
the same tenant. PostgreSQL check constraints require polymorphic list members
and notes to reference exactly one target matching their entity type.

Custom values are JSON scalars validated against the field definition. This
avoids sparse type columns while retaining one value per field and lead.

## Import pipeline

```text
Read → inspect headers → map → normalize and validate
     → detect duplicates → persist preview → explicit commit → report
```

CSV uses a streaming parser and rejects invalid UTF-8. XLSX reading is
values-only; formulas are never evaluated. Route-scoped multipart handling has
explicit file, field, part, byte, column (200), and row (25,000) limits.

`ImportRow` durably stores the source row number, original values, normalized
company/contact data, validation issues, duplicate evidence, status, and final
imported IDs. `ImportError` stores every rejected row and resolution status.
Valid rows commit in bounded transactions. If a batch fails, each row is
retried in an isolated transaction so unrelated rows can finish, and the job
becomes `completed_with_errors`.

V1 execution is synchronous. A later BullMQ worker can invoke the same
application service without changing parsing or persistence contracts.

## Validation

- CSV must be valid UTF-8.
- Headers must be non-empty and case-insensitively unique.
- Mapped source headers must exist and a target may be mapped only once.
- At least one company or contact target is required.
- `company.name` is required with company data.
- `contact.firstName` is required with contact data.
- Email uses Zod validation and lowercase normalization.
- Website/LinkedIn values must be HTTP(S); an omitted HTTPS scheme is added.
- Country must be ISO 3166-1 alpha-2 and is stored uppercase.
- Phone is validated and normalized to E.164.
- Employee count is a non-negative integer.
- Timezone uses the IANA registry.
- Contact status is `active`, `inactive`, `invalid`, or `do_not_contact`.

Invalid rows are never silently discarded. Each issue retains a code, field,
and human-readable message.

## Duplicate detection

Detection is advisory and never automatically merges. Workspace rule sets
configure fields, exact/fuzzy mode, weights, and thresholds.

Company evidence uses domain, LinkedIn URL, phone, and fuzzy normalized name.
Contact evidence uses email, LinkedIn URL, and phone. A recommendation retains
the candidate ID/type, overall confidence, each matching field, both compared
values, and the field score. This is the contract for a future human merge
screen.

## Column mapping

Mappings are reusable workspace records keyed by name and source type:

```json
{
  "Business Name": "company.name",
  "Owner Email": "contact.email",
  "Website": "company.website"
}
```

CSV, XLSX, and Google Sheets share the same validated target vocabulary.

## Google Sheets

`GoogleSheetsReader` and `GoogleSheetsCredentialProvider` are ports. The HTTP
adapter lists worksheets, reads an explicitly selected worksheet in bounded A1
row ranges, requests formatted read-only values, escapes worksheet names, and
uses a 15-second timeout.

`GOOGLE_SHEETS_ACCESS_TOKEN` is an optional development provider. Production
must replace it with encrypted per-user OAuth credential and refresh-token
storage. Scheduling and incremental synchronization are future-ready but not
implemented.

## Search and indexes

Repositories provide search, whitelisted sorting, pagination (maximum 100),
and tag/company/list/status/industry/country filters. The migration enables
`pg_trgm`, creates name trigram indexes, full-text GIN expression indexes for
common company/contact fields, tenant-leading duplicate indexes, and partial
unique indexes that allow reuse after soft deletion.

## API

All endpoints are under `/api/v1`, require authenticated tenant context, and
enforce `leads.read`, `leads.manage`, `imports.manage`, or
`custom_fields.manage`.

| Method             | Path                                   | Purpose                     |
| ------------------ | -------------------------------------- | --------------------------- |
| `GET/POST`         | `/companies`                           | Search/list or create       |
| `GET/PATCH/DELETE` | `/companies/:id`                       | Detail, update, soft-delete |
| `GET/POST`         | `/contacts`                            | Search/list or create       |
| `GET/PATCH/DELETE` | `/contacts/:id`                        | Detail, update, soft-delete |
| `GET/POST`         | `/tags`                                | Workspace tags              |
| `GET/POST`         | `/lists`                               | Lead lists                  |
| `POST`             | `/lists/:id/members`                   | Add a company/contact       |
| `GET/POST`         | `/notes`                               | Lead notes                  |
| `GET/POST`         | `/custom-fields`                       | Field definitions           |
| `PUT`              | `/custom-fields/:id/value`             | Set a typed value           |
| `POST`             | `/imports/inspect/csv`                 | Inspect CSV headers         |
| `POST`             | `/imports/inspect/xlsx`                | Inspect XLSX headers        |
| `POST`             | `/imports/csv`                         | Create CSV preview          |
| `POST`             | `/imports/xlsx`                        | Create XLSX preview         |
| `POST`             | `/imports/google-sheet`                | Create Sheets preview       |
| `GET`              | `/imports/google-sheet/:id/worksheets` | Select worksheet            |
| `GET`              | `/imports`                             | Paginated history           |
| `GET`              | `/imports/:id`                         | Import report               |
| `GET`              | `/imports/:id/preview`                 | Staged rows                 |
| `POST`             | `/imports/:id/commit`                  | Commit valid rows           |
| `GET/POST`         | `/column-mappings`                     | Reusable mappings           |

Lists use `{ data: [], meta: { page, pageSize, total, totalPages } }`. Details
and mutations use `{ data: ... }`; errors retain the standard envelope.

## Audit

Company/contact creates, updates, deletes; import preview/completion; and
custom-field definition/value changes store actor, tenant, request/correlation
IDs, client metadata, target entity, and event metadata. A future merge endpoint
must audit its action before it is introduced.

## Operations

Development:

```bash
npm run infra:up
npm run db:migrate:dev
npm run db:seed
```

Production:

```bash
npm ci
npm run db:migrate:deploy
npm run build
```

| Variable                     | Required | Purpose                          |
| ---------------------------- | -------- | -------------------------------- |
| `LEAD_IMPORT_MAX_FILE_BYTES` | No       | Upload limit; default `10485760` |
| `GOOGLE_SHEETS_ACCESS_TOKEN` | No       | Development read credential      |

Migration execution needs permission to create `pg_trgm`. pgvector remains
enabled by Phase 3; this phase creates no embedding table.

## Future enrichment

Phase 6 should reference immutable company/contact IDs through these repository
ports. Research claims, evidence, embeddings, generated messages, queues, and
campaign membership belong in separate modules and tables, not as columns
added to the directory.
