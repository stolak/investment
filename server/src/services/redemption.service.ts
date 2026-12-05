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
  assertNotSelfApprove,
  recordApproval,
  resolveOrCreateUnitHolder,
  unitHolderSelect,
  writeInvestorLedger
} from './investor-ops.shared.js';
import { resolveDealingUnitPrice } from './unit-price.service.js';

const redInclude = {
  unitHolder: { select: unitHolderSelect },
  journalEntry: {
    select: { id: true, entryNumber: true, status: true, postedAt: true, memo: true }
  }
} as const;

async function loadRed(organisationId: string, id: string) {
  const row = await prisma.redemption.findFirst({
    where: { id, organisationId },
    include: redInclude
  });
  if (!row) throw httpError(404, 'Redemption not found');
  return row;
}

function computeRedemptionAmounts(
  units: Prisma.Decimal,
  unitPrice: Prisma.Decimal,
  fees: Prisma.Decimal
) {
  if (units.lessThanOrEqualTo(0)) throw httpError(400, 'units must be positive');
  if (unitPrice.lessThanOrEqualTo(0)) throw httpError(400, 'unit_price must be positive');
  const grossAmount = units.mul(unitPrice).toDecimalPlaces(2);
  const netAmount = grossAmount.sub(fees).toDecimalPlaces(2);
  if (netAmount.lessThan(0)) throw httpError(400, 'fees cannot exceed gross amount');
  return { grossAmount, netAmount };
}

export async function listRedemptions(
  actor: AuthUser,
  opts?: { status?: string; unit_holder_id?: string; fund_id?: string; q?: string }
) {
  const q = opts?.q?.trim();
  const rows = await prisma.redemption.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.status ? { status: opts.status } : {}),
      ...(opts?.unit_holder_id ? { unitHolderId: opts.unit_holder_id } : {}),
      ...(opts?.fund_id ? { unitHolder: { fundId: opts.fund_id } } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q } },
              { memo: { contains: q } },
              { unitHolder: { accountNumber: { contains: q } } }
            ]
          }
        : {})
    },
    include: redInclude,
    orderBy: { createdAt: 'desc' }
  });
  return serialize(rows);
}

export async function getRedemption(actor: AuthUser, id: string) {
  return serialize(await loadRed(actor.organisationId, id));
}

export async function createRedemption(actor: AuthUser, body: Record<string, any>) {
  const uh = await resolveOrCreateUnitHolder(actor, body);
  const units = optionalDecimal(pick(body, 'units'));
  if (units == null || units.lessThanOrEqualTo(0)) {
    throw httpError(400, 'units must be a positive number');
  }
  const dealingDate = optionalDate(pick(body, 'dealing_date', 'dealingDate'));
  if (!dealingDate) throw httpError(400, 'dealing_date is required');
  const explicitPrice = optionalDecimal(pick(body, 'unit_price', 'unitPrice'));
  const unitPrice = await resolveDealingUnitPrice(
    actor.organisationId,
    uh.fundId,
    explicitPrice,
    dealingDate
  );
  const fees = optionalDecimal(pick(body, 'fees')) ?? new Prisma.Decimal(0);
  if (fees.lessThan(0)) throw httpError(400, 'fees cannot be negative');
  const { grossAmount, netAmount } = computeRedemptionAmounts(units, unitPrice, fees);
  const currency =
    String(pick(body, 'currency') ?? uh.fund?.baseCurrency ?? 'NGN') || 'NGN';
  const code = await nextOrgCode(actor.organisationId, 'redemption', 'RED');

  try {
    const created = await prisma.redemption.create({
      data: {
        id: shortId('red'),
        organisationId: actor.organisationId,
        unitHolderId: uh.id,
        code,
        dealingDate,
        units,
        unitPrice,
        grossAmount,
        fees,
        netAmount,
        currency,
        status: 'draft',
        memo: (pick(body, 'memo') as string) || null,
        createdById: actor.id
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'redemptions',
      entityType: 'Redemption',
      entityId: created.id,
      summary: `Created redemption draft ${code}`
    });

    return serialize(await loadRed(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Redemption code already exists');
    throw err;
  }
}

export async function updateRedemption(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.redemption.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Redemption not found');
  if (existing.status !== 'draft') throw httpError(400, 'Only draft redemptions can be edited');

  const data: Record<string, unknown> = {};

  if (pick(body, 'unit_holder_id', 'unitHolderId', 'investor_id', 'investorId') !== undefined) {
    const uh = await resolveOrCreateUnitHolder(actor, body);
    data.unitHolderId = uh.id;
  }

  if (pick(body, 'dealing_date', 'dealingDate') !== undefined) {
    const dealingDate = optionalDate(pick(body, 'dealing_date', 'dealingDate'));
    if (!dealingDate) throw httpError(400, 'dealing_date is required');
    data.dealingDate = dealingDate;
  }

  if (pick(body, 'units') !== undefined) {
    const units = optionalDecimal(pick(body, 'units'));
    if (units == null || units.lessThanOrEqualTo(0)) {
      throw httpError(400, 'units must be a positive number');
    }
    data.units = units;
  }

  const priceInBody = pick(body, 'unit_price', 'unitPrice') !== undefined;
  if (priceInBody) {
    const unitPrice = optionalDecimal(pick(body, 'unit_price', 'unitPrice'));
    data.unitPrice = unitPrice != null && unitPrice.greaterThan(0) ? unitPrice : null;
  }

  if (pick(body, 'fees') !== undefined) {
    const fees = optionalDecimal(pick(body, 'fees')) ?? new Prisma.Decimal(0);
    if (fees.lessThan(0)) throw httpError(400, 'fees cannot be negative');
    data.fees = fees;
  }

  if (pick(body, 'currency') !== undefined) {
    data.currency = String(pick(body, 'currency') || 'NGN');
  }

  if (pick(body, 'memo') !== undefined) {
    data.memo = (pick(body, 'memo') as string) || null;
  }

  const nextUnits = (data.units as Prisma.Decimal | undefined) ?? existing.units;
  const nextFees = (data.fees as Prisma.Decimal | undefined) ?? existing.fees;
  const nextDealing = (data.dealingDate as Date | undefined) ?? existing.dealingDate;

  let nextPrice: Prisma.Decimal;
  if (priceInBody) {
    const uhForFund = await prisma.unitHolder.findFirst({
      where: { id: (data.unitHolderId as string) || existing.unitHolderId },
      select: { fundId: true }
    });
    if (!uhForFund) throw httpError(400, 'Unit holder not found');
    nextPrice = await resolveDealingUnitPrice(
      actor.organisationId,
      uhForFund.fundId,
      data.unitPrice as Prisma.Decimal | null,
      nextDealing
    );
    data.unitPrice = nextPrice;
  } else {
    nextPrice = existing.unitPrice;
  }

  const amounts = computeRedemptionAmounts(nextUnits, nextPrice, nextFees);
  data.grossAmount = amounts.grossAmount;
  data.netAmount = amounts.netAmount;

  await prisma.redemption.update({ where: { id }, data: data as any });
  const updated = await loadRed(actor.organisationId, id);

  await writeAudit({
    user: actor,
    action: 'update',
    module: 'redemptions',
    entityType: 'Redemption',
    entityId: id,
    summary: `Updated draft ${existing.code}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>
  });

  return serialize(updated);
}

export async function submitRedemption(actor: AuthUser, id: string) {
  const existing = await prisma.redemption.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Redemption not found');
  if (existing.status !== 'draft') throw httpError(400, 'Only draft redemptions can be submitted');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.redemption.update({
      where: { id },
      data: { status: 'pending_approval', submittedById: actor.id, submittedAt: now }
    });
    await recordApproval(actor.organisationId, 'redemption', id, 'submit', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'submit',
    module: 'redemptions',
    entityType: 'Redemption',
    entityId: id,
    summary: `Submitted ${existing.code} for approval`
  });

  return serialize(await loadRed(actor.organisationId, id));
}

export async function approveRedemption(actor: AuthUser, id: string) {
  const existing = await prisma.redemption.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Redemption not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending redemptions can be approved');
  }
  assertNotSelfApprove(existing.createdById, actor.id);

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.redemption.update({
      where: { id },
      data: { status: 'approved', approvedById: actor.id, approvedAt: now }
    });
    await recordApproval(actor.organisationId, 'redemption', id, 'approve', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'approve',
    module: 'redemptions',
    entityType: 'Redemption',
    entityId: id,
    summary: `Approved ${existing.code}`
  });

  return serialize(await loadRed(actor.organisationId, id));
}

export async function rejectRedemption(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.redemption.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Redemption not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending redemptions can be rejected');
  }
  const reason = String(pick(body, 'reason', 'rejection_reason', 'rejectionReason') ?? '').trim();
  if (!reason) throw httpError(400, 'rejection reason is required');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.redemption.update({
      where: { id },
      data: {
        status: 'rejected',
        rejectedById: actor.id,
        rejectedAt: now,
        rejectionReason: reason
      }
    });
    await recordApproval(actor.organisationId, 'redemption', id, 'reject', actor.id, reason, tx);
  });

  await writeAudit({
    user: actor,
    action: 'reject',
    module: 'redemptions',
    entityType: 'Redemption',
    entityId: id,
    summary: `Rejected ${existing.code}`
  });

  return serialize(await loadRed(actor.organisationId, id));
}

export async function postRedemption(actor: AuthUser, id: string) {
  const existing = await prisma.redemption.findFirst({
    where: { id, organisationId: actor.organisationId },
    include: { unitHolder: true }
  });
  if (!existing) throw httpError(404, 'Redemption not found');
  if (existing.status !== 'approved') {
    throw httpError(400, 'Redemption must be approved before posting');
  }
  if (existing.unitPrice.lessThanOrEqualTo(0)) {
    throw httpError(400, 'unit_price is required to post');
  }

  const feeKeys = existing.fees.greaterThan(0)
    ? (['cash_settlement', 'investor_liability', 'fee_income'] as const)
    : (['cash_settlement', 'investor_liability'] as const);
  const accounts = await requireAccountKeys(actor.organisationId, feeKeys);
  const now = new Date();

  const posted = await prisma.$transaction(async (tx) => {
    // Claim approved → posted first to prevent double-post races
    const claimed = await tx.redemption.updateMany({
      where: { id, organisationId: actor.organisationId, status: 'approved' },
      data: { status: 'posted', postedById: actor.id, postedAt: now }
    });
    if (claimed.count === 0) {
      throw httpError(400, 'Redemption already posted or not approved');
    }

    const uh = await tx.unitHolder.findFirst({
      where: { id: existing.unitHolderId, organisationId: actor.organisationId }
    });
    if (!uh) throw httpError(400, 'Unit holder not found');

    const balanceClaim = await tx.unitHolder.updateMany({
      where: { id: uh.id, unitBalance: { gte: existing.units } },
      data: { unitBalance: { decrement: existing.units } }
    });
    if (balanceClaim.count === 0) {
      throw httpError(400, 'Insufficient unit balance for redemption');
    }

    const fundClaim = await tx.fund.updateMany({
      where: { id: uh.fundId, outstandingUnits: { gte: existing.units } },
      data: { outstandingUnits: { decrement: existing.units } }
    });
    if (fundClaim.count === 0) {
      // Floor at zero if outstandingUnits was already below units (data drift)
      const fund = await tx.fund.findFirst({ where: { id: uh.fundId } });
      if (!fund) throw httpError(400, 'Fund not found');
      const floored = Prisma.Decimal.max(
        new Prisma.Decimal(0),
        fund.outstandingUnits.sub(existing.units)
      );
      await tx.fund.update({
        where: { id: uh.fundId },
        data: { outstandingUnits: floored }
      });
    }

    const refreshedUh = await tx.unitHolder.findFirst({ where: { id: uh.id } });
    const newBalance = refreshedUh?.unitBalance ?? uh.unitBalance.sub(existing.units);

    const lines: Array<{
      accountId: string;
      debit?: number | string | Prisma.Decimal;
      credit?: number | string | Prisma.Decimal;
      description?: string;
    }> = [];

    if (existing.fees.greaterThan(0)) {
      lines.push(
        {
          accountId: accounts.investor_liability.accountId,
          debit: existing.grossAmount,
          description: `Redeem liability ${existing.code}`
        },
        {
          accountId: accounts.cash_settlement.accountId,
          credit: existing.netAmount,
          description: `Redeem cash ${existing.code}`
        },
        {
          accountId: accounts.fee_income.accountId,
          credit: existing.fees,
          description: `Redeem fees ${existing.code}`
        }
      );
    } else {
      lines.push(
        {
          accountId: accounts.investor_liability.accountId,
          debit: existing.netAmount,
          description: `Redeem liability ${existing.code}`
        },
        {
          accountId: accounts.cash_settlement.accountId,
          credit: existing.netAmount,
          description: `Redeem cash ${existing.code}`
        }
      );
    }

    const journal = await createBalancedJournal(
      actor,
      {
        transactionDate: existing.dealingDate,
        memo: existing.memo || `Redemption ${existing.code}`,
        sourceType: 'redemption',
        sourceId: existing.id,
        idempotencyKey: `redemption:${existing.id}`,
        currencyCode: existing.currency,
        lines
      },
      tx
    );

    const journalId = (journal as any).id as string;

    await writeInvestorLedger(tx, {
      organisationId: actor.organisationId,
      unitHolderId: uh.id,
      entryDate: existing.dealingDate,
      entryType: 'redemption',
      sourceType: 'redemption',
      sourceId: existing.id,
      unitsDelta: existing.units.neg(),
      amountDelta: existing.netAmount.neg(),
      balanceUnitsAfter: newBalance,
      memo: existing.memo
    });

    const updated = await tx.redemption.update({
      where: { id },
      data: { journalEntryId: journalId },
      include: redInclude
    });

    await recordApproval(actor.organisationId, 'redemption', id, 'post', actor.id, null, tx);
    return updated;
  });

  await writeAudit({
    user: actor,
    action: 'post',
    module: 'redemptions',
    entityType: 'Redemption',
    entityId: id,
    summary: `Posted ${existing.code}`
  });

  if (posted.journalEntryId) {
    await syncJournalAfterCreate(actor, posted.journalEntryId);
  }

  return serialize(posted);
}
