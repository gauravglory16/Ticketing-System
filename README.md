# ITSM Visor

A multi-tenant IT Service Management platform, built toward the brief in
`MASTER_PROMPT.md`. This README is the single source of truth for what is
**actually implemented and verified** versus what remains — per the brief's
own instruction, nothing here is marked done unless it has been built and
tested against a real database and a real running server.


## What works today (v0.2)

A working multi-tenant incident desk, verified by 38 automated tests that run against the real server and database:

- **Sign-in** with per-organisation accounts, deactivation blocks login, audit log of successes and failures.
- **Dashboard** (`/dashboard`, staff only): open / unassigned / critical / overdue counts, SLA compliance, average first-response and resolution time, 14-day created-vs-resolved trend, open by priority, by category, agent workload, recent activity. All computed from the database for the signed-in tenant only.
- **Ticket queue** with saved views (All open, My tickets, Unassigned, Critical, Overdue, Waiting on customer, Resolved) with live counts, search by number or subject, and a resolution-due countdown.
- **SLA targets** set from priority when a ticket is created (P1 15 min / 4 h, P2 1 h / 8 h, P3 4 h / 24 h, P4 8 h / 72 h). *Limitation:* targets run on a 24x7 clock; business-hours calendars and pause-on-waiting are not implemented.
- **Incident lifecycle** with enforced status transitions, calculated priority, internal notes vs public replies, resolution notes required.
- **User administration** (`/admin/users`): create users, change roles, activate/deactivate. Admin role can only be granted by an admin; you can't change your own role or active state.
- **Email-to-ticket** webhook (`POST /api/inbound/email`): see below.

### Email-to-ticket

Set `INBOUND_EMAIL_SECRET` (the endpoint is disabled without it) and point your mail provider's inbound-parse feature (Postmark, Mailgun, SendGrid, SES + Lambda) at the URL, sending the shared secret in the `x-inbound-secret` header with JSON `{ "tenantSlug", "from", "subject", "text" }`.

- Known, active sender: a new ticket is created (source EMAIL, medium/medium until an agent triages). If the subject contains an existing ticket number the sender raised (e.g. `Re: [INC-000012] ...`) the message is added as a reply instead.
- Unknown sender: rejected with HTTP 202 and logged. Nobody is auto-created.
- **Not built:** polling a mailbox directly (IMAP/Graph), attachments, outbound notification emails, HTML-to-text cleanup, quoted-reply stripping. You still need the mail-provider side configured; this repo only provides the receiving endpoint.

### Still not built

Service catalogue, change and problem management, knowledge base, CMDB, attachments, outbound notifications, MFA/SSO, password reset, rate limiting. See the roadmap below. The interactive HTML demo shows these screens as design previews only.

## What's actually implemented (Phases 1-3)

Everything below runs against a real PostgreSQL database with real
authentication — none of it is mocked, and all of it is covered by the
automated tests in `src/test/` (24 tests, all passing against both the dev
server and a production build).

- **Multi-tenant data model** — Postgres schema (`src/db/schema.ts`,
  Drizzle ORM) covering tenants, users, roles, departments, assignment
  groups, categories, the configurable impact/urgency priority matrix,
  incidents, comments, ticket history, and an audit log.
- **Authentication & RBAC** — email+password login (bcrypt-hashed, scoped
  per tenant+organisation slug), JWT sessions, and a 12-role permission
  system (`src/lib/permissions.ts`) matching the brief's role list.
  Permissions are enforced **server-side on every API route**, not just
  hidden in the UI.
- **Tenant isolation** — every database query is scoped by the tenant ID
  from the authenticated session, never from client input. Verified by
  tests that actively try to read/write another tenant's ticket by ID and
  confirm it 404s.
- **Incident management vertical slice**:
  - Auto-generated ticket numbers (`INC-000001`), safe under concurrent
    creation (see "A real bug this caught" below).
  - Impact × Urgency → Priority, calculated server-side from a
    tenant-configurable matrix (seeded with the brief's documented
    defaults).
  - Controlled status transitions (New → Assigned → In Progress →
    Pending/Waiting for Customer → Resolved → Closed), enforced
    server-side — invalid jumps are rejected, and a ticket cannot be
    marked Resolved without resolution category + notes.
  - Assignment, public comments, internal notes (hidden from end users),
    full chronological activity history, reopen handling.
- **Minimal working UI** — real login page, ticket queue (role-scoped —
  agents see everything in their tenant, end users see only their own),
  new-incident form, and a ticket workspace (conversation, internal notes,
  status/priority/assignee controls, activity history). No placeholder
  buttons or fake data — everything reads and writes through the same API
  the tests exercise.

### A real bug this caught

The automated concurrency test (`src/test/concurrency.test.ts`) fired 15
simultaneous ticket-creation requests and found that only 8 succeeded — a
genuine bug in the ticket-numbering retry logic (it was checking the error
code on the wrong property after Drizzle wraps Postgres errors). Fixed and
re-verified; left documented in `src/app/api/tickets/route.ts` and
`src/lib/ticket-number.ts`. Flagging this here because it's the kind of
thing "trust me, it's done" claims paper over — the test suite is what
makes the claim checkable.

## What's deferred (Phases 4-9 of the brief)

Not built yet. Listed explicitly so nothing is implied to work that
doesn't:

- Service request catalogue, multi-stage approvals, fulfilment tasks
- Real SLA engine (business-hours/holiday-aware timers, escalation,
  breach notifications) — the schema has `respondedAt`/`resolvedAt`
  timestamps ready for this, but no timer/escalation logic exists yet
- Problem management, change enablement
- Knowledge base
- Asset management / CMDB
- Email-to-ticket ingestion, outbound notifications, automation rule
  builder
- Dashboards/reporting beyond the raw ticket queue
- File attachments / object storage
- MFA, enterprise SSO
- Custom roles UI (the data model and permission-union logic exist;
  there's no admin screen to create one yet)
- CSV import/export
- Platform-level tenant provisioning/suspension/billing screens (tenants
  currently exist, but are created by direct seed/SQL, not a UI)

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      Browser                             │
└───────────────┬─────────────────────┬────────────────────┘
                 │                     │
         Agent Console          Self-Service Portal
     (role: agent-like roles)   (role: END_USER)
                 │                     │
                 └──────────┬──────────┘
                             ▼
                  Next.js (App Router, TS)
              ┌─────────────────────────────┐
              │  Server Components (reads)   │
              │  API Routes (/api/tickets/*) │
              │  NextAuth (JWT sessions)     │
              └───────────────┬──────────────┘
                               │ Drizzle ORM
                               ▼
                    PostgreSQL (multi-tenant,
                    tenant_id on every row)
```

Every ticket-affecting request flows: **session (who + which tenant +
role) → permission check → tenant-scoped query → audit/history write**.
See `src/lib/api-auth.ts`, `src/lib/permissions.ts`, and the route files
under `src/app/api/tickets/` for exactly where each of those happens.

## Technology choices and one deliberate substitution

Stack: Next.js (App Router) + TypeScript + Tailwind CSS, PostgreSQL,
NextAuth (Auth.js) v5, Zod for input validation, Vitest for tests — as
specified, with one substitution:

**ORM: Drizzle instead of Prisma.** The brief said Prisma "or an
equivalent ORM," with instructions to pick the closest production-capable
alternative and explain the trade-off if the exact stack isn't supported
in the build environment. Prisma's CLI needs to download a Rust query-
engine binary from `binaries.prisma.sh` at migration time; that host was
blocked by this sandbox's network policy (not a problem with Prisma
itself — it works normally with standard internet access, e.g. on your
VPS). Drizzle talks to Postgres directly through `node-postgres` with no
binary download step, so migrations could actually be generated and
verified against a real database here rather than left untested. Trade-
off: Drizzle's query API is lower-level than Prisma's (less automatic
relation loading, more explicit joins); its migration tooling and type
safety are otherwise comparable. If you'd rather standardize on Prisma for
your team's familiarity, it's a worthwhile follow-up swap once this runs
somewhere with unrestricted internet access — the schema in
`src/db/schema.ts` maps directly to a Prisma schema if needed.

## Project layout

```
src/
  app/
    (app)/               # authenticated screens (layout checks session)
      tickets/            # queue, [id] detail, new
    api/tickets/          # REST-ish API routes (the real business logic)
    login/
  auth.ts                 # NextAuth config
  db/
    schema.ts              # Drizzle schema (source of truth for the DB)
    client.ts               # pooled pg connection
    seed.ts                  # demo data — see below
  lib/
    permissions.ts        # role -> permission map
    priority.ts            # impact x urgency -> priority
    ticket-transitions.ts   # status state machine + resolution-notes rule
    ticket-number.ts         # INC-000001 generator (concurrency-safe)
    api-auth.ts               # session helper every API route calls first
  test/                    # Vitest: unit + black-box integration tests
```

## Setup (local development)

Requires Node 22+, and a PostgreSQL instance you can connect to.

```bash
npm install
cp .env.example .env     # then edit DATABASE_URL, NEXTAUTH_SECRET, etc.
npm run db:generate      # generate SQL from src/db/schema.ts (already done; re-run after schema changes)
npm run db:migrate       # apply migrations to your database
npm run db:seed          # creates two demo tenants — see below
npm run dev
```

Then visit `http://localhost:3000`.

### Demo accounts (clearly seeded demonstration data, not real users)

Two fully isolated tenants are seeded, each with 4 users, used throughout
the automated tests to prove tenant isolation:

| Tenant slug | Emails | Password |
|---|---|---|
| `acme` | admin\@example.com, manager\@example.com, agent\@example.com, user\@example.com | `Demo!2026` |
| `bluewave` | (same emails) | `Demo!2026` |

Sign in with the tenant slug (`acme` or `bluewave`), one of those emails,
and the password above.

## Running the tests

```bash
npm test
```

This spins up (or reuses) a real `next dev` server and runs real HTTP
requests against it — login, ticket creation, status transitions, tenant
isolation, RBAC, concurrency — plus pure unit tests for the priority
matrix and transition rules. Requires the database to be seeded first
(`npm run db:seed`).

## Deployment

See `DEPLOYMENT.md` for the full walkthrough (Docker, or bare VPS with
systemd + Nginx + Let's Encrypt).

## Security considerations and known limitations

Implemented: bcrypt password hashing, server-side tenant scoping on every
query, server-side RBAC checks (not just UI hiding), Zod input validation
on every mutating endpoint, parameterized queries throughout (Drizzle —
no raw string interpolation into SQL), an audit-event log for
authentication and ticket actions, HttpOnly session cookies.

**Not yet implemented / explicitly out of scope for this phase:**

- Rate limiting / brute-force protection on login (brief §15 — important
  before any public deployment; not built in Phase 1-3)
- CSRF protection beyond NextAuth's built-in CSRF token on the credentials
  flow — fine for this API-as-same-origin-app shape, but revisit if a
  separate frontend origin is ever introduced
- Encryption at rest — depends on your Postgres hosting; Postgres itself
  doesn't encrypt data files by default, your disk/volume encryption
  (e.g. your cloud provider's default) is what provides this
- File upload handling (not built yet — no attachments feature exists)
- Formal security review / penetration test — **this codebase has not had
  one**, and per the brief's own instruction, no claim is made that it is
  "production-secure" or compliant with the Australian Privacy Act purely
  because reasonable security practices were followed. That requires a
  proper assessment before handling real customer data.
- Secrets in this repo's `.env.example` are placeholders only; `.env`
  itself is gitignored and must never be committed.

## Roadmap

1. **SLA engine** (Phase 5) — business-hours-aware timers, breach
   escalation, warning notifications. The data model already has the
   timestamps this needs.
2. **Email-to-ticket + outbound notifications** (Phase 4/11) — almost
   certainly the next highest-value addition for an MSP-style workflow.
3. **Service request catalogue + approvals** (Phase 4).
4. **Dashboards/reporting** (Phase 12) — real queries against the audit
   and ticket-history tables already being written.
5. Problem management, change enablement, knowledge base, asset/CMDB
   (Phases 6-7) — in roughly that order, since problems/changes link back
   to incidents already in place.
6. Security hardening pass (rate limiting, MFA, dependency audit —
   `npm audit` currently reports vulnerabilities in transitive
   dependencies worth reviewing before any production use) and
   accessibility pass (Phase 8).
