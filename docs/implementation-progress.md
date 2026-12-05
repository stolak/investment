# Implementation Progress — Zigma-Alpha IMS

**Last updated:** 2026-12-05 (Unit Trust UX overhaul)

## Unit Trust UX overhaul (complete)

| Area | Status | Notes |
|------|--------|-------|
| Sidebar IA | Done | Today / Funds & portfolios / Investors & dealing / Valuation & NAV / Books & admin / Advanced (PE) demoted |
| Routes | Done | `approvals`, `how-it-works`; `getRouteParam` for `#/funds/<id>` and `#/investors/<id>` hubs |
| Fund hub | Done | Overview (NAV/units), holders, recent sub/red, portfolios, NAV links |
| Investor hub | Done | KYC overview, unit accounts, dealing, ledger snippet, statement link |
| NAV-linked dealing | Done | Server `getPublishedUnitPrice` / `resolveDealingUnitPrice`; sub/red create default to published price; client auto-fill + units preview + empty-NAV CTA |
| Dashboard | Done | Needs-action cards first; happy-path tip → How it works; then KPIs/charts |
| Approvals + How it works | Done | ApprovalsPage from dashboard queues; HowItWorksPage steps |
| Docs | Done | `docs/user-guide.md` operator guide |
| PE backend | Unchanged | Capital calls / distributions / dividends APIs retained; UI under Advanced only |

## Phase 7 — Hardening (complete)

| Area | Status | Notes |
|------|--------|-------|
| Journal reverse | Done | `reverseJournal`; idempotency `reversal:{id}`; `POST /journals/:id/reverse` + `accounting.reverse` |
| Hardening tests | Done | `npm run test:hardening` → WAC, NAV/unit, maker-checker, journal idempotency, sub fee units |
| Docs | Done | `architecture.md`, `workflows.md`, `runbook-backup-restore.md` |
| Indexes / list limits | Done | `InvestmentTransaction(organisationId, status)`; holdings/txns/journals `take: 100` |
| Deferred | Noted | Regulatory report templates; full PDF library (CSV + print preview instead) |

## Phase 6 — Dashboard, reports, polish (complete)

| Area | Status | Notes |
|------|--------|-------|
| Dashboard API | Done | `GET /dashboard/summary`; KPIs with `source`; queues; charts; recent posted txns |
| Client Dashboard | Done | Recharts pie/bar; KPI source notes; work-queue links; empty states |
| Reports API + CSV | Done | portfolio-holdings, fund-summary, investor-statement, audit, `export.csv` |
| Client Reports | Done | Type selector, filters, table preview, Download CSV, print preview |
| Notifications (light) | Done | `listMine` / `markRead` / `pending-counts`; header badge from pending approvals |
| Adapter stubs | Done | `market-data.adapter.ts`, `custodian.adapter.ts`; Integrations card “not configured” |
| Settings | Done | Read-only org/user from `/auth/me` session |

### Domain notes

- All dashboard KPIs are DB-derived; AUM falls back to active holding `totalCost` only when no published NAV exists (noted in `source` / `calculation_notes`).
- Regulatory templates deferred; PDF lib skipped in favour of CSV + print-friendly HTML.

## Phase 5 — TradeStratix integration (complete)

| Area | Status | Notes |
|------|--------|-------|
| Prisma IntegrationConnection / AccountMapping / SyncRecord | Done | Unique org+provider; encrypted `password_enc`; sync idempotency unique |
| secret-box + TradeStratix client | Done | AES-GCM from JWT_SECRET; mock \| live factory via `INTEGRATION_MODE` |
| integration + sync services | Done | Connection/test/mappings; enqueue+process; retry/rebuild mapping |
| Journal hook | Done | After local post: await sync (!tx); post-commit sync from posting services when tx used; never rolls back local JE |
| APIs | Done | `/integrations/connection|remote-accounts|mappings|sync-records|sync-pending` |
| Client | Done | IntegrationsPage: connection, mapping table, sync log + retry |
| ROLE_ACCESS | Done | fund_accountant: integrations menu + view/edit/sync |
| Docs | Done | `docs/integrations/tradestratix.md` |
| Smoke | Done | `scripts/smoke-phase5.ts` — mock connect, map keys, post buy → sync `synced` |

### Domain notes

- IMS remains investment subledger; TradeStratix is outbound mirror only in v1.
- Missing account mapping fails the **sync record**, not the local journal.
- Password never returned from API (`password_set` boolean only).

## Phase 4 — Valuation & NAV (complete)

| Area | Status | Notes |
|------|--------|-------|
| Prisma MarketPrice / ValuationRun+Line / NavRecord / UnitPrice | Done | Unique org+asset+date prices; VAL/NAV codes via `nextOrgCode` |
| Market prices API | Done | `/market-prices` list/upsert/PATCH; `valuations.view/create/edit` |
| Portfolio valuation | Done | POST `/valuations` runs immediately; fails listing assets missing prices ≤ as-of |
| NAV workflow | Done | draft → submit → approve → publish; no self-approve; publish immutable; no GL unrealised booking |
| Unit pricing | Done | Upsert on publish; `/unit-prices`; optional `GET /funds/:id/unit-price` |
| Client | Done | ValuationsPage, NavPage, UnitPricingPage wired in App |
| ROLE_ACCESS | Done | fund_accountant: `valuations.*` + valuations menu; `nav.*` / `unit_pricing.*` |
| Smoke | Done | MV 750, NAV 750, nav/unit 0.418994; duplicate publish blocked |

### Domain notes

- Subscription/redemption dealing defaults to published `UnitPrice` (nav_publish); see Unit Trust UX overhaul.
- Phase 4 skips auto-booking unrealised P&L to GL (`journalEntryId` unused by default).

## Phase 0–3 hardening (audit fixes)

Critical / high-impact MAJOR gaps closed before Phase 4:

- `toDec` accepts `Prisma.Decimal | string | number` (journal tsc)
- Auth live revalidation: DB status + role refresh after JWT verify
- Holding `applySale` / redemption unit + outstandingUnits concurrency via `updateMany`
- Subscription fee-aware units + fee_income journal lines; conditional post status claims
- Transaction / subscription / redemption post: `updateMany` where `status='approved'`
- Capital-call / distribution / dividend pay: optimistic lock on `amountPaid`
- Dividend create requires `fundId`; MD seed gains reject perms; Contributions nav → Capital Calls
- Block non–system_admin from assigning `system_admin`

## Phase 0 — Foundation (complete)

Monorepo, MySQL `investment` DB synced, auth/RBAC/admin shell verified (login + client build).

| Area | Status | Notes |
|------|--------|-------|
| Monorepo scripts (ports 5180 / 5010) | Done | Root `package.json` with `dev`, `seed`, `setup:db` |
| Prisma → DB `investment` | Done | `prisma db push` synced; seed applied |
| Seed (org, permissions, roles, menus, users) | Done | 247 perms, 9 roles; `admin` / `Admin@123` |
| Auth API (login, me, JWT) | Done | Verified; `system_admin` gets all permissions |
| Users / RBAC / Audit APIs | Done | `/api/v1/users`, `/rbac/*`, `/audit` |
| Client shell (hash router, sidebar, login) | Done | Navy/teal tokens; module placeholders |
| Users & Roles UI | Done | List/create/edit; permission matrix |
| Dashboard KPI zero-state | Done | No invented financial figures |
| Client production build | Done | `tsc` + Vite build OK |

## Phase 1 — Masters (complete)

| Area | Status | Notes |
|------|--------|-------|
| Prisma masters | Done | AssetCategory, Asset, Fund, Portfolio, Investor, UnitHolder, EntityNote |
| Seed asset categories | Done | EQUITY, BOND, FUND_UNIT, CASH, OTHER |
| Investors API + unit holders | Done | Smoke-tested INV/UHA codes |
| Funds / Assets / Portfolios APIs | Done | Smoke-tested FND/AST/PRT |
| Client pages | Done | List + create/edit forms wired in App |
| Auto codes | Done | INV/FND/AST/PRT/UHA-000001 |

### Optional later polish

- EntityNote CRUD UI, deeper KYC attachments

## Phase 2 — Holdings & investment transactions (complete)

| Area | Status | Notes |
|------|--------|-------|
| Prisma Holding / InvestmentTransaction | Done | Unique portfolio+asset; TXN codes; maker-checker fields |
| Local GL (GlAccount, defaults, JournalEntry/Line) | Done | Seeded 1100/1200/4100/5100 + DefaultAccountSetting keys |
| ApprovalRecord | Done | submit / approve / reject / post |
| Holding service (WAC buy/sell) | Done | Weighted average cost; close when qty=0 |
| Journal service | Done | Balanced, idempotent, posts immediately |
| Transaction workflow | Done | draft → submit → approve (no self-approve) → post + journal |
| APIs | Done | `/holdings`, `/transactions`, `/journals`, `/accounting/defaults` |
| Client | Done | HoldingsPage, TransactionsPage, Accounting journals list |
| ROLE_ACCESS | Done | fund_accountant: transactions create/edit + assets/portfolios view |
| Auto codes | Done | TXN / JE via `nextOrgCode` |

### Optional later polish

- Transaction reverse / income txn type
- CoA CRUD UI beyond default mapping
- Portfolio detail holdings/txns tabs

## Phase 3 — Investor ops (complete)

| Area | Status | Notes |
|------|--------|-------|
| Prisma Subscription / Redemption | Done | SUB/RED codes; unit holder + journal link; workflow stamps |
| CapitalCall + Allocation | Done | CALL codes; pay allocation → contribution journal |
| Distribution + Allocation | Done | DIST codes; pay → distribution_expense / cash |
| DividendDeclaration + Entitlement | Done | DIV codes; approve snapshots unit balances × amountPerUnit |
| InvestorLedgerEntry | Done | Written on sub/red post and capital/dist/div payments |
| GL defaults | Done | 2100 investor_liability, 3200 capital_contribution, 4200 fee_income, 5200 distribution_expense (+ Phase 2 keys) |
| APIs | Done | `/subscriptions`, `/redemptions`, `/capital-calls`, `/distributions`, `/dividends` |
| Client | Done | List + form + workflow pages wired in App |
| ROLE_ACCESS | Done | fund_accountant create/edit/post; investment_ops `.*`; seed user `investment_ops` / `Ops@123` |
| Auto codes | Done | SUB / RED / CALL / DIST / DIV via `nextOrgCode` |

### Optional later polish

- Multi-allocation UI editors; contribution standalone module page
- Dividend asset-level income path beyond fund investor dividends

## Phase map (from IMPLEMENTATION_PLAN)

- **Phase 0:** Auth, RBAC, shell — **complete**
- **Phase 1:** Masters — **complete**
- **Phase 2:** Holdings + investment transactions + journals — **complete**
- **Phase 3:** Subscriptions / redemptions / capital / dividends — **complete**
- **Phase 4:** Valuation + NAV — **complete**
- **Phase 5:** TradeStratix integration — **complete**
- **Phase 6:** Dashboard, reports, polish — **complete**
- **Phase 7:** Hardening — **complete**
