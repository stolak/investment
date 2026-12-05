import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import {
  httpError,
  nextOrgCode,
  roundMoney,
  serialize,
  shortId,
  toDec
} from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

const journalInclude = {
  lines: {
    include: { account: { select: { id: true, code: true, name: true, accountType: true } } },
    orderBy: { lineNo: 'asc' as const }
  }
};

export type JournalLineInput = {
  accountId: string;
  debit?: number | string | Prisma.Decimal;
  credit?: number | string | Prisma.Decimal;
  description?: string | null;
};

export async function createBalancedJournal(
  actor: AuthUser,
  input: {
    transactionDate: Date;
    memo?: string | null;
    sourceType?: string | null;
    sourceId?: string | null;
    idempotencyKey?: string | null;
    currencyCode?: string;
    lines: JournalLineInput[];
  },
  tx?: Prisma.TransactionClient
) {
  const db: DbClient = tx ?? prisma;

  if (input.idempotencyKey) {
    const existing = await db.journalEntry.findFirst({
      where: {
        organisationId: actor.organisationId,
        idempotencyKey: input.idempotencyKey
      },
      include: journalInclude
    });
    if (existing) return serialize(existing);
  }

  if (!input.lines || input.lines.length < 2) {
    throw httpError(400, 'Journal requires at least 2 lines');
  }

  let debitSum = new Prisma.Decimal(0);
  let creditSum = new Prisma.Decimal(0);
  const normalized = input.lines.map((line, idx) => {
    if (!line.accountId) throw httpError(400, `Line ${idx + 1}: accountId is required`);
    const debit = toDec(line.debit ?? 0).toDecimalPlaces(2);
    const credit = toDec(line.credit ?? 0).toDecimalPlaces(2);
    if (debit.lessThan(0) || credit.lessThan(0)) {
      throw httpError(400, `Line ${idx + 1}: debit/credit cannot be negative`);
    }
    if (debit.isZero() && credit.isZero()) {
      throw httpError(400, `Line ${idx + 1}: debit or credit must be non-zero`);
    }
    if (!debit.isZero() && !credit.isZero()) {
      throw httpError(400, `Line ${idx + 1}: provide either debit or credit, not both`);
    }
    debitSum = debitSum.add(debit);
    creditSum = creditSum.add(credit);
    return {
      accountId: line.accountId,
      debit,
      credit,
      description: line.description ?? null,
      lineNo: idx + 1
    };
  });

  if (roundMoney(debitSum.toNumber()) !== roundMoney(creditSum.toNumber())) {
    throw httpError(400, 'Journal is not balanced: sum of debits must equal sum of credits');
  }

  const accountIds = [...new Set(normalized.map((l) => l.accountId))];
  const accounts = await db.glAccount.findMany({
    where: {
      organisationId: actor.organisationId,
      id: { in: accountIds },
      isActive: true
    }
  });
  if (accounts.length !== accountIds.length) {
    throw httpError(400, 'One or more GL accounts are invalid');
  }

  const entryNumber = await nextOrgCode(actor.organisationId, 'journal', 'JE');
  const now = new Date();
  const txnDate = input.transactionDate;

  const created = await db.journalEntry.create({
    data: {
      id: shortId('je'),
      organisationId: actor.organisationId,
      entryNumber,
      entryDate: txnDate,
      transactionDate: txnDate,
      memo: input.memo ?? null,
      status: 'posted',
      sourceType: input.sourceType ?? null,
      sourceId: input.sourceId ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
      currencyCode: input.currencyCode || 'NGN',
      postedAt: now,
      postedById: actor.id,
      createdById: actor.id,
      lines: {
        create: normalized.map((l) => ({
          id: shortId('jl'),
          accountId: l.accountId,
          lineNo: l.lineNo,
          description: l.description,
          debit: l.debit,
          credit: l.credit
        }))
      }
    },
    include: journalInclude
  });

  if (!tx) {
    await writeAudit({
      user: actor,
      action: 'post',
      module: 'accounting',
      entityType: 'JournalEntry',
      entityId: created.id,
      summary: `Posted journal ${entryNumber}`
    });
  }

  return serialize(created);
}

export async function listJournals(
  actor: AuthUser,
  opts?: { q?: string; status?: string; source_type?: string }
) {
  const q = opts?.q?.trim();
  const rows = await prisma.journalEntry.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.status ? { status: opts.status } : {}),
      ...(opts?.source_type ? { sourceType: opts.source_type } : {}),
      ...(q
        ? {
            OR: [
              { entryNumber: { contains: q } },
              { memo: { contains: q } },
              { sourceType: { contains: q } }
            ]
          }
        : {})
    },
    include: journalInclude,
    orderBy: { createdAt: 'desc' }
  });
  return serialize(rows);
}

export async function getJournal(actor: AuthUser, id: string) {
  const row = await prisma.journalEntry.findFirst({
    where: { id, organisationId: actor.organisationId },
    include: journalInclude
  });
  if (!row) throw httpError(404, 'Journal not found');
  return serialize(row);
}
