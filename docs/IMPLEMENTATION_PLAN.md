# Zigma-Alpha Investment Management System
## Full Design Specification & Implementation Blueprint

**Status:** Draft for review — no application code until approved  
**Date:** 2026-12-05  
**Sources:** `instruction.md`, TradeStratix (`tradestratix`), Credent Asset (`credent_asset`)

---

## 0. Repository findings

| Source | Finding |
|--------|---------|
| `investment/` | Greenfield — only `instruction.md` present |
| TradeStratix | Production-ready React 19 + Vite + Express + Prisma + MySQL monorepo; JWT/MFA; `{module}.{action}` RBAC; GL journals with idempotent posting |
| Credent Asset | Laravel lending/loan system with CoA, maker-checker, thin bond registry — **not** a fund/portfolio IMS |

**Decision:** Clone TradeStratix **technology and engineering patterns**. Port Credent **domain patterns** (approvals, dual ledger thinking, party/instrument masters, income→GL mapping). Design fund/NAV/investor modules as **new** product capability per `instruction.md`.

---

## 1. Product objectives

Central platform for Zigma-Alpha Asset Management Ltd to manage:

- Investment portfolios, holdings, valuations
- Funds, NAV, unit pricing
- Investors / unit holders, subscriptions, redemptions
- Capital calls, contributions, distributions, dividends
- Investment purchases/sales and realised/unrealised P&L
- Local GL journals + TradeStratix synchronisation
- Reports, audit, RBAC

Tone: institutional asset management — not a generic admin CRUD app.

---

## 2. Technology stack (mirror TradeStratix)

### Monorepo layout

```
investment/
  package.json          # concurrently: client + server
  client/               # Vite + React 19 + TypeScript + Tailwind 4
  server/               # Express + Prisma + MySQL + Zod
  docs/                 # Architecture, permissions, APIs, progress
```

### Frontend

| Choice | Version target | Notes |
|--------|----------------|-------|
| React / React DOM | ^19.1 | Same as TradeStratix |
| Vite | ^6.3 | |
| TypeScript | ~5.8 | |
| Tailwind CSS | ^4.1 via `@tailwindcss/vite` | Tokens in `global.css` (primary UI system) |
| lucide-react | icons | |
| SweetAlert2 | dialogs | Wrapper helpers like TS `alerts.ts` |
| date-fns | dates | |
| Recharts | charts | Add for IMS dashboards (not in TS client today) |
| Routing | Hash routing | `#/dashboard` pattern — no React Router unless later justified |

**Not adopting:** shadcn/ui as primary system (instruction suggests it; TradeStratix uses custom CSS tokens + classes — **follow TradeStratix** for consistency across Zigma products). Add Recharts for financial charts.

### Backend

| Choice | Notes |
|--------|-------|
| Express + TypeScript | Layered: routes → controllers → services → Prisma |
| Prisma + MySQL | Decimal precision for money; string prefixed IDs |
| JWT + bcryptjs | Auth; optional MFA for privileged roles |
| Zod | Input validation |
| helmet, cors, rate-limit | Security |
| multer | Document uploads |
| swagger-jsdoc / swagger-ui | API docs |
| nodemailer | Invites / MFA / notifications |

### API conventions (from TradeStratix)

- Base path: `/api/v1`
- Responses: **snake_case** via `serialize()`
- Accept snake_case or camelCase on input
- Auth: `Authorization: Bearer <jwt>`
- Errors: `{ error: string, code?: string }`
- Permissions enforced on **server**; client `can()` for UX only

---

## 3. What we reuse vs invent

### From TradeStratix (clone / adapt)

1. Monorepo scripts and folder layout
2. Auth stack: login, `/me`, JWT, MFA roles, password-setup invites, login history
3. RBAC model: `Permission`, `Role`, `UserRole`, `RolePermission`, `UserPermissionOverride`, `Menu`, `RoleMenu`
4. Middleware: `authenticate`, `requirePermission`, login rate limit
5. Client `AuthContext.can()`, Sidebar perm filtering, Users + Roles panels
6. Page/shell patterns: `.app-shell`, `.card-surface`, `.form-grid`, `.btn-*`
7. Audit log pattern
8. Journal-style posting contract for **local** GL + sync payloads to TradeStratix (`source_type`, `source_id`, idempotency)
9. Docs style: `architecture.md`, `permissions-matrix.md`, `implementation-progress.md`, per-module folders

### From Credent Asset (domain patterns only)

1. Multi-stage maker-checker (draft → submit → approve/decline/reject)
2. Dual books: product ledger + GL impact on money events
3. Configurable event → income/GL account mapping
4. Party (investor) separate from system User
5. Instrument master fields (bond-like attributes as one asset class)
6. Document + note trail on cases
7. Operational report pack (status, exceptions, party detail)
8. Journal draft queue before post

### New for Zigma-Alpha (not in either repo)

- Funds / share classes / outstanding units
- NAV calculation & approval cycle
- Unit pricing history
- Subscriptions & redemptions (unit movements)
- Capital calls, commitments, contributions, distributions
- Dividends / entitlements
- Portfolio register, holdings, market valuation
- Investment trade blotter (buy/sell) with gain/loss
- Investor statements
- Market data & custodian adapter interfaces
- TradeStratix **integration module** (HTTP client + mapping + sync log)

---

## 4. Tenancy model

TradeStratix is multi-business + multi-branch. For Zigma-Alpha v1:

| Concept | Decision |
|---------|----------|
| Organisation | Single `Organisation` (equiv. Business) — Zigma-Alpha |
| Multi-fund | Yes — many Funds under one org |
| Multi-portfolio | Yes — portfolios may map 1:1 or N:1 to funds |
| Branch | **Omit** unless client requires multi-office later |
| Currency | Org default + per-fund / per-transaction currency; store amounts as `Decimal` |

Schema still scopes nearly all entities by `organisationId` for future multi-tenant readiness.

---

## 5. Information architecture & navigation

### Sidebar sections

**Overview**
- Dashboard

**Investment Management**
- Portfolios
- Asset Register
- Holdings
- Investment Transactions
- Market Valuation

**Fund Management**
- Funds
- Fund Accounts
- NAV Management
- Unit Pricing
- Fund Performance

**Investor Management**
- Investors
- Unit Holders
- Subscriptions
- Redemptions
- Investor Statements

**Capital Management**
- Capital Calls
- Contributions
- Distributions
- Dividends

**Accounting**
- Chart of Accounts (local mirror / reference)
- Journal Entries (generated + manual)
- Account Mapping (→ TradeStratix)
- Reconciliation

**Reports**
- Portfolio / Fund / Investor / Financial / Regulatory / Audit Logs

**Integrations**
- TradeStratix
- Market Data
- Custodians
- Integration Logs

**Administration**
- Users
- Roles & Permissions
- System Configuration
- Organisation Settings

Collapsible groups; items filtered by `can(permission)`.

### Top bar

Global search (phase 2+), notifications, quick actions, user/role, theme toggle, help.

---

## 6. User types & RBAC

### System roles (seed)

| Code | Intent |
|------|--------|
| `system_admin` | Full access (owner bypass equivalent) |
| `managing_director` | Executive view + approvals |
| `portfolio_manager` | Portfolios, holdings, valuations |
| `fund_accountant` | NAV, journals, fund accounts |
| `investment_ops` | Subscriptions, redemptions, capital ops |
| `investor_relations` | Investors, statements (limited financial edit) |
| `compliance_officer` | Audit, regulatory reports, read-heavy |
| `auditor` | Read-only + export |
| `viewer` | Dashboard + approved reports |

### Permission convention

`{module}.{action}` — same grid as TradeStratix.

**Modules:**  
`dashboard`, `portfolios`, `assets`, `holdings`, `transactions`, `valuations`, `funds`, `nav`, `unit_pricing`, `investors`, `subscriptions`, `redemptions`, `capital_calls`, `contributions`, `distributions`, `dividends`, `accounting`, `reports`, `integrations`, `users`, `roles`, `settings`, `audit`

**Actions:**  
`view`, `create`, `edit`, `delete`, `approve`, `reject`, `post`, `reverse`, `export`, `print`

**Examples:**  
`nav.calculate`, `nav.approve`, `transactions.post`, `accounting.reverse`, `investors.kyc`, `integrations.sync`, `reports.regulatory`

### Enforcement

- Server: `requirePermission('nav.approve')` on routes; services re-check for sensitive ops
- Client: Sidebar + button visibility via `can()`
- Maker-checker: initiator ≠ approver unless org setting allows (default: **deny self-approve**)

---

## 7. Design system (visual identity)

Instruction: navy/charcoal + teal/emerald performance cues. TradeStratix today uses teal brand (`#0f5c4c`) on warm paper. For Zigma-Alpha, **retarget tokens** while keeping the same CSS class architecture.

### Proposed tokens

```css
--brand: #0c2d48;          /* deep navy */
--brand-deep: #071a2b;
--brand-soft: #e8eef4;
--accent: #0d9488;         /* teal for CTAs / positive */
--bg: #f4f6f8;
--bg-elevated: #ffffff;
--ink: #0f172a;
--ink-muted: #64748b;
--ok: #027a48;             /* gains */
--danger: #b42318;         /* losses */
--warn: #b54708;           /* pending */
--border: #e2e8f0;
```

Typography: **DM Sans** body + **Instrument Serif** (or equivalent) for display headings — same pairing as TradeStratix for product family consistency.

Support light theme first; dark theme as phase 2 toggle using CSS variable swaps.

Components to build early: Sidebar, Topbar, KPI card, DataTable, StatusBadge, MoneyDisplay, DateRangeFilter, FormModal, ConfirmDialog, Empty/Loading/Error states, Chart wrappers.

---

## 8. Database design (core entities)

Precision: monetary `Decimal(18, 2)` or `(18, 4)` for prices/NAV; quantities `Decimal(18, 6)` for units. Never float.

### Identity & access

`Organisation`, `User`, `Role`, `Permission`, `UserRole`, `RolePermission`, `UserPermissionOverride`, `Menu`, `RoleMenu`, `LoginHistory`, `MfaChallenge`, `PasswordSetupToken`, `AuditLog`, `AppNotification`, `OrganisationSetting`

### Masters

`Investor` (party) — KYC fields, status, bank details  
`InvestorAccount` / `UnitHolder` — linked to Investor + Fund  
`AssetCategory`  
`Asset` (instrument: equity, bond, fund unit, cash, etc.)  
`Custodian`  
`MarketDataProvider`  
`Portfolio`  
`Fund` (strategy, base currency, inception, status)  
`ShareClass` (optional; v1 may collapse into Fund if single class)

### Positions & valuations

`Holding` — Portfolio/Fund + Asset + quantity + cost basis  
`MarketPrice` — Asset + as-of date + price + source  
`ValuationRun` / `PortfolioValuation` — snapshot totals  
`NavRecord` — Fund + date + total assets/liabilities/NAV/units/NAV per unit + status  
`UnitPrice` — history

### Investor capital

`Subscription` — draft→…→completed; units, amount, fund, investor account  
`Redemption` — same status machine  
`CapitalCall` + `CapitalCallAllocation`  
`Contribution`  
`Distribution` + allocations  
`DividendDeclaration` + `DividendEntitlement`  
`InvestorLedgerEntry` — product ledger for investor cash/units movements

### Investment transactions

`InvestmentTransaction` — buy/sell/income/corp action; links Asset, Portfolio/Fund; cost, proceeds, realised gain; status; approval  
`TransactionDocument`

### Accounting & integration

`GlAccount` — local CoA mirror (optional sync from TradeStratix)  
`JournalEntry` + `JournalLine` — local books / staging  
`AccountMapping` — IMS event key → TradeStratix account id/code  
`IntegrationConnection` — TradeStratix base URL, encrypted credentials, status  
`SyncJob` / `SyncRecord` — idempotency key, payload, status, error  
`ReconciliationException`

### Supporting

`Attachment`, `Note`, `ApprovalRecord` (entity_type, entity_id, action, actor, comment)

### Status enums (shared pattern)

Financial workflows use:  
`draft` → `pending_approval` → `approved` → `processing` → `completed` | `rejected` | `cancelled`  
Partial pay: `partially_paid` where applicable (capital calls, dividends).

NAV: `draft` → `pending_approval` → `approved` → `published` (locked).

---

## 9. Critical workflows

For each: initiator, validations, approvals, financial impact, journals, final status, audit.

### W1 — Investor onboarding → subscription

1. Create Investor (KYC required fields)  
2. Open Unit Holder account on Fund  
3. Create Subscription (draft)  
4. Submit → pending approval  
5. Approve → record contribution / cash receipt  
6. Allocate units at dealing price / NAV  
7. Post journals + optional TradeStratix sync  
8. Update holdings / outstanding units  

### W2 — Investment purchase / sale

1. Create InvestmentTransaction  
2. Approval (maker-checker)  
3. Update Holding qty & cost (avg cost or lot — **confirm policy**)  
4. On sale: compute realised gain/loss  
5. Generate balanced journal; post; sync  

### W3 — Market valuation → NAV

1. Import/enter MarketPrice  
2. Run portfolio valuation  
3. Aggregate fund assets/liabilities  
4. Compute NAV & NAV/unit  
5. Approve & publish NAV (immutable after publish; corrections via reversal + new run)  

### W4 — Redemption

1. Request against unit balance  
2. Approve → cancel units at price  
3. Pay investor / mark liability  
4. Journals + sync  

### W5 — Capital call / distribution / dividend

1. Declare event  
2. Allocate by commitment / holdings  
3. Approve  
4. Track payments (partial → complete)  
5. Journals  

### W6 — TradeStratix sync

1. Domain event creates SyncRecord (`pending`) with idempotency key  
2. Worker/API maps accounts via AccountMapping  
3. POST to TradeStratix journal API (confirm real endpoints)  
4. Mark `synced` / `failed`; reconciliation UI for mismatches  

**Assumption to confirm:** TradeStratix journal create API contract, auth (JWT/service account), and whether IMS posts into the same Business or a dedicated investment entity.

---

## 10. Module screen inventory (implementation checklist)

Each module: list → filters → create/edit → detail → actions → empty/error states.

| Module | Key screens |
|--------|-------------|
| Dashboard | KPI strip, charts, work queues (pending sub/red/NAV/approvals) |
| Portfolios | Register, form, detail (holdings, txns, valuation history, charts) |
| Assets | Register by class, detail, price history |
| Holdings | Cross-portfolio table, drill-down |
| Transactions | Blotter, purchase/sale wizards, journal preview, approval |
| Valuation | Price entry/import, run valuation, exceptions |
| Funds | Register, config, financial position |
| NAV | Calculator UI, history, approve/publish |
| Unit pricing | History table |
| Investors | Directory, KYC, profile hub |
| Unit holders | Accounts per fund |
| Subscriptions / Redemptions | Registers + workflows |
| Statements | Generator, preview, PDF/Excel |
| Capital / Distributions / Dividends | Registers + allocation + payment tracking |
| Accounting | CoA, journals, mapping, reconciliation |
| Integrations | Connection status, mapping, sync log, manual sync |
| Admin | Users, Roles matrix, Org settings, Audit |

---

## 11. TradeStratix integration architecture

```
IMS Domain Service
  → create JournalEntry (local, optional)
  → enqueue SyncRecord (source_type, source_id, idempotency_key)
  → TradeStratixClient.createJournal({ ... mapped lines ... })
  → store remote journal id; reconcile
```

### Account mapping catalog (examples)

| IMS key | Purpose |
|---------|---------|
| `investment_asset` | Long positions |
| `cash_settlement` | Bank/cash |
| `investor_liability` | Units / NAV liability |
| `realised_gain` / `realised_loss` | P&L |
| `unrealised_gain` / `unrealised_loss` | Fair value (if booked) |
| `dividend_income` | Income |
| `management_fee_expense` | Fees |
| `subscription_cash` | Inflows |

Do **not** hardcode TradeStratix account IDs — map via Settings UI (Credent `account_setups` pattern + TradeStratix `DefaultAccountSetting` pattern).

### Open integration work

1. Inventory TradeStratix public journal/account APIs from `docs/api-documentation.md` and live Swagger  
2. Decide sync mode: synchronous on post vs background queue  
3. Credential storage: encrypted at rest in `IntegrationConnection`  
4. Reconciliation: compare local posted vs remote by `idempotency_key` / `source_type:source_id`

---

## 12. Security & financial controls

- JWT sessions; rate-limited login; optional MFA for admin/finance/auditor roles  
- Server-side RBAC; least privilege  
- Maker-checker on: NAV publish, investment trade post, subscription/redemption, capital call, distribution, dividend, journal post, mapping changes  
- Immutable audit for posted financial events; corrections via reverse + new entry  
- Period lock awareness when syncing to TradeStratix  
- Zod validation; helmet; no secrets in client  
- Soft-delete or status flags — never hard-delete posted financial rows  

---

## 13. Implementation phases

### Phase 0 — Project foundation (Week 1)

- Scaffold `client/` + `server/` from TradeStratix patterns  
- Prisma: Organisation + User/Role/Permission + Audit + Settings  
- Auth (login, me, password setup); seed admin + roles + permission grid  
- App shell, Sidebar, design tokens, Login page  
- Users & Roles admin pages  
- Docs: architecture, permissions-matrix, progress tracker  

**Exit:** Login works; empty dashboard; RBAC editable.

### Phase 1 — Masters & investors (Week 2–3)

- Investors + KYC + documents/notes  
- Funds + basic fund accounts  
- Asset categories + Asset register  
- Portfolios (link to fund)  
- Unit holder accounts  

**Exit:** Can register fund, investor, assets, empty portfolio.

### Phase 2 — Holdings & investment transactions (Week 3–5)

- Holdings model + cost basis policy  
- Buy/sell workflows + approvals  
- Realised gain/loss  
- Local journal generation  
- Transaction blotter + detail  

**Exit:** End-to-end buy updates holdings + draft/posted journal.

### Phase 3 — Subscriptions, redemptions, capital (Week 5–7)

- Subscription & redemption workflows  
- Capital calls / contributions  
- Distributions & dividends (entitlements + payment status)  
- Investor ledger  
- Basic investor statement (PDF later polish)  

**Exit:** Investor can subscribe → units → redeem path works with approvals.

### Phase 4 — Valuation & NAV (Week 7–9)

- Market prices  
- Portfolio valuation runs  
- NAV calculator + approve/publish  
- Unit pricing history  
- Unrealised P&L reporting  

**Exit:** Publish NAV; unit price available for dealing.

### Phase 5 — Accounting mirror & TradeStratix (Week 9–11)

- Account mapping UI  
- Integration connection + sync logs  
- Idempotent journal push to TradeStratix  
- Reconciliation dashboard  
- Manual re-sync / failure handling  

**Exit:** Posted investment sale appears in TradeStratix (or mock + contract tests if API not ready).

### Phase 6 — Dashboard, reports, polish (Week 11–13)

- Executive KPIs with documented calculation sources  
- Recharts visuals  
- Report pack (portfolio, fund, investor, audit)  
- Export Excel/PDF  
- Notifications for pending approvals  
- Responsive hardening; empty/error states  
- Integration adapters stubs for market data / custodians  

### Phase 7 — Hardening (ongoing)

- Segregation-of-duties tests  
- Decimal/rounding policy tests  
- Idempotency & reversal tests  
- Performance on large blotters  
- Backup/restore runbook  
- Regulatory report templates **only after client supplies rules**  

---

## 14. Testing strategy

| Layer | Approach |
|-------|----------|
| Service scripts | TradeStratix-style `tsx scripts/test-*.ts` for money paths |
| API | Authenticated permission matrix smoke tests |
| Financial | Balanced journals; NAV formula fixtures; unit allocation math |
| Integration | Mock TradeStratix client + contract tests against recorded payloads |
| UI | Manual checklist per module; critical path E2E later |

---

## 15. Documentation deliverables (this repo)

| Deliverable | Path |
|-------------|------|
| This blueprint | `docs/IMPLEMENTATION_PLAN.md` |
| Architecture | `docs/architecture.md` (after approval) |
| Permissions matrix | `docs/permissions-matrix.md` |
| Data model | `docs/data-model.md` (+ ER diagram) |
| Workflows | `docs/workflows.md` |
| API | `docs/api.md` + Swagger |
| Progress | `docs/implementation-progress.md` |
| TradeStratix integration | `docs/integrations/tradestratix.md` |

Instruction deliverables 1–8 are covered by this plan + the docs above as phases start.

---

## 16. Assumptions (need client confirmation)

1. **Cost basis:** Weighted average unless told specific identification / FIFO.  
2. **Share classes:** Single class per fund in v1.  
3. **Fair value accounting:** Unrealised gains tracked in valuations; GL booking of unrealised is optional/configurable.  
4. **Dealing:** Subscriptions/redemptions use latest **published** NAV.  
5. **Currency:** NGN primary (org default); multi-currency amounts stored with FX rate fields for later.  
6. **TradeStratix:** Same organisation uses one TradeStratix Business; IMS is the investment subledger that posts journals.  
7. **Regulatory templates:** Deferred until client provides frameworks.  
8. **Market data / custodian vendors:** Adapter interfaces only until vendors confirmed.  
9. **Self-approval:** Disabled by default.  
10. **Branches:** Not in v1.

---

## 17. Explicit non-goals for v1

- Full multi-tenant SaaS billing  
- Customer self-service investor portal (may follow)  
- Live market websocket feeds  
- Replacing TradeStratix GL  
- Inventing regulatory compliance claims  
- Porting Credent loan amortization / overdue lending flows  

---

## 18. Recommended build sequence (first coding sprint after approval)

1. Scaffold monorepo from TradeStratix skeleton (strip ERP modules)  
2. Seed IMS permission modules + roles  
3. Shell + Dashboard placeholder + Admin Users/Roles  
4. Prisma entities: Fund, Investor, Portfolio, Asset  
5. CRUD APIs + list/detail pages  
6. Then transactions → then capital → then NAV → then TradeStratix sync  

---

## 19. Approval gate

Per `instruction.md`: **do not begin full backend/module implementation until this design and architecture are reviewed and approved.**

Please confirm or adjust:

1. Stack & TradeStratix pattern reuse (including hash routing / CSS tokens vs shadcn)  
2. Role list & permission modules  
3. Cost basis & NAV publishing rules  
4. TradeStratix integration assumptions  
5. Phase 0–1 scope to start coding
`)
