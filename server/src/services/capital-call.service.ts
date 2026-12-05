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

const callInclude = {
  fund: { select: { id: true, code: true, name: true, baseCurrency: true } },
  allocations: {
    include: { unitHolder: { select: unitHolderSelect } },
    orderBy: { createdAt: 'asc' as const }
  }
} as const;

async function loadCall(organisationId: string, id: string) {
  const row = await prisma.capitalCall.findFirst({
    where: { id, organisationId },
    include: callInclude
  });
  if (!row) throw httpError(404, 'Capital call not found');
  return row;
}

export async function listCapitalCalls(
  actor: AuthUser,
  opts?: { status?: string; fund_id?: string; q?: string }
) {
  const q = opts?.q?.trim();
  const rows = await prisma.capitalCall.findMany({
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
    include: callInclude,
    orderBy: { createdAt: 'desc' }
  });
  return serialize(rows);
}

export async function getCapitalCall(actor: AuthUser, id: string) {
  return serialize(await loadCall(actor.organisationId, id));
}

export async function createCapitalCall(actor: AuthUser, body: Record<string, any>) {
  const fundId = requireString(pick(body, 'fund_id', 'fundId'), 'fund_id');
  const fund = await prisma.fund.findFirst({
    where: { id: fundId, organisationId: actor.organisationId }
  });
  if (!fund) throw httpError(400, 'Fund not found');

  const callDate = optionalDate(pick(body, 'call_date', 'callDate'));
  if (!callDate) throw httpError(400, 'call_date is required');
  const dueDate = optionalDate(pick(body, 'due_date', 'dueDate'));

  const allocationsRaw = pick(body, 'allocations');
  if (!Array.isArray(allocationsRaw) || allocationsRaw.length === 0) {
    throw httpError(400, 'allocations array is required');
  }

  const resolved: Array<{ unitHolderId: string; amountCalled: Prisma.Decimal }> = [];
  let total = new Prisma.Decimal(0);
  for (const row of allocationsRaw) {
    const uh = await resolveOrCreateUnitHolder(actor, {
      ...row,
      fund_id: fundId,
      fundId
    });
    if (uh.fundId !== fundId) {
      throw httpError(400, 'Allocation unit holder must belong to the capital call fund');
    }
    const amountCalled = optionalDecimal(pick(row, 'amount_called', 'amountCalled', 'amount'));
    if (amountCalled == null || amountCalled.lessThanOrEqualTo(0)) {
      throw httpError(400, 'Each allocation needs a positive amount_called');
    }
    resolved.push({ unitHolderId: uh.id, amountCalled });
    total = total.add(amountCalled);
  }

  const totalOverride = optionalDecimal(pick(body, 'total_amount', 'totalAmount'));
  const totalAmount = totalOverride ?? total.toDecimalPlaces(2);
  const code = await nextOrgCode(actor.organisationId, 'capitalCall', 'CALL');

  try {
    const created = await prisma.capitalCall.create({
      data: {
        id: shortId('call'),
        organisationId: actor.organisationId,
        fundId,
        code,
        callDate,
        ...(dueDate !== undefined ? { dueDate } : {}),
        totalAmount,
        status: 'draft',
        memo: (pick(body, 'memo') as string) || null,
        createdById: actor.id,
        allocations: {
          create: resolved.map((a) => ({
            id: shortId('cca'),
            unitHolderId: a.unitHolderId,
            amountCalled: a.amountCalled,
            amountPaid: new Prisma.Decimal(0),
            status: 'pending'
          }))
        }
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'capital_calls',
      entityType: 'CapitalCall',
      entityId: created.id,
      summary: `Created capital call draft ${code}`
    });

    return serialize(await loadCall(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Capital call code already exists');
    throw err;
  }
}

export async function submitCapitalCall(actor: AuthUser, id: string) {
  const existing = await prisma.capitalCall.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Capital call not found');
  if (existing.status !== 'draft') throw httpError(400, 'Only draft capital calls can be submitted');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.capitalCall.update({
      where: { id },
      data: { status: 'pending_approval', submittedById: actor.id, submittedAt: now }
    });
    await recordApproval(actor.organisationId, 'capital_call', id, 'submit', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'submit',
    module: 'capital_calls',
    entityType: 'CapitalCall',
    entityId: id,
    summary: `Submitted ${existing.code} for approval`
  });

  return serialize(await loadCall(actor.organisationId, id));
}

export async function approveCapitalCall(actor: AuthUser, id: string) {
  const existing = await prisma.capitalCall.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Capital call not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending capital calls can be approved');
  }
  assertNotSelfApprove(existing.createdById, actor.id);

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.capitalCall.update({
      where: { id },
      data: { status: 'approved', approvedById: actor.id, approvedAt: now }
    });
    await recordApproval(actor.organisationId, 'capital_call', id, 'approve', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'approve',
    module: 'capital_calls',
    entityType: 'CapitalCall',
    entityId: id,
    summary: `Approved ${existing.code}`
  });

  return serialize(await loadCall(actor.organisationId, id));
}

export async function rejectCapitalCall(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.capitalCall.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Capital call not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending capital calls can be rejected');
  }
  const reason = String(pick(body, 'reason', 'rejection_reason', 'rejectionReason') ?? '').trim();
  if (!reason) throw httpError(400, 'rejection reason is required');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.capitalCall.update({
      where: { id },
      data: {
        status: 'rejected',
        rejectedById: actor.id,
        rejectedAt: now,
        rejectionReason: reason
      }
    });
    await recordApproval(actor.organisationId, 'capital_call', id, 'reject', actor.id, reason, tx);
  });

  await writeAudit({
    user: actor,
    action: 'reject',
    module: 'capital_calls',
    entityType: 'CapitalCall',
    entityId: id,
    summary: `Rejected ${existing.code}`
  });

  return serialize(await loadCall(actor.organisationId, id));
}

export async function payCapitalCallAllocation(
  actor: AuthUser,
  callId: string,
  allocId: string,
  body: Record<string, any>
) {
  const call = await prisma.capitalCall.findFirst({
    where: { id: callId, organisationId: actor.organisationId },
    include: { allocations: true }
  });
  if (!call) throw httpError(404, 'Capital call not found');
  if (!['approved', 'processing', 'partially_paid'].includes(call.status)) {
    throw httpError(400, 'Capital call must be approved before recording payments');
  }

  const alloc = call.allocations.find((a) => a.id === allocId);
  if (!alloc) throw httpError(404, 'Allocation not found');

  const amount = optionalDecimal(pick(body, 'amount'));
  if (amount == null || amount.lessThanOrEqualTo(0)) {
    throw httpError(400, 'amount must be a positive number');
  }
  const remaining = alloc.amountCalled.sub(alloc.amountPaid);
  if (amount.greaterThan(remaining)) {
    throw httpError(400, 'Payment exceeds remaining amount called');
  }

  const accounts = await requireAccountKeys(actor.organisationId, [
    'cash_settlement',
    'capital_contribution'
  ]);

  let journalIdForSync: string | null = null;

  await prisma.$transaction(async (tx) => {
    const currentAmountPaid = alloc.amountPaid;
    const newPaid = currentAmountPaid.add(amount);
    const allocStatus = allocationPaidStatus(alloc.amountCalled, newPaid);

    // Optimistic lock on amountPaid to prevent concurrent over-pay
    const paidClaim = await tx.capitalCallAllocation.updateMany({
      where: { id: allocId, amountPaid: currentAmountPaid },
      data: { amountPaid: newPaid, status: allocStatus }
    });
    if (paidClaim.count === 0) {
      throw httpError(409, 'Payment conflict — allocation was updated concurrently');
    }

    const journal = await createBalancedJournal(
      actor,
      {
        transactionDate: call.callDate,
        memo: `Capital contribution ${call.code}`,
        sourceType: 'capital_call_allocation',
        sourceId: `${allocId}:${newPaid.toString()}`,
        idempotencyKey: `capital_call_pay:${allocId}:${newPaid.toString()}`,
        currencyCode: 'NGN',
        lines: [
          {
            accountId: accounts.cash_settlement.accountId,
            debit: amount,
            description: `Capital call receipt ${call.code}`
          },
          {
            accountId: accounts.capital_contribution.accountId,
            credit: amount,
            description: `Capital contribution ${call.code}`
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
        entryDate: call.callDate,
        entryType: 'contribution',
        sourceType: 'capital_call_allocation',
        sourceId: allocId,
        unitsDelta: new Prisma.Decimal(0),
        amountDelta: amount,
        balanceUnitsAfter: uh.unitBalance,
        memo: `Contribution toward ${call.code}`
      });
    }

    const allAllocs = await tx.capitalCallAllocation.findMany({ where: { capitalCallId: callId } });
    const parentStatus = parentPaymentStatus(
      allAllocs.map((a) => ({ amountDue: a.amountCalled, amountPaid: a.amountPaid }))
    );

    await tx.capitalCall.update({
      where: { id: callId },
      data: { status: parentStatus }
    });

    await recordApproval(
      actor.organisationId,
      'capital_call',
      callId,
      'post',
      actor.id,
      `Paid ${amount.toString()} on allocation ${allocId}`,
      tx
    );
  });

  await writeAudit({
    user: actor,
    action: 'post',
    module: 'capital_calls',
    entityType: 'CapitalCallAllocation',
    entityId: allocId,
    summary: `Recorded contribution ${amount.toString()} on ${call.code}`
  });

  if (journalIdForSync) {
    await syncJournalAfterCreate(actor, journalIdForSync);
  }

  return serialize(await loadCall(actor.organisationId, callId));
}
