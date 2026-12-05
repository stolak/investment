# Zigma-Alpha IMS — Operator Guide (Unit Trust)

This system is an **Investment Management System** for **open-ended unit trusts**. The primary workflow is: set up a fund, onboard investors, value the portfolio, **publish NAV** (which creates the dealing unit price), then process **subscriptions** and **redemptions** at that price with maker-checker controls.

Closed-end / PE workflows (capital calls, contributions, distributions, dividends) remain available under **Advanced (PE)** but are not the primary product mode.

---

## Roles

| Role | Typical use |
|------|-------------|
| `system_admin` / admin | Full access: users, roles, settings, all modules |
| `fund_accountant` | NAV, valuations, journals/accounting, unit pricing, dealing approvals |
| `investment_ops` | Day-to-day dealing, investors, funds, portfolio trades, submit for approval |

Permissions are enforced per action (view / create / edit / approve / post). Self-approve is blocked on maker-checker workflows.

---

## Demo logins (seed)

After `npx prisma db seed` (server):

| Username | Password | Role |
|----------|----------|------|
| `admin` | `Admin@123` | System admin |
| `fund_accountant` | `Accountant@123` | Fund accountant |
| `investment_ops` | `Ops@123` | Investment ops |

Use two different users to exercise approve steps (maker ≠ checker).

---

## Happy path (screens)

### 1. Create the fund
1. Open **Funds** (Funds & portfolios).
2. Create fund: name, strategy, base currency, status **active**.
3. Click the fund row to open the **Fund hub** (`#/funds/<id>`): overview shows outstanding units and latest published unit price once NAV exists.

### 2. Link a portfolio
1. Open **Portfolios** and create a portfolio linked to the fund (`fund_id`).
2. Register **Assets**, then book **Portfolio trades** (buys/sells) as needed.
3. Maintain **Holdings** via posted trades (WAC).

### 3. Onboard the investor
1. Open **Investors** → create investor (KYC status, bank details).
2. Open the investor row → **Investor hub** (`#/investors/<id>`).
3. On **Unit accounts**, open an account against the fund.

### 4. Market prices & valuation
1. **Market prices / Valuation** — enter prices as-of dealing date.
2. Run a portfolio **valuation** so NAV can use marked holdings.

### 5. Compute & publish NAV
1. Open **NAV**.
2. Create NAV run for the fund (from valuation / inputs).
3. **Submit → Approve** (different user) → **Publish**.
4. Publishing writes a `UnitPrice` with source `nav_publish`. Check **Unit prices**.

### 6. Subscription (buy units)
1. Open **Subscriptions**.
2. Select investor + fund. **Unit price auto-fills** from the latest published NAV (override only if permitted).
3. Enter amount (and fees). Preview units: `(amount − fees) / price` when fees &gt; 0.
4. Dealing date defaults to today.
5. Create **draft → Submit → Approve → Post**.
6. Posting updates unit balances, fund outstanding units, investor ledger, and journals.

### 7. Redemption (sell units)
Same as subscriptions on **Redemptions**, with units × price = gross; net after fees. Price again defaults from published NAV.

### 8. Clear the queue
- **Dashboard** puts **Needs action** first (pending subs/reds/NAV, etc.).
- **Approvals queue** lists the same queues with jump links.
- **How it works** (`#/how-it-works`) restates this path in-app.

### 9. Reports
Use **Reports** for fund summary, portfolio holdings, investor statement (ledger), and audit export.

---

## Maker-checker rules

Applies to subscriptions, redemptions, NAV, portfolio trades, and similar workflows:

1. **Draft** — editable by creator/ops.
2. **Submit** — moves to pending approval.
3. **Approve** — must be a **different** user than the creator (self-approve blocked).
4. **Reject** — returns to draft / rejected with reason.
5. **Post** — books units, ledger, and journals; generally immutable afterward.

Always use two demo accounts when testing approvals.

---

## How NAV publishing feeds dealing prices

1. Approved NAV is **published**.
2. System upserts `UnitPrice` for that fund/as-of with source **`nav_publish`**.
3. `GET /funds/:id/unit-price` returns the latest published price (optional date filter).
4. **Subscription / redemption create** (and draft update when price is cleared): if `unit_price` is omitted, the server loads that published price. If none exists → **400**  
   `No published unit price for this fund. Publish NAV first.`
5. The client auto-fills the form when a fund is selected and shows a CTA to NAV Management when missing.

---

## Advanced (PE) menus

Under **Advanced (PE)** in the sidebar (demoted, APIs unchanged):

| Menu | Purpose |
|------|---------|
| Capital Calls | Closed-end call notices & allocations |
| Contributions | Alias UI → capital-call payments |
| Distributions | Investor distributions |
| Dividends | Dividend declarations / entitlements |

These are optional for unit-trust-first operators.

---

## TradeStratix sync (brief)

- IMS posts local journals first; outbound sync to TradeStratix is **best-effort** and does not roll back local books.
- Configure connection + account mappings under **Integrations**.
- Failed syncs appear on the Dashboard / Approvals queue; retry from Integrations.
- See `docs/integrations/tradestratix.md` for detail.

---

## Navigation map (unit trust)

| Section | Items |
|---------|--------|
| Today | Dashboard, Approvals queue, How it works |
| Funds & portfolios | Funds, Portfolios, Holdings, Portfolio trades, Assets |
| Investors & dealing | Investors, Subscriptions, Redemptions |
| Valuation & NAV | Market prices / Valuation, NAV, Unit prices |
| Books & admin | Accounting, Reports, Integrations, Users, Roles, Settings, Audit |
| Advanced (PE) | Capital Calls, Contributions, Distributions, Dividends |
