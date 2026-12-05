# TradeStratix integration (Phase 5)

IMS is the **investment subledger**. Posted local journals are pushed outbound to TradeStratix. A remote failure never rolls back a successful local post.

## Modes

| `INTEGRATION_MODE` | Behaviour |
|--------------------|-----------|
| `mock` (default) | In-memory client. Fake login, mock chart of accounts, journals return `ts-je-mock-…`. No TradeStratix process required. |
| `live` | HTTP calls to `TRADESTRATIX_BASE_URL` (`/auth/login`, `/accounts`, `/journals`). |

Set in `server/.env` (see `server/.env.example`):

```env
INTEGRATION_MODE=mock
TRADESTRATIX_BASE_URL=http://localhost:5009/api/v1
INTEGRATION_ALLOW_PLAIN=false
```

Passwords are encrypted with AES-256-GCM using a key derived from `JWT_SECRET` (`server/src/utils/secret-box.ts`). API responses never include the password; only `password_set: true|false`. Set `INTEGRATION_ALLOW_PLAIN=true` only for local debugging (stores plaintext).

## Setup (mock)

1. Sign in as `admin` or `fund_accountant` (seed grants `integrations.view|edit|sync` to fund accountant).
2. Open **Integrations**.
3. Save connection (any username/password works in mock).
4. **Test connection** → status `connected`; remote accounts load from the mock CoA.
5. **Map all keys** (or map each IMS default key to a remote account).
6. Post an investment transaction (or any workflow that posts a local journal).
7. **Sync log** shows `synced` with a mock remote journal id. Use **Sync pending** / **Retry** for failed rows.

## Setup (live)

1. Run TradeStratix API at the configured base URL.
2. Set `INTEGRATION_MODE=live` and restart the IMS server.
3. Save real username/password (and optional branch id for `X-Branch-Id`).
4. Test connection, map remote accounts, then post journals as usual.

## Sync behaviour

- After a local journal is committed, IMS enqueues a `SyncRecord` and attempts push immediately (directly when no outer DB transaction; otherwise after the posting transaction commits).
- Idempotency key from the local journal is sent to TradeStratix unchanged.
- Lines map: local `GlAccount` → `DefaultAccountSetting.settingKey` → `AccountMapping.remoteAccountId`.
- Missing mapping → sync record `failed` with a clear error; local journal stays posted.
- Remote error → sync record `failed`; retry via UI or `POST /integrations/sync-pending`.

## API

| Method | Path | Permission |
|--------|------|------------|
| GET | `/integrations/connection` | `integrations.view` |
| PUT | `/integrations/connection` | `integrations.edit` |
| POST | `/integrations/connection/test` | `integrations.edit` or `sync` |
| GET | `/integrations/remote-accounts` | `integrations.view` |
| GET/PUT | `/integrations/mappings` | view / edit |
| GET | `/integrations/sync-records` | `integrations.view` |
| POST | `/integrations/sync-records/:id/retry` | `integrations.sync` |
| POST | `/integrations/sync-pending` | `integrations.sync` |

## Smoke

```bash
npx tsx server/scripts/smoke-phase5.ts
```
