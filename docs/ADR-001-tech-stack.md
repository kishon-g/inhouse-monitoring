# Inhouse Monitoring — TECH_STACK.md

> Canonical technology and architecture guide for AI coding agents working on Inhouse Monitoring.
>
> **Rule:** This document is authoritative for technology choices. Do not introduce a new framework, ORM, state-management library, authentication provider, API framework, database, or infrastructure service without an explicit architecture decision.

## 1. Project Identity

**Project:** Inhouse Monitoring

**Purpose:** Production-grade authenticated CRUD web application with:

- Authentication and authorization
- Large, server-driven data tables
- Pagination, filtering, sorting, search, and bulk operations
- Rich dashboards and analytics
- File uploads and downloads
- Transactional email
- Audit logging
- Optional public/external REST APIs
- Strong automated testing
- AI-assisted, spec-driven development

**Architecture style:** Modular monolith.

Do **not** split into microservices unless there is a demonstrated operational or scaling requirement.

---

# 2. Canonical Stack

| Layer | Technology | Decision |
|---|---|---|
| Language | TypeScript | **Required** |
| Runtime | Node.js | **Required** |
| Package manager | pnpm | **Required** |
| Framework | TanStack Start | **Required** |
| Routing | TanStack Router | **Required** |
| UI | React | **Required** |
| Styling | Tailwind CSS | **Required** |
| UI components | shadcn/ui + Radix UI | **Required** |
| Server state | TanStack Query | **Required** |
| Tables | TanStack Table | **Required** |
| Virtualization | TanStack Virtual | **Required when needed** |
| Forms | React Hook Form | **Required** |
| Validation | Zod | **Required** |
| Database | PostgreSQL | **Required** |
| DB provider | Neon | **Default** |
| ORM | Drizzle ORM | **Required** |
| Authentication | Better Auth | **Required** (see `docs/AUTHENTICATION.md`) |
| File storage | Cloudflare R2 | **Default** |
| Email | Brevo | **Default** |
| Charts | Recharts | **Default** |
| API specification | TypeSpec | **For public/external REST APIs** |
| API format | OpenAPI | **Generated from TypeSpec** |
| Feature specification | OpenSpec | **Required for AI-driven feature work** |
| Unit/integration tests | Vitest | **Required** |
| E2E tests | Playwright | **Required** |
| Lint/format | Biome | **Required** |
| Error monitoring | Sentry | **Required for production** |
| Hosting | Vercel | **Default** |
| CI/CD | GitHub Actions | **Required** |

---

# 3. Architecture Overview

Inhouse Monitoring follows this high-level architecture:

```text
                         ┌──────────────────────┐
                         │      Browser         │
                         │ React + TanStack UI  │
                         └──────────┬───────────┘
                                    │
                         ┌──────────▼───────────┐
                         │   TanStack Start     │
                         │ Routes + SSR + Server │
                         │ Functions / API      │
                         └──────────┬───────────┘
                                    │
                ┌───────────────────┼───────────────────┐
                │                   │                   │
       ┌────────▼────────┐ ┌────────▼────────┐ ┌────────▼────────┐
       │ Application     │ │ Authentication  │ │ External APIs   │
       │ Services        │ │ & Authorization │ │ / Integrations  │
       └────────┬────────┘ └─────────────────┘ └─────────────────┘
                │
       ┌────────▼────────┐
       │ Repositories /  │
       │ Data Access     │
       └────────┬────────┘
                │
       ┌────────▼────────┐
       │ Neon PostgreSQL │
       └─────────────────┘

       Files ────────────────► Cloudflare R2
       Email ────────────────► Brevo
       Errors/Monitoring ────► Sentry
```

---

# 4. Framework

## TanStack Start

TanStack Start is the primary full-stack framework.

Use it for:

- SSR
- Routing
- Server functions
- Request handling
- Application rendering
- Full-stack application composition

Do not introduce Next.js into the project.

If a framework-level requirement appears that TanStack Start cannot reasonably satisfy, document the problem before considering a replacement.

## TanStack Router

Use TanStack Router for all application routing.

Use typed route parameters and typed search parameters.

URL search parameters should be preferred for state that needs to be:

- Shareable
- Bookmarkable
- Restored on refresh
- Relevant to table/dashboard navigation

Examples:

```text
/customers?page=2&pageSize=50
/customers?search=john&status=active
/orders?sort=-createdAt&status=pending
```

---

# 5. Frontend State Management

## TanStack Query

TanStack Query is the canonical server-state library.

Use it for:

- API/server-function data
- Caching
- Request deduplication
- Refetching
- Mutations
- Loading/error states
- Query invalidation

Do **not** use a global client state library for server data.

Do not add Redux, Zustand, MobX, or another global state library unless there is a documented architectural need.

### State ownership

| State | Owner |
|---|---|
| Server data | TanStack Query |
| URL/search state | TanStack Router |
| Form state | React Hook Form |
| Table state | TanStack Table + URL when appropriate |
| Local UI state | React state |
| Authentication session | Auth provider |
| Persistent business state | PostgreSQL |

---

# 6. UI

## Tailwind CSS

Use Tailwind CSS for styling.

## shadcn/ui

Use shadcn/ui as the primary component system.

Prefer existing shadcn/ui components before creating new primitives.

Use Radix UI primitives where shadcn/ui components are based on or require them.

Create reusable application components only when they represent Inhouse Monitoring-specific behavior.

---

# 7. Forms and Validation

## React Hook Form

Use React Hook Form for non-trivial forms.

## Zod

Use Zod for runtime validation.

Validation must happen on the server for all untrusted input.

Client-side validation is for UX and must never replace server validation.

Recommended pattern:

```text
User Input
    ↓
Zod validation
    ↓
Application service
    ↓
Authorization
    ↓
Repository
    ↓
PostgreSQL
```

Keep validation schemas reusable between client and server where practical.

---

# 8. Database

## PostgreSQL

PostgreSQL is the canonical relational database.

Do not use MongoDB, Firebase, DynamoDB, or another primary database unless a future architecture decision explicitly approves it.

## Neon

Neon is the default managed PostgreSQL provider.

Use:

- Connection pooling
- Separate development/staging/production environments
- Database branches where useful
- Production backups and recovery procedures

The application must not depend on Neon-specific database features unless there is a clear benefit and documented decision.

This keeps the PostgreSQL layer portable.

---

# 9. ORM and Database Access

## Drizzle ORM

Drizzle is the canonical ORM/data-access layer.

Use Drizzle for:

- Schema definitions
- Queries
- Transactions
- Relations
- Migrations

Keep database access on the server.

Never import database modules into browser/client code.

### Repository rule

Application/domain services should not spread raw SQL/Drizzle queries throughout the route layer.

Prefer:

```text
Route / Server Function
        ↓
Application Service
        ↓
Repository
        ↓
Drizzle
        ↓
PostgreSQL
```

Repositories own persistence concerns.

Services own business rules.

---

# 10. Authentication — Better Auth

Inhouse Monitoring uses **Better Auth** as its canonical authentication library.

See `docs/AUTHENTICATION.md` for the authoritative authentication specification, including:

- **Fixed two-account model:** Strictly two accounts (`SUPER_ADMIN` and `ADMIN`), manually provisioned in PostgreSQL.
- **Login-only surface:** Public sign-up is disabled on both server (`disableSignUp: true`) and UI.
- **Primary + secondary verification (2FA):** Email and password login followed by user-selected 2FA via **Email OTP** (Brevo) or **Authenticator App (TOTP)**.
- **PostgreSQL-backed persistence:** Auth tables (`user`, `session`, `account`, `verification`, `twoFactor`) managed via Drizzle ORM.

Do not introduce another authentication provider without an explicit architecture decision.

## Authorization

Authentication and authorization are separate concerns.

The server must enforce:

```text
Authentication
    ↓
User identity
    ↓
Organization / tenant scope
    ↓
Role / permission
    ↓
Resource ownership
    ↓
Business operation
```

Never trust organization IDs, user IDs, roles, or permissions supplied by the browser.

---

# 11. Multi-Tenancy

If Inhouse Monitoring becomes multi-tenant, use organization/tenant scoping.

Typical model:

```text
Organization
    ├── Members
    ├── Roles
    ├── Users
    ├── Customers
    ├── Orders
    ├── Files
    └── Audit Logs
```

Every tenant-owned database query must enforce tenant scope on the server.

Never rely on the client to select the correct tenant.

---

# 12. Large Data Tables

## TanStack Table

Use TanStack Table for table behavior.

For large datasets:

- Server-side pagination
- Server-side sorting
- Server-side filtering
- Server-side search
- URL-driven table state
- TanStack Query for fetching/caching
- TanStack Virtual when many rows are rendered locally

Example:

```text
URL
 ↓
TanStack Router search params
 ↓
TanStack Query query key
 ↓
Server Function / API
 ↓
Zod validation
 ↓
Repository
 ↓
PostgreSQL
 ↓
Paginated result
```

### Pagination

Use offset pagination for ordinary shallow navigation when appropriate.

Use cursor/keyset pagination for:

- Very large datasets
- Deep pagination
- High-volume tables
- Stable infinite scrolling

Always provide deterministic ordering with a unique tiebreaker.

Example:

```sql
ORDER BY created_at DESC, id DESC
```

### Security

Filter and sort fields must use an allowlist.

Never directly interpolate arbitrary client-provided column names into SQL.

---

# 13. Dashboard and Analytics

Use Recharts as the default charting library.

Dashboard widgets should generally have independent queries.

Example:

```text
Dashboard
├── Revenue
├── Orders
├── Customers
├── Conversion
├── Category breakdown
└── Recent activity
```

Do not fetch an enormous dashboard payload if widgets can be queried independently.

For heavy analytics:

- PostgreSQL aggregate queries
- Proper indexes
- Materialized views where useful
- Precomputed aggregates where justified

Do not introduce ClickHouse, BigQuery, or another analytics database until PostgreSQL has demonstrably become a bottleneck.

---

# 14. File Storage

## Cloudflare R2

R2 is the default object storage provider.

Do not store large file contents directly in PostgreSQL.

Store:

- File metadata
- Ownership
- Organization/tenant
- MIME type
- Size
- Storage key
- Upload status
- Timestamps

in PostgreSQL.

Store actual file bytes in R2.

Recommended flow:

```text
Browser
   ↓
Authenticated server
   ↓
Permission + file validation
   ↓
Presigned upload URL
   ↓
Browser ───────► R2
   ↓
File metadata
   ↓
PostgreSQL
```

Use private buckets by default.

Downloads should use authorization checks and short-lived signed URLs.

---

# 15. Email

## Brevo

Brevo is the default transactional email provider.

Use it for:

- Application notifications
- Invitations
- Report-ready messages
- Password reset/verification when the selected auth provider requires external email delivery
- Other transactional emails

Do not send application emails directly from arbitrary route handlers.

Prefer an email service:

```text
Application Service
      ↓
Email Service / Outbox
      ↓
Brevo
      ↓
Recipient
```

For high-volume or reliability-sensitive email, use an asynchronous outbox/queue with retries.

Authentication-provider emails should normally be handled by the selected authentication provider's supported email mechanism.

---

# 16. Audit Logging

Inhouse Monitoring must distinguish between:

### Authentication logs

Examples:

- Sign in
- Sign out
- Password reset
- Email verification
- MFA events

These are handled by the authentication system and/or auth hooks.

### Business audit logs

Store these in PostgreSQL.

Examples:

- Customer created
- Customer updated
- Order deleted
- User role changed
- File uploaded
- Report exported

Suggested fields:

```text
id
organizationId
actorId
action
resource
resourceId
metadata
ipAddress
userAgent
createdAt
```

Never store:

- Passwords
- Session tokens
- API secrets
- Access tokens
- Sensitive data unnecessarily

Audit logs should be append-only from the application's normal user workflows.

---

# 17. API Architecture

Inhouse Monitoring has two API mechanisms.

## Internal application operations

Use TanStack Start Server Functions.

Do not create REST endpoints merely to communicate between components inside the same application.

## External/public APIs

Use versioned REST APIs when external clients require them.

Example:

```text
/api/v1/customers
/api/v1/orders
/api/v1/reports
```

External APIs should have:

- Explicit request/response contracts
- Authentication
- Authorization
- Validation
- Error format
- Rate limiting where appropriate
- Versioning
- OpenAPI documentation

---

# 18. TypeSpec

## Purpose

TypeSpec is the preferred API contract language for external/public REST APIs.

Use TypeSpec when Inhouse Monitoring has:

- Mobile clients
- Third-party integrations
- Public APIs
- Multiple independent API consumers
- A requirement for formal API documentation

TypeSpec should generate OpenAPI.

Conceptually:

```text
TypeSpec
   ↓
OpenAPI
   ↓
API documentation / tooling / client generation
```

Do not introduce TypeSpec solely for internal TanStack Server Functions.

For internal operations, TypeScript + Zod is sufficient.

---

# 19. OpenSpec

OpenSpec is the preferred specification-driven development workflow for Inhouse Monitoring.

Use OpenSpec for:

- New features
- Major architectural changes
- Cross-cutting changes
- AI-assisted implementation
- Requirements and acceptance criteria
- Design decisions

Typical workflow:

```text
Requirement
    ↓
OpenSpec proposal
    ↓
Specification
    ↓
Implementation
    ↓
Tests
    ↓
Verification
    ↓
Archive
```

AI agents should read the relevant OpenSpec specifications before modifying code.

Do not implement a feature based only on a short natural-language prompt when an applicable specification exists.

---

# 20. Testing

## Vitest

Use Vitest for:

- Unit tests
- Service tests
- Repository tests where practical
- Validation tests
- Business-rule tests

## Playwright

Use Playwright for:

- Authentication flows
- Critical CRUD flows
- Permission boundaries
- File upload/download flows
- Important dashboard workflows
- End-to-end regression tests

Test authorization explicitly.

Example:

```text
Admin → can update user role
Manager → cannot update user role
User → cannot access another organization's data
```

---

# 21. Code Quality

## Biome

Use Biome for formatting and linting.

Do not add ESLint + Prettier unless a future decision requires them.

Code should pass CI before merging.

---

# 22. Error Monitoring

## Sentry

Use Sentry for production:

- Exceptions
- Server errors
- Client errors
- Performance issues
- Important transaction tracing

Never send secrets, passwords, authentication tokens, or unnecessary sensitive personal information to Sentry.

---

# 23. Deployment

## Vercel

Vercel is the default application hosting platform.

Deploy:

```text
GitHub
   ↓
Vercel
   ↓
TanStack Start
```

Use separate environments:

```text
Development
Staging / Preview
Production
```

Production infrastructure:

```text
Vercel
 ├── Inhouse Monitoring application
 │
 ├── Neon
 │    └── PostgreSQL
 │
 ├── Cloudflare R2
 │    └── Files
 │
 ├── Brevo
 │    └── Email
 │
 └── Sentry
      └── Monitoring
```

Do not run long-lived/background work inside a normal request if the workload can exceed the hosting platform's execution model.

For heavy jobs, introduce a dedicated job/worker system such as Inngest or Trigger.dev only when needed.

---

# 24. CI/CD

GitHub Actions should run at minimum:

```text
Install dependencies
      ↓
Type check
      ↓
Lint
      ↓
Unit/integration tests
      ↓
Build
      ↓
E2E tests where appropriate
```

Production deployment should only occur after required checks pass.

Database migrations must be explicit and tracked in Git.

Never modify production schema manually without recording the corresponding migration.

---

# 25. Environment Variables

Never hardcode secrets.

Examples:

```text
DATABASE_URL
BETTER_AUTH_API_KEY
BETTER_AUTH_URL
BREVO_API_KEY
R2_ACCOUNT_ID
R2_ACCESS_KEY_ID
R2_SECRET_ACCESS_KEY
R2_BUCKET_NAME
SENTRY_DSN
```

Use separate values for development, preview/staging, and production.

Validate environment variables at application startup using a typed environment configuration module.

---

# 26. Security Rules

The following rules are mandatory:

1. Never trust client authorization.
2. Validate all external input on the server.
3. Enforce tenant scope server-side.
4. Use parameterized database queries.
5. Allowlist sortable/filterable database fields.
6. Keep private storage buckets private.
7. Use short-lived signed URLs.
8. Never expose secrets to browser code.
9. Never log passwords or tokens.
10. Apply least-privilege access.
11. Rate-limit security-sensitive endpoints.
12. Use secure cookies/session mechanisms provided by the authentication system.
13. Verify webhook signatures.
14. Make webhook processing idempotent.
15. Keep dependencies updated.
16. Do not expose internal database errors directly to users.

---

# 27. Folder Structure

Preferred structure:

```text
src/
├── routes/
│   ├── __root.tsx
│   ├── _auth/
│   ├── _app/
│   │   ├── dashboard/
│   │   ├── customers/
│   │   ├── products/
│   │   ├── orders/
│   │   └── reports/
│   └── api/
│       ├── auth/
│       └── v1/
│
├── components/
│   ├── ui/
│   ├── layout/
│   ├── data-table/
│   ├── charts/
│   └── shared/
│
├── features/
│   ├── authentication/
│   ├── users/
│   ├── organizations/
│   ├── customers/
│   ├── products/
│   ├── orders/
│   ├── dashboard/
│   ├── reports/
│   ├── files/
│   └── notifications/
│
├── server/
│   ├── auth/
│   ├── db/
│   │   ├── schema/
│   │   ├── migrations/
│   │   └── index.ts
│   ├── services/
│   ├── repositories/
│   ├── permissions/
│   ├── middleware/
│   ├── audit/
│   ├── email/
│   └── analytics/
│
├── lib/
│   ├── query-client.ts
│   ├── query-keys.ts
│   ├── env.ts
│   └── utils.ts
│
├── integrations/
│   ├── auth/
│   ├── email/
│   ├── storage/
│   └── monitoring/
│
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

---

# 28. Feature Module Rules

Feature modules should contain feature-specific behavior.

Example:

```text
features/customers/
├── components/
├── schemas.ts
├── types.ts
├── query-options.ts
└── utils.ts

server/services/
└── customers/
    └── customer.service.ts

server/repositories/
└── customers/
    └── customer.repository.ts
```

Avoid putting business logic directly in route components.

Avoid giant generic utility modules.

Prefer small, explicit modules.

---

# 29. Dependency Rules

Before adding a dependency, ask:

1. Is the functionality already provided by the existing stack?
2. Is the dependency actively maintained?
3. Does it solve a real production requirement?
4. Does it introduce overlapping responsibilities?
5. Does it increase deployment/runtime complexity?
6. Can the requirement be solved with existing platform capabilities?

Do not add libraries merely because they are popular.

---

# 30. Approved Optional Infrastructure

These are allowed when a concrete requirement exists:

### Inngest / Trigger.dev

For:

- Background jobs
- Scheduled jobs
- Long-running workflows
- Retryable tasks

### Redis

Only when needed for:

- Distributed rate limiting
- Shared caching
- Queues
- Distributed locks

Do not add Redis just because the application is "production-grade".

### Advanced analytics database

Only introduce ClickHouse, BigQuery, etc. after PostgreSQL analytics performance has been measured and shown to be insufficient.

---

# 31. Architecture Principles

Inhouse Monitoring should follow these principles:

### Modular monolith first

Keep business domains modular inside one deployable application.

### Server-side security

Authorization is always enforced on the server.

### Database-first correctness

The database is the source of truth for persistent business state.

### URL-driven navigation

Important table/filter/search state should be represented in the URL.

### Server-side large-data processing

Do not load millions of rows into the browser.

### Explicit contracts

Use Zod for runtime validation and TypeSpec/OpenAPI for external API contracts.

### Asynchronous heavy work

Do not perform expensive exports, report generation, or long-running jobs inside normal request-response flows.

### Observable production systems

Use structured logging, Sentry, audit logs, and appropriate metrics.

### Minimal infrastructure

Do not introduce infrastructure before it solves a demonstrated problem.

---

# 32. AI Agent Rules

AI coding agents working on Inhouse Monitoring MUST:

1. Read this `TECH_STACK.md` before making architecture decisions, and read `docs/AUTHENTICATION.md` before modifying authentication or authorization.
2. Read relevant OpenSpec specifications before implementing features.
3. Preserve the existing stack unless an explicit architecture change is requested.
4. Prefer existing dependencies over introducing new ones.
5. Keep server-only code separate from browser code.
6. Validate all external input.
7. Enforce authorization server-side.
8. Add tests for important business logic.
9. Add/update database migrations for schema changes.
10. Never silently change authentication, database, hosting, storage, or API architecture.
11. Never expose secrets.
12. Never bypass repository/service boundaries without a clear reason.
13. Prefer small, composable modules.
14. Update relevant documentation when architecture changes.
15. If a requirement conflicts with this document, stop and identify the conflict rather than silently choosing a different technology.

---

# 33. Current Architecture Decision Summary

```text
Framework        = TanStack Start
Router           = TanStack Router
UI               = React + Tailwind + shadcn/ui
Server state     = TanStack Query
Tables           = TanStack Table + TanStack Virtual
Forms            = React Hook Form
Validation       = Zod

Database         = PostgreSQL
DB provider      = Neon
ORM              = Drizzle

Authentication   = Better Auth (see docs/AUTHENTICATION.md)
File storage     = Cloudflare R2
Email            = Brevo

Charts           = Recharts
API contract     = TypeSpec → OpenAPI
Feature specs    = OpenSpec

Testing          = Vitest + Playwright
Code quality     = Biome
Monitoring       = Sentry

Hosting          = Vercel
CI/CD            = GitHub Actions

Architecture     = Modular monolith
```

Everything above should be treated as the default Inhouse Monitoring architecture unless an explicit Architecture Decision Record (ADR) changes it. For detailed authentication, role, and 2FA rules, follow `docs/AUTHENTICATION.md`.
