# Workflows — key status machines

## Investment transaction

`draft` → `pending_approval` (submit) → `approved` | `rejected` → `posted`

- Approver cannot be the creator (maker-checker).
- Post updates holdings (WAC buy/sell), writes realised G/L on sell, creates balanced journal, optional TradeStratix sync.
- Status also allows `cancelled` / `reversed` (reversal of linked journals via accounting.reverse).

## Subscription / redemption

`draft` → `pending_approval` → `approved` | `rejected` → `posted`

- Post adjusts unit holder balance + fund `outstandingUnits`, investor ledger entry, journal (fee_income when subscription fees &gt; 0).
- Units formula (subscription): fees = 0 → `amount / unitPrice`; fees > 0 → `(amount - fees) / unitPrice` (explicit units override).

## Capital call

`draft` → `pending_approval` → `approved` → (`processing` | `partially_paid`) → `completed`  
(or `rejected` / cancelled paths)

- Payments on allocations; open calls for dashboard = `approved` | `processing` | `partially_paid`.

## Distribution / dividend declaration

Similar maker-checker then pay entitlements/allocations; ledger + journals on pay.

## NAV record

`draft` → `pending_approval` → `approved` → `published` (immutable)  
(or `rejected`)

- Publish upserts unit price; no self-approve.
- Dashboard AUM uses latest **published** `netAssetValue` per fund.

## Valuation run

Created and completed in one shot (`completed`), or `cancelled`.  
Unrealised G/L on dashboard = sum of latest completed run per portfolio.

## Journal entry

Created as `posted` (balanced).  
`posted` → `reversed` via `POST /journals/:id/reverse` (offsetting entry, idempotency `reversal:{id}`).

## Sync record (TradeStratix)

`pending` → `synced` | `failed` | `skipped`  
Local journal never rolls back on sync failure.
