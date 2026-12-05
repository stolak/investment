import { prisma } from '../utils/prisma.js';
import { httpError, serialize, shortId } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { getConnectionCredsForSync } from './integration.service.js';
import {
  defaultTradeStratixBaseUrl,
  getIntegrationMode,
  getTradeStratixClient,
  type TsJournalBody
} from './tradestratix.client.js';

type JournalLike = {
  id: string;
  organisation_id?: string;
  organisationId?: string;
  entry_number?: string;
  entryNumber?: string;
  transaction_date?: string | Date;
  transactionDate?: string | Date;
  memo?: string | null;
  source_type?: string | null;
  sourceType?: string | null;
  source_id?: string | null;
  sourceId?: string | null;
  idempotency_key?: string | null;
  idempotencyKey?: string | null;
  lines?: Array<{
    account_id?: string;
    accountId?: string;
    debit?: number | string;
    credit?: number | string;
    description?: string | null;
    account?: { id?: string; code?: string; name?: string };
  }>;
};

function asDateStr(value: string | Date | undefined | null): string {
  if (!value) return new Date().toISOString().slice(0, 10);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

async function buildMappedPayload(
  organisationId: string,
  journal: JournalLike
): Promise<{ ok: true; payload: TsJournalBody } | { ok: false; reason: string }> {
  const lines = journal.lines || [];
  if (lines.length < 2) {
    return { ok: false, reason: 'Journal has fewer than 2 lines' };
  }

  const defaults = await prisma.defaultAccountSetting.findMany({
    where: { organisationId }
  });
  const accountIdToKey = new Map(defaults.map((d) => [d.accountId, d.settingKey]));

  const mappings = await prisma.accountMapping.findMany({
    where: { organisationId }
  });
  const keyToRemote = new Map(mappings.map((m) => [m.settingKey, m]));

  const mappedLines: TsJournalBody['lines'] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const accountId = String(line.accountId || line.account_id || line.account?.id || '');
    if (!accountId) {
      return { ok: false, reason: `Line ${i + 1}: missing account id` };
    }
    const settingKey = accountIdToKey.get(accountId);
    if (!settingKey) {
      return {
        ok: false,
        reason: `Line ${i + 1}: local account ${accountId} is not linked to a default account setting key`
      };
    }
    const mapping = keyToRemote.get(settingKey);
    if (!mapping) {
      return {
        ok: false,
        reason: `Line ${i + 1}: no TradeStratix account mapping for key "${settingKey}"`
      };
    }
    mappedLines.push({
      account_id: mapping.remoteAccountId,
      debit: Number(line.debit ?? 0),
      credit: Number(line.credit ?? 0),
      description: line.description ?? null
    });
  }

  const sourceType = journal.sourceType ?? journal.source_type ?? 'journal';
  const sourceId = journal.sourceId ?? journal.source_id ?? journal.id;
  const idempotencyKey =
    journal.idempotencyKey ??
    journal.idempotency_key ??
    `journal:${journal.id}`;

  return {
    ok: true,
    payload: {
      transaction_date: asDateStr(journal.transactionDate ?? journal.transaction_date),
      memo: journal.memo ?? null,
      post: true,
      source_type: sourceType,
      source_id: sourceId,
      idempotency_key: idempotencyKey,
      lines: mappedLines
    }
  };
}

async function loadJournalForSync(organisationId: string, journalId: string) {
  const row = await prisma.journalEntry.findFirst({
    where: { id: journalId, organisationId },
    include: {
      lines: {
        include: { account: { select: { id: true, code: true, name: true } } },
        orderBy: { lineNo: 'asc' }
      }
    }
  });
  if (!row) throw httpError(404, 'Journal not found for sync');
  return row;
}

/**
 * Create (or return existing) SyncRecord for a local posted journal, then optionally process once.
 * Never throws for mapping/remote failures when processImmediately — records failed/skipped instead.
 */
export async function enqueueJournalSync(
  actor: AuthUser,
  journalInput: JournalLike | string,
  opts?: { processImmediately?: boolean }
) {
  const journalId = typeof journalInput === 'string' ? journalInput : journalInput.id;
  const journal =
    typeof journalInput === 'string'
      ? await loadJournalForSync(actor.organisationId, journalId)
      : journalInput.id
        ? await loadJournalForSync(actor.organisationId, journalInput.id).catch(async () => {
            // Fall back to provided shape if not yet readable (should be rare)
            return journalInput as any;
          })
        : journalInput;

  const idempotencyKey =
    (journal as any).idempotencyKey ??
    (journal as any).idempotency_key ??
    `journal:${journalId}`;

  const existing = await prisma.syncRecord.findUnique({
    where: {
      organisationId_idempotencyKey: {
        organisationId: actor.organisationId,
        idempotencyKey
      }
    }
  });
  if (existing) {
    if (opts?.processImmediately && (existing.status === 'pending' || existing.status === 'failed')) {
      return processSyncRecord(actor, existing.id);
    }
    return serialize(existing);
  }

  const mapped = await buildMappedPayload(actor.organisationId, journal as JournalLike);
  const sourceType =
    (journal as any).sourceType ?? (journal as any).source_type ?? 'journal';
  const sourceId =
    (journal as any).sourceId ?? (journal as any).source_id ?? journalId;

  let status: string = 'pending';
  let lastError: string | null = null;
  let requestPayload: TsJournalBody | Record<string, unknown>;

  if (!mapped.ok) {
    status = 'failed';
    lastError = mapped.reason;
    requestPayload = {
      error: mapped.reason,
      local_journal_id: journalId
    };
  } else {
    requestPayload = mapped.payload;
  }

  const created = await prisma.syncRecord.create({
    data: {
      id: shortId('sr'),
      organisationId: actor.organisationId,
      sourceType: String(sourceType),
      sourceId: String(sourceId),
      localJournalEntryId: journalId,
      idempotencyKey,
      direction: 'outbound',
      status,
      requestPayload: JSON.stringify(requestPayload),
      lastError,
      attemptCount: 0
    }
  });

  if (status !== 'pending') {
    return serialize(created);
  }

  if (opts?.processImmediately !== false) {
    return processSyncRecord(actor, created.id);
  }
  return serialize(created);
}

/** Safe wrapper: enqueue + process; never throws to journal callers. */
export async function syncJournalAfterCreate(
  actor: AuthUser,
  journal: JournalLike | string
): Promise<void> {
  try {
    await enqueueJournalSync(actor, journal, { processImmediately: true });
  } catch (err: any) {
    console.error('[integration] syncJournalAfterCreate failed', err?.message || err);
    try {
      const journalId = typeof journal === 'string' ? journal : journal.id;
      const idempotencyKey =
        typeof journal === 'string'
          ? `journal:${journalId}`
          : journal.idempotencyKey ||
            journal.idempotency_key ||
            `journal:${journalId}`;
      await prisma.syncRecord.upsert({
        where: {
          organisationId_idempotencyKey: {
            organisationId: actor.organisationId,
            idempotencyKey
          }
        },
        create: {
          id: shortId('sr'),
          organisationId: actor.organisationId,
          sourceType:
            typeof journal === 'string'
              ? 'journal'
              : String(journal.sourceType || journal.source_type || 'journal'),
          sourceId:
            typeof journal === 'string'
              ? journalId
              : String(journal.sourceId || journal.source_id || journalId),
          localJournalEntryId: journalId,
          idempotencyKey,
          direction: 'outbound',
          status: 'failed',
          requestPayload: JSON.stringify({ local_journal_id: journalId }),
          lastError: err?.message || 'enqueue failed',
          attemptCount: 0
        },
        update: {
          status: 'failed',
          lastError: err?.message || 'enqueue failed'
        }
      });
    } catch (inner) {
      console.error('[integration] failed to persist sync failure', inner);
    }
  }
}

export async function processSyncRecord(actor: AuthUser, syncId: string) {
  const record = await prisma.syncRecord.findFirst({
    where: { id: syncId, organisationId: actor.organisationId }
  });
  if (!record) throw httpError(404, 'Sync record not found');
  if (record.status === 'synced') return serialize(record);
  if (record.status === 'skipped') return serialize(record);

  let payload: TsJournalBody;
  try {
    payload = JSON.parse(record.requestPayload) as TsJournalBody;
  } catch {
    const failed = await prisma.syncRecord.update({
      where: { id: record.id },
      data: {
        status: 'failed',
        lastError: 'Invalid request payload JSON',
        lastAttemptAt: new Date(),
        attemptCount: { increment: 1 }
      }
    });
    return serialize(failed);
  }

  if (!payload.lines || !payload.idempotency_key) {
    const failed = await prisma.syncRecord.update({
      where: { id: record.id },
      data: {
        status: 'failed',
        lastError: record.lastError || 'Payload missing lines or idempotency_key',
        lastAttemptAt: new Date(),
        attemptCount: { increment: 1 }
      }
    });
    return serialize(failed);
  }

  await prisma.syncRecord.update({
    where: { id: record.id },
    data: {
      attemptCount: { increment: 1 },
      lastAttemptAt: new Date(),
      lastError: null
    }
  });

  try {
    const client = getTradeStratixClient();
    let token: string;
    let baseUrl: string;
    let branchId: string | null = null;

    if (getIntegrationMode() === 'mock') {
      baseUrl = defaultTradeStratixBaseUrl();
      try {
        const creds = await getConnectionCredsForSync(actor.organisationId);
        baseUrl = creds.row.baseUrl;
        branchId = creds.row.branchIdRemote;
        token = await client.login(baseUrl, creds.row.username!, creds.password);
      } catch {
        token = await client.login(baseUrl, 'mock', 'mock');
      }
    } else {
      const creds = await getConnectionCredsForSync(actor.organisationId);
      baseUrl = creds.row.baseUrl;
      branchId = creds.row.branchIdRemote;
      token = await client.login(baseUrl, creds.row.username!, creds.password);
    }

    const result = await client.createJournal(token, baseUrl, payload, branchId);
    const synced = await prisma.syncRecord.update({
      where: { id: record.id },
      data: {
        status: 'synced',
        remoteJournalId: result.id,
        remoteEntryNumber: result.entry_number ?? null,
        responsePayload: JSON.stringify(result.raw ?? result),
        lastError: null
      }
    });
    return serialize(synced);
  } catch (err: any) {
    const failed = await prisma.syncRecord.update({
      where: { id: record.id },
      data: {
        status: 'failed',
        lastError: err?.message || 'Remote journal create failed',
        responsePayload: err?.message ? JSON.stringify({ error: err.message }) : null
      }
    });
    return serialize(failed);
  }
}

export async function syncPending(actor: AuthUser, limit = 20) {
  const take = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const pending = await prisma.syncRecord.findMany({
    where: {
      organisationId: actor.organisationId,
      status: { in: ['pending', 'failed'] }
    },
    orderBy: { createdAt: 'asc' },
    take
  });
  const results = [];
  for (const row of pending) {
    results.push(await processSyncRecord(actor, row.id));
  }
  return { processed: results.length, records: results };
}

export async function listSyncRecords(
  actor: AuthUser,
  opts?: { status?: string; source_type?: string; limit?: number }
) {
  const take = Math.min(Math.max(Number(opts?.limit) || 50, 1), 200);
  const rows = await prisma.syncRecord.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.status ? { status: opts.status } : {}),
      ...(opts?.source_type ? { sourceType: opts.source_type } : {})
    },
    orderBy: { createdAt: 'desc' },
    take
  });
  return serialize(rows);
}

export async function retrySync(actor: AuthUser, id: string) {
  const record = await prisma.syncRecord.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!record) throw httpError(404, 'Sync record not found');
  if (record.status === 'synced') return serialize(record);

  // Rebuild payload from local journal when previous mapping failed
  if (record.localJournalEntryId) {
    try {
      const journal = await loadJournalForSync(
        actor.organisationId,
        record.localJournalEntryId
      );
      const mapped = await buildMappedPayload(actor.organisationId, journal as any);
      if (mapped.ok) {
        await prisma.syncRecord.update({
          where: { id: record.id },
          data: {
            status: 'pending',
            requestPayload: JSON.stringify(mapped.payload),
            lastError: null
          }
        });
      } else {
        await prisma.syncRecord.update({
          where: { id: record.id },
          data: {
            status: 'failed',
            lastError: mapped.reason,
            requestPayload: JSON.stringify({
              error: mapped.reason,
              local_journal_id: record.localJournalEntryId
            })
          }
        });
        return serialize(
          await prisma.syncRecord.findFirstOrThrow({ where: { id: record.id } })
        );
      }
    } catch (err: any) {
      // Keep existing payload and attempt process
      console.warn('[integration] retry rebuild skipped', err?.message);
    }
  } else {
    await prisma.syncRecord.update({
      where: { id: record.id },
      data: { status: 'pending', lastError: null }
    });
  }

  return processSyncRecord(actor, id);
}
