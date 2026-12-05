import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import {
  httpError,
  nextOrgCode,
  optionalDate,
  optionalDecimal,
  pick,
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
  unitHolderSelect,
  writeInvestorLedger
} from './investor-ops.shared.js';

const divInclude = {
  fund: { select: { id: true, code: true, name: true, baseCurrency: true } },
  asset: { select: { id: true, code: true, name: true } },
  entitlements: {
    include: { unitHolder: { select: unitHolderSelect } },
    orderBy: { createdAt: 'asc' as const }
  }
} as const;

async function loadDiv(organisationId: string, id: string) {
  const row = await prisma.dividendDeclaration.findFirst({
    where: { id, organisationId },
    include: divInclude
  });
  if (!row) throw httpError(404, 'Dividend declaration not found');
  return row;
}

export async function listDividends(
  actor: AuthUser,
  opts?: { status?: string; fund_id?: string; q?: string }
) {
  const q = opts?.q?.trim();
  const rows = await prisma.dividendDeclaration.findMany({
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
    include: divInclude,
    orderBy: { createdAt: 'desc' }
  });
  return serialize(rows);
}

export async function getDividend(actor: AuthUser, id: string) {
  return serialize(await loadDiv(actor.organisationId, id));
}

export async function createDividend(actor: AuthUser, body: Record<string, any>) {
  const fundId = ((pick(body, 'fund_id', 'fundId') as string) || '').trim();
  const assetId = ((pick(body, 'asset_id', 'assetId') as string) || '') || null;
  if (!fundId) {
    throw httpError(400, 'fund_id is required (asset-only dividends are not supported)');
  }

  {
    const fund = await prisma.fund.findFirst({
      where: { id: fundId, organisationId: actor.organisationId }
    });
    if (!fund) throw httpError(400, 'Fund not found');
  }
  if (assetId) {
    const asset = await prisma.asset.findFirst({
      where: { id: assetId, organisationId: actor.organisationId }
    });
    if (!asset) throw httpError(400, 'Asset not found');
  }

  const declarationDate = optionalDate(pick(body, 'declaration_date', 'declarationDate'));
  if (!declarationDate) throw httpError(400, 'declaration_date is required');
  const recordDate = optionalDate(pick(body, 'record_date', 'recordDate'));
  const paymentDate = optionalDate(pick(body, 'payment_date', 'paymentDate'));

  const amountPerUnit = optionalDecimal(pick(body, 'amount_per_unit', 'amountPerUnit'));
  if (amountPerUnit == null || amountPerUnit.lessThanOrEqualTo(0)) {
    throw httpError(400, 'amount_per_unit must be a positive number');
  }

  const code = await nextOrgCode(actor.organisationId, 'dividend', 'DIV');

  try {
    const created = await prisma.dividendDeclaration.create({
      data: {
        id: shortId('div'),
        organisationId: actor.organisationId,
        fundId,
        assetId,
        code,
        declarationDate,
        ...(recordDate !== undefined ? { recordDate } : {}),
        ...(paymentDate !== undefined ? { paymentDate } : {}),
        amountPerUnit,
        status: 'draft',
        memo: (pick(body, 'memo') as string) || null,
        createdById: actor.id
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'dividends',
      entityType: 'DividendDeclaration',
      entityId: created.id,
      summary: `Created dividend draft ${code}`
    });

    return serialize(await loadDiv(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Dividend code already exists');
    throw err;
  }
}

export async function submitDividend(actor: AuthUser, id: string) {
  const existing = await prisma.dividendDeclaration.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Dividend declaration not found');
  if (existing.status !== 'draft') throw httpError(400, 'Only draft dividends can be submitted');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.dividendDeclaration.update({
      where: { id },
      data: { status: 'pending_approval', submittedById: actor.id, submittedAt: now }
    });
    await recordApproval(
      actor.organisationId,
      'dividend_declaration',
      id,
      'submit',
      actor.id,
      null,
      tx
    );
  });

  await writeAudit({
    user: actor,
    action: 'submit',
    module: 'dividends',
    entityType: 'DividendDeclaration',
    entityId: id,
    summary: `Submitted ${existing.code} for approval`
  });

  return serialize(await loadDiv(actor.organisationId, id));
}

export async function approveDividend(actor: AuthUser, id: string) {
  const existing = await prisma.dividendDeclaration.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Dividend declaration not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending dividends can be approved');
  }
  assertNotSelfApprove(existing.createdById, actor.id);
  if (!existing.fundId) {
    throw httpError(400, 'Fund-level dividend required to snapshot entitlements');
  }

  const holders = await prisma.unitHolder.findMany({
    where: {
      organisationId: actor.organisationId,
      fundId: existing.fundId,
      status: 'active',
      unitBalance: { gt: 0 }
    }
  });

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.dividendEntitlement.deleteMany({ where: { declarationId: id } });
    if (holders.length) {
      await tx.dividendEntitlement.createMany({
        data: holders.map((h) => ({
          id: shortId('dve'),
          declarationId: id,
          unitHolderId: h.id,
          unitsHeld: h.unitBalance,
          amount: h.unitBalance.mul(existing.amountPerUnit).toDecimalPlaces(2),
          amountPaid: new Prisma.Decimal(0),
          status: 'pending'
        }))
      });
    }

    await tx.dividendDeclaration.update({
      where: { id },
      data: { status: 'approved', approvedById: actor.id, approvedAt: now }
    });
    await recordApproval(
      actor.organisationId,
      'dividend_declaration',
      id,
      'approve',
      actor.id,
      null,
      tx
    );
  });

  await writeAudit({
    user: actor,
    action: 'approve',
    module: 'dividends',
    entityType: 'DividendDeclaration',
    entityId: id,
    summary: `Approved ${existing.code} with ${holders.length} entitlements`
  });

  return serialize(await loadDiv(actor.organisationId, id));
}

export async function rejectDividend(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.dividendDeclaration.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Dividend declaration not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending dividends can be rejected');
  }
  const reason = String(pick(body, 'reason', 'rejection_reason', 'rejectionReason') ?? '').trim();
  if (!reason) throw httpError(400, 'rejection reason is required');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.dividendDeclaration.update({
      where: { id },
      data: {
        status: 'rejected',
        rejectedById: actor.id,
        rejectedAt: now,
        rejectionReason: reason
      }
    });
    await recordApproval(
      actor.organisationId,
      'dividend_declaration',
      id,
      'reject',
      actor.id,
      reason,
      tx
    );
  });

  await writeAudit({
    user: actor,
    action: 'reject',
    module: 'dividends',
    entityType: 'DividendDeclaration',
    entityId: id,
    summary: `Rejected ${existing.code}`
  });

  return serialize(await loadDiv(actor.organisationId, id));
}

export async function payDividendEntitlement(
  actor: AuthUser,
  divId: string,
  entitlementId: string,
  body: Record<string, any>
) {
  const decl = await prisma.dividendDeclaration.findFirst({
    where: { id: divId, organisationId: actor.organisationId },
    include: { entitlements: true }
  });
  if (!decl) throw httpError(404, 'Dividend declaration not found');
  if (!['approved', 'processing', 'partially_paid', 'posted'].includes(decl.status)) {
    throw httpError(400, 'Dividend must be approved before paying entitlements');
  }

  const ent = decl.entitlements.find((e) => e.id === entitlementId);
  if (!ent) throw httpError(404, 'Entitlement not found');

  const amount = optionalDecimal(pick(body, 'amount')) ?? ent.amount.sub(ent.amountPaid);
  if (amount.lessThanOrEqualTo(0)) throw httpError(400, 'amount must be a positive number');
  const remaining = ent.amount.sub(ent.amountPaid);
  if (amount.greaterThan(remaining)) {
    throw httpError(400, 'Payment exceeds remaining entitlement amount');
  }

  const accounts = await requireAccountKeys(actor.organisationId, [
    'cash_settlement',
    'distribution_expense'
  ]);

  const now = new Date();
  let journalIdForSync: string | null = null;

  await prisma.$transaction(async (tx) => {
    const currentAmountPaid = ent.amountPaid;
    const newPaid = currentAmountPaid.add(amount);
    const entStatus = allocationPaidStatus(ent.amount, newPaid);

    // Optimistic lock on amountPaid to prevent concurrent over-pay
    const paidClaim = await tx.dividendEntitlement.updateMany({
      where: { id: entitlementId, amountPaid: currentAmountPaid },
      data: { amountPaid: newPaid, status: entStatus }
    });
    if (paidClaim.count === 0) {
      throw httpError(409, 'Payment conflict — entitlement was updated concurrently');
    }

    const journal = await createBalancedJournal(
      actor,
      {
        transactionDate: decl.paymentDate || decl.declarationDate,
        memo: `Dividend payment ${decl.code}`,
        sourceType: 'dividend_entitlement',
        sourceId: `${entitlementId}:${newPaid.toString()}`,
        idempotencyKey: `dividend_pay:${entitlementId}:${newPaid.toString()}`,
        currencyCode: 'NGN',
        lines: [
          {
            accountId: accounts.distribution_expense.accountId,
            debit: amount,
            description: `Dividend expense ${decl.code}`
          },
          {
            accountId: accounts.cash_settlement.accountId,
            credit: amount,
            description: `Dividend cash ${decl.code}`
          }
        ]
      },
      tx
    );
    journalIdForSync = (journal as any).id as string;

    const uh = await tx.unitHolder.findFirst({ where: { id: ent.unitHolderId } });
    if (uh) {
      await writeInvestorLedger(tx, {
        organisationId: actor.organisationId,
        unitHolderId: uh.id,
        entryDate: decl.paymentDate || decl.declarationDate,
        entryType: 'dividend',
        sourceType: 'dividend_entitlement',
        sourceId: entitlementId,
        unitsDelta: new Prisma.Decimal(0),
        amountDelta: amount.neg(),
        balanceUnitsAfter: uh.unitBalance,
        memo: `Dividend from ${decl.code}`
      });
    }

    const allEnts = await tx.dividendEntitlement.findMany({ where: { declarationId: divId } });
    const parentStatus = parentPaymentStatus(
      allEnts.map((e) => ({ amountDue: e.amount, amountPaid: e.amountPaid }))
    );
    const status =
      parentStatus === 'completed'
        ? 'completed'
        : parentStatus === 'approved'
          ? 'posted'
          : parentStatus;

    await tx.dividendDeclaration.update({
      where: { id: divId },
      data: {
        status,
        ...(status === 'completed' || status === 'posted'
          ? { postedById: actor.id, postedAt: now }
          : {})
      }
    });

    await recordApproval(
      actor.organisationId,
      'dividend_declaration',
      divId,
      'post',
      actor.id,
      `Paid ${amount.toString()} on entitlement ${entitlementId}`,
      tx
    );
  });

  await writeAudit({
    user: actor,
    action: 'post',
    module: 'dividends',
    entityType: 'DividendEntitlement',
    entityId: entitlementId,
    summary: `Paid dividend ${amount.toString()} on ${decl.code}`
  });

  if (journalIdForSync) {
    await syncJournalAfterCreate(actor, journalIdForSync);
  }

  return serialize(await loadDiv(actor.organisationId, divId));
}
