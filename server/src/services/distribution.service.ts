import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import {
  httpError,
  nextOrgCode,
  optionalDate,
  optionalDecimal,
  pick,
  requireString,
  serialize,
  shortId
} from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';
import { createBalancedJournal } from './journal.service.js';
import { syncJournalAfterCreate } from './sync.service.js';
import { requireAccountKeys } from './default-account.service.js';
import {
  allocationPaidStatus,
  assertNotSelfApprove,
  parentPaymentStatus,
  recordApproval,
  resolveOrCreateUnitHolder,
  unitHolderSelect,
  writeInvestorLedger
} from './investor-ops.shared.js';

const distInclude = {
  fund: { select: { id: true, code: true, name: true, baseCurrency: true } },
  allocations: {
    include: { unitHolder: { select: unitHolderSelect } },
    orderBy: { createdAt: 'asc' as const }
  }
} as const;

async function loadDist(organisationId: string, id: string) {
  const row = await prisma.distribution.findFirst({
    where: { id, organisationId },
    include: distInclude
  });
  if (!row) throw httpError(404, 'Distribution not found');
  return row;
}

export async function listDistributions(
  actor: AuthUser,
  opts?: { status?: string; fund_id?: string; q?: string }
) {
  const q = opts?.q?.trim();
  const rows = await prisma.distribution.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.status ? { status: opts.status } : {}),
      ...(opts?.fund_id ? { fundId: opts.fund_id } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q } },
              { memo: { contains: q } },
              { fund: { code: { contains: q } } }
            ]
          }
        : {})
    },
    include: distInclude,
    orderBy: { createdAt: 'desc' }
  });
  return serialize(rows);
}

export async function getDistribution(actor: AuthUser, id: string) {
  return serialize(await loadDist(actor.organisationId, id));
}

export async function createDistribution(actor: AuthUser, body: Record<string, any>) {
  const fundId = requireString(pick(body, 'fund_id', 'fundId'), 'fund_id');
  const fund = await prisma.fund.findFirst({
    where: { id: fundId, organisationId: actor.organisationId }
  });
  if (!fund) throw httpError(400, 'Fund not found');

  const distributionDate = optionalDate(pick(body, 'distribution_date', 'distributionDate'));
  if (!distributionDate) throw httpError(400, 'distribution_date is required');

  const allocationsRaw = pick(body, 'allocations');
  if (!Array.isArray(allocationsRaw) || allocationsRaw.length === 0) {
    throw httpError(400, 'allocations array is required');
  }

  const resolved: Array<{ unitHolderId: string; amount: Prisma.Decimal }> = [];
  let total = new Prisma.Decimal(0);
  for (const row of allocationsRaw) {
    const uh = await resolveOrCreateUnitHolder(actor, {
      ...row,
      fund_id: fundId,
      fundId
    });
    if (uh.fundId !== fundId) {
      throw httpError(400, 'Allocation unit holder must belong to the distribution fund');
    }
    const amount = optionalDecimal(pick(row, 'amount', 'amount_called', 'amountCalled'));
    if (amount == null || amount.lessThanOrEqualTo(0)) {
      throw httpError(400, 'Each allocation needs a positive amount');
    }
    resolved.push({ unitHolderId: uh.id, amount });
    total = total.add(amount);
  }

  const totalOverride = optionalDecimal(pick(body, 'total_amount', 'totalAmount'));
  const totalAmount = totalOverride ?? total.toDecimalPlaces(2);
  const code = await nextOrgCode(actor.organisationId, 'distribution', 'DIST');

  try {
    const created = await prisma.distribution.create({
      data: {
        id: shortId('dist'),
        organisationId: actor.organisationId,
        fundId,
        code,
        distributionDate,
        totalAmount,
        status: 'draft',
        memo: (pick(body, 'memo') as string) || null,
        createdById: actor.id,
        allocations: {
          create: resolved.map((a) => ({
            id: shortId('dsa'),
            unitHolderId: a.unitHolderId,
            amount: a.amount,
            amountPaid: new Prisma.Decimal(0),
            status: 'pending'
          }))
        }
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'distributions',
      entityType: 'Distribution',
      entityId: created.id,
      summary: `Created distribution draft ${code}`
    });

    return serialize(await loadDist(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Distribution code already exists');
    throw err;
  }
}

export async function submitDistribution(actor: AuthUser, id: string) {
  const existing = await prisma.distribution.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Distribution not found');
  if (existing.status !== 'draft') throw httpError(400, 'Only draft distributions can be submitted');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.distribution.update({
      where: { id },
      data: { status: 'pending_approval', submittedById: actor.id, submittedAt: now }
    });
    await recordApproval(actor.organisationId, 'distribution', id, 'submit', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'submit',
    module: 'distributions',
    entityType: 'Distribution',
    entityId: id,
    summary: `Submitted ${existing.code} for approval`
  });

  return serialize(await loadDist(actor.organisationId, id));
}

export async function approveDistribution(actor: AuthUser, id: string) {
  const existing = await prisma.distribution.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Distribution not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending distributions can be approved');
  }
  assertNotSelfApprove(existing.createdById, actor.id);

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.distribution.update({
      where: { id },
      data: { status: 'approved', approvedById: actor.id, approvedAt: now }
    });
    await recordApproval(actor.organisationId, 'distribution', id, 'approve', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'approve',
    module: 'distributions',
    entityType: 'Distribution',
    entityId: id,
    summary: `Approved ${existing.code}`
  });

  return serialize(await loadDist(actor.organisationId, id));
}

export async function rejectDistribution(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.distribution.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Distribution not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending distributions can be rejected');
  }
  const reason = String(pick(body, 'reason', 'rejection_reason', 'rejectionReason') ?? '').trim();
  if (!reason) throw httpError(400, 'rejection reason is required');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.distribution.update({
      where: { id },
      data: {
        status: 'rejected',
        rejectedById: actor.id,
        rejectedAt: now,
        rejectionReason: reason
      }
    });
    await recordApproval(actor.organisationId, 'distribution', id, 'reject', actor.id, reason, tx);
  });

  await writeAudit({
    user: actor,
    action: 'reject',
    module: 'distributions',
    entityType: 'Distribution',
    entityId: id,
    summary: `Rejected ${existing.code}`
  });

  return serialize(await loadDist(actor.organisationId, id));
}

export async function payDistributionAllocation(
  actor: AuthUser,
  distId: string,
  allocId: string,
  body: Record<string, any>
) {
  const dist = await prisma.distribution.findFirst({
    where: { id: distId, organisationId: actor.organisationId },
    include: { allocations: true }
  });
  if (!dist) throw httpError(404, 'Distribution not found');
  if (!['approved', 'processing', 'partially_paid'].includes(dist.status)) {
    throw httpError(400, 'Distribution must be approved before recording payments');
  }

  const alloc = dist.allocations.find((a) => a.id === allocId);
  if (!alloc) throw httpError(404, 'Allocation not found');

  const amount = optionalDecimal(pick(body, 'amount'));
  if (amount == null || amount.lessThanOrEqualTo(0)) {
    throw httpError(400, 'amount must be a positive number');
  }
  const remaining = alloc.amount.sub(alloc.amountPaid);
  if (amount.greaterThan(remaining)) {
    throw httpError(400, 'Payment exceeds remaining allocation amount');
  }

  const accounts = await requireAccountKeys(actor.organisationId, [
    'cash_settlement',
    'distribution_expense'
  ]);

  let journalIdForSync: string | null = null;

  await prisma.$transaction(async (tx) => {
    const currentAmountPaid = alloc.amountPaid;
    const newPaid = currentAmountPaid.add(amount);
    const allocStatus = allocationPaidStatus(alloc.amount, newPaid);

    // Optimistic lock on amountPaid to prevent concurrent over-pay
    const paidClaim = await tx.distributionAllocation.updateMany({
      where: { id: allocId, amountPaid: currentAmountPaid },
      data: { amountPaid: newPaid, status: allocStatus }
    });
    if (paidClaim.count === 0) {
      throw httpError(409, 'Payment conflict — allocation was updated concurrently');
    }

    const journal = await createBalancedJournal(
      actor,
      {
        transactionDate: dist.distributionDate,
        memo: `Distribution payment ${dist.code}`,
        sourceType: 'distribution_allocation',
        sourceId: `${allocId}:${newPaid.toString()}`,
        idempotencyKey: `distribution_pay:${allocId}:${newPaid.toString()}`,
        currencyCode: 'NGN',
        lines: [
          {
            accountId: accounts.distribution_expense.accountId,
            debit: amount,
            description: `Distribution expense ${dist.code}`
          },
          {
            accountId: accounts.cash_settlement.accountId,
            credit: amount,
            description: `Distribution cash ${dist.code}`
          }
        ]
      },
      tx
    );
    journalIdForSync = (journal as any).id as string;

    const uh = await tx.unitHolder.findFirst({ where: { id: alloc.unitHolderId } });
    if (uh) {
      await writeInvestorLedger(tx, {
        organisationId: actor.organisationId,
        unitHolderId: uh.id,
        entryDate: dist.distributionDate,
        entryType: 'distribution',
        sourceType: 'distribution_allocation',
        sourceId: allocId,
        unitsDelta: new Prisma.Decimal(0),
        amountDelta: amount.neg(),
        balanceUnitsAfter: uh.unitBalance,
        memo: `Distribution from ${dist.code}`
      });
    }

    const allAllocs = await tx.distributionAllocation.findMany({
      where: { distributionId: distId }
    });
    const parentStatus = parentPaymentStatus(
      allAllocs.map((a) => ({ amountDue: a.amount, amountPaid: a.amountPaid }))
    );

    await tx.distribution.update({
      where: { id: distId },
      data: { status: parentStatus }
    });

    await recordApproval(
      actor.organisationId,
      'distribution',
      distId,
      'post',
      actor.id,
      `Paid ${amount.toString()} on allocation ${allocId}`,
      tx
    );
  });

  await writeAudit({
    user: actor,
    action: 'post',
    module: 'distributions',
    entityType: 'DistributionAllocation',
    entityId: allocId,
    summary: `Paid distribution ${amount.toString()} on ${dist.code}`
  });

  if (journalIdForSync) {
    await syncJournalAfterCreate(actor, journalIdForSync);
  }

  return serialize(await loadDist(actor.organisationId, distId));
}
