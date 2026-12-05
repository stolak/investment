# Permissions Matrix — Zigma-Alpha IMS

Convention: `{module}.{action}` plus a few named extras.

## Modules

`dashboard`, `portfolios`, `assets`, `holdings`, `transactions`, `valuations`, `funds`, `nav`, `unit_pricing`, `investors`, `subscriptions`, `redemptions`, `capital_calls`, `contributions`, `distributions`, `dividends`, `accounting`, `reports`, `integrations`, `users`, `roles`, `settings`, `audit`, `notifications`

## Standard actions

`view`, `create`, `edit`, `delete`, `approve`, `reject`, `post`, `reverse`, `export`, `print`

## Extra permissions

| Code | Intent |
|------|--------|
| `nav.calculate` | Run NAV calculation |
| `nav.approve` | Approve / publish NAV |
| `integrations.sync` | Trigger external sync |
| `investors.kyc` | KYC review / update |
| `accounting.coa` | Chart of accounts |
| `accounting.journals` | Journal entries |
| `accounting.mapping` | TradeStratix account mapping |
| `reports.regulatory` | Regulatory report pack |

## System roles (seed)

| Role | Access summary |
|------|----------------|
| `system_admin` | All permissions (server + client bypass) |
| `managing_director` | Broad view + approvals |
| `portfolio_manager` | Portfolios, holdings, valuations, transactions |
| `fund_accountant` | NAV, funds, accounting, capital ops |
| `investment_ops` | Investor capital workflows |
| `investor_relations` | Investors / statements (limited edit) |
| `compliance_officer` | Audit, KYC view, regulatory reports |
| `auditor` | Read + export |
| `viewer` | Dashboard + report view/print |

## Enforcement

- **Server:** `requirePermission(...)`; `system_admin` skips checks
- **Client:** `can(...)` for sidebar and buttons only — never trust the UI alone
