# Runbook — MySQL backup & restore (`investment` DB)

## Prerequisites

- MySQL client tools (`mysqldump`, `mysql`) on PATH
- Credentials matching `server/.env` (`DATABASE_URL`)
- Database name: **`investment`**

Example connection from Prisma URL:

```
mysql://USER:PASSWORD@HOST:3306/investment
```

## Backup (logical dump)

```bash
mysqldump -h HOST -P 3306 -u USER -p \
  --single-transaction --routines --triggers \
  investment > investment_backup_YYYYMMDD_HHMM.sql
```

Windows PowerShell:

```powershell
mysqldump -h HOST -P 3306 -u USER -p --single-transaction --routines --triggers investment `
  | Out-File -Encoding utf8 investment_backup_YYYYMMDD_HHMM.sql
```

Store dumps outside the repo (encrypted volume / object storage). Do not commit dumps.

## Restore

1. Stop the API (`Ctrl+C` on `npm run server` / PM2 stop) so writers are idle.
2. Recreate or empty the schema if needed:

```bash
mysql -h HOST -P 3306 -u USER -p -e "CREATE DATABASE IF NOT EXISTS investment CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

3. Load the dump:

```bash
mysql -h HOST -P 3306 -u USER -p investment < investment_backup_YYYYMMDD_HHMM.sql
```

4. Align Prisma client if schema drifted: from `server/`

```bash
npx prisma db push
npx prisma generate
```

5. Restart the API and verify `GET /health` and login.

## Point-in-time / binary logs

Optional for production: enable MySQL binlogs and retain dumps + binlog position. Not required for local/dev.

## After restore checks

- [ ] `admin` login works
- [ ] `/api/v1/dashboard/summary` returns KPIs
- [ ] Sample journal / transaction counts look expected
- [ ] TradeStratix connection password still decrypts (same `JWT_SECRET`)
