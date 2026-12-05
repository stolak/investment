# Architecture — Zigma-Alpha IMS

Short system overview for operators and developers.

## Stack

| Layer | Tech |
|-------|------|
| API | Express + TypeScript (`server/`, port **5010**) |
| ORM / DB | Prisma → MySQL database **`investment`** |
| UI | Vite + React 19 (`client/`, port **5180**, hash router) |
| Auth | JWT Bearer; live user/org revalidation on each request |
| RBAC | Permissions (`module.action`), roles, menus; `system_admin` bypass |

## Bounded context

IMS is the **investment subledger**: masters, holdings (WAC), investment transactions, investor ops (sub/red/capital/distributions/dividends), valuations, NAV/unit prices, local journals.

**TradeStratix** is an outbound GL mirror only (Phase 5). Market-data and custodian adapters exist as **stubs** (not configured).

## Request path

```
Client (#/route) → api.* → /api/v1/... → authenticate → requirePermission
  → controller → service → Prisma → serialize (snake_case JSON)
```

Auditing: domain services call `writeAudit` on create/update/workflow/post/reverse.

## Money & integrity

- Amounts use Prisma `Decimal`; journals must balance (debit sum = credit sum).
- Maker-checker: submit → approve (no self-approve on create) → post.
- Journal posts are **idempotent** via `organisationId` + `idempotencyKey`.
- Holding sells / unit redemptions use conditional updates to reduce race oversells.
- Unrealised P&L from valuation runs is **not** auto-booked to GL in v1.

## Dashboard KPIs

`GET /dashboard/summary` aggregates **only** from DB (published NAV, holdings, posted realised G/L, completed valuations, pending counts). Each KPI includes a `source` string documenting the calculation. No invented figures.

## Reports

JSON preview + CSV export (`reports.view` / `reports.export`). Full PDF library deferred; print-friendly HTML preview is enough. Regulatory templates deferred.

## Key packages

- `server/src/services/` — domain logic
- `server/src/integrations/` — TradeStratix client + adapter stubs
- `client/src/app/pages/` — module UIs
- `docs/` — plan, progress, integrations, runbooks, workflows
