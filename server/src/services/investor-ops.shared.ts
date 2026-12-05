import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import { httpError, nextOrgCode, pick, shortId } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

export const unitHolderSelect = {
  id: true,
  accountNumber: true,
  unitBalance: true,
  status: true,
  investorId: true,
  fundId: true,
  investor: { select: { id: true, code: true, fullName: true } },
  fund: { select: { id: true, code: true, name: true, baseCurrency: true, outstandingUnits: true } }
} as const;

export async function recordApproval(
  organisationId: string,
  entityType: string,
  entityId: string,
  action: string,
  actorUserId: string,
  comment?: string | null,
  tx?: Prisma.TransactionClient
) {
  const db = tx ?? prisma;
  await db.approvalRecord.create({
    data: {
      id: shortId('apr'),
      organisationId,
      entityType,
      entityId,
      action,
      actorUserId,
      comment: comment ?? null
    }
  });
}

/** Resolve unit holder by id, or find/create from investorId + fundId. */
export async function resolveOrCreateUnitHolder(
  actor: AuthUser,
  body: Record<string, any>,
  tx?: Prisma.TransactionClient
) {
  const db: DbClient = tx ?? prisma;
  const unitHolderId = (pick(body, 'unit_holder_id', 'unitHolderId') as string) || '';
  if (unitHolderId) {
    const uh = await db.unitHolder.findFirst({
      where: { id: unitHolderId, organisationId: actor.organisationId },
      select: unitHolderSelect
    });
    if (!uh) throw httpError(400, 'Unit holder not found');
    return uh;
  }

  const investorId = requireId(pick(body, 'investor_id', 'investorId'), 'investor_id');
  const fundId = requireId(pick(body, 'fund_id', 'fundId'), 'fund_id');

  const investor = await db.investor.findFirst({
    where: { id: investorId, organisationId: actor.organisationId }
  });
  if (!investor) throw httpError(400, 'Investor not found');

  const fund = await db.fund.findFirst({
    where: { id: fundId, organisationId: actor.organisationId }
  });
  if (!fund) throw httpError(400, 'Fund not found');

  const existing = await db.unitHolder.findFirst({
    where: { investorId, fundId, organisationId: actor.organisationId },
    select: unitHolderSelect
  });
  if (existing) return existing;

  const accountNumber = await nextOrgCode(actor.organisationId, 'unitHolder', 'UHA');
  return db.unitHolder.create({
    data: {
      id: shortId('uha'),
      organisationId: actor.organisationId,
      investorId,
      fundId,
      accountNumber,
      unitBalance: new Prisma.Decimal(0),
      status: 'active'
    },
    select: unitHolderSelect
  });
}

function requireId(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw httpError(400, `${field} or unit_holder_id is required`);
  }
  return value.trim();
}

export async function writeInvestorLedger(
  db: DbClient,
  input: {
    organisationId: string;
    unitHolderId: string;
    entryDate: Date;
    entryType: string;
    sourceType: string;
    sourceId: string;
    unitsDelta: Prisma.Decimal;
    amountDelta: Prisma.Decimal;
    balanceUnitsAfter: Prisma.Decimal;
    memo?: string | null;
  }
) {
  await db.investorLedgerEntry.create({
    data: {
      id: shortId('ile'),
      organisationId: input.organisationId,
      unitHolderId: input.unitHolderId,
      entryDate: input.entryDate,
      entryType: input.entryType,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      unitsDelta: input.unitsDelta,
      amountDelta: input.amountDelta,
      balanceUnitsAfter: input.balanceUnitsAfter,
      memo: input.memo ?? null
    }
  });
}

export function assertNotSelfApprove(createdById: string | null | undefined, actorId: string) {
  if (createdById && createdById === actorId) {
    throw httpError(403, 'Maker-checker: you cannot approve a record you created');
  }
}

export function allocationPaidStatus(
  amountCalledOrDue: Prisma.Decimal,
  amountPaid: Prisma.Decimal
): 'pending' | 'partial' | 'paid' {
  if (amountPaid.lessThanOrEqualTo(0)) return 'pending';
  if (amountPaid.greaterThanOrEqualTo(amountCalledOrDue)) return 'paid';
  return 'partial';
}

export function parentPaymentStatus(
  allocations: Array<{ amountDue: Prisma.Decimal; amountPaid: Prisma.Decimal }>
): 'approved' | 'processing' | 'partially_paid' | 'completed' {
  if (!allocations.length) return 'approved';
  const allPaid = allocations.every((a) => a.amountPaid.greaterThanOrEqualTo(a.amountDue));
  if (allPaid) return 'completed';
  const anyPaid = allocations.some((a) => a.amountPaid.greaterThan(0));
  if (anyPaid) {
    const someUnpaid = allocations.some((a) => a.amountPaid.lessThan(a.amountDue));
    return someUnpaid ? 'partially_paid' : 'completed';
  }
  return 'processing';
}
