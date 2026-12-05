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

const subInclude = {
  unitHolder: { select: unitHolderSelect },
  journalEntry: {
    select: { id: true, entryNumber: true, status: true, postedAt: true, memo: true }
  }
} as const;

async function loadSub(organisationId: string, id: string) {
  const row = await prisma.subscription.findFirst({
    where: { id, organisationId },
    include: subInclude
  });
  if (!row) throw httpError(404, 'Subscription not found');
  return row;
}

/**
 * Units from net investable when fees > 0: (amount - fees) / unitPrice.
 * When fees = 0: units = amount / unitPrice.
 * Explicit units (when provided and non-zero) always win.
 */
function computeSubscriptionAmounts(
  amount: Prisma.Decimal,
  unitPrice: Prisma.Decimal,
  fees: Prisma.Decimal,
  explicitUnits?: Prisma.Decimal | null
) {
  if (unitPrice.lessThanOrEqualTo(0)) throw httpError(400, 'unit_price must be positive');
  const netAmount = amount.sub(fees).toDecimalPlaces(2);
  if (netAmount.lessThan(0)) throw httpError(400, 'fees cannot exceed amount');

  let units: Prisma.Decimal;
  if (explicitUnits != null && !explicitUnits.isZero()) {
    units = explicitUnits;
  } else if (fees.greaterThan(0)) {
    units = netAmount.div(unitPrice).toDecimalPlaces(6);
  } else {
    units = amount.div(unitPrice).toDecimalPlaces(6);
  }
  if (units.lessThanOrEqualTo(0)) throw httpError(400, 'units must be positive');
  return { units, netAmount };
}

export async function listSubscriptions(
  actor: AuthUser,
  opts?: { status?: string; unit_holder_id?: string; fund_id?: string; q?: string }
) {
  const q = opts?.q?.trim();
  const rows = await prisma.subscription.findMany({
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
    include: subInclude,
    orderBy: { createdAt: 'desc' }
  });
  return serialize(rows);
}

export async function getSubscription(actor: AuthUser, id: string) {
  return serialize(await loadSub(actor.organisationId, id));
}

export async function createSubscription(actor: AuthUser, body: Record<string, any>) {
  const uh = await resolveOrCreateUnitHolder(actor, body);
  const amount = optionalDecimal(pick(body, 'amount'));
  if (amount == null || amount.lessThanOrEqualTo(0)) {
    throw httpError(400, 'amount must be a positive number');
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
  const explicitUnits = optionalDecimal(pick(body, 'units'));
  const { units, netAmount } = computeSubscriptionAmounts(amount, unitPrice, fees, explicitUnits);
  const currency =
    String(pick(body, 'currency') ?? uh.fund?.baseCurrency ?? 'NGN') || 'NGN';
  const code = await nextOrgCode(actor.organisationId, 'subscription', 'SUB');

  try {
    const created = await prisma.subscription.create({
      data: {
        id: shortId('sub'),
        organisationId: actor.organisationId,
        unitHolderId: uh.id,
        code,
        dealingDate,
        amount,
        unitPrice,
        units,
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
      module: 'subscriptions',
      entityType: 'Subscription',
      entityId: created.id,
      summary: `Created subscription draft ${code}`
    });

    return serialize(await loadSub(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Subscription code already exists');
    throw err;
  }
}

export async function updateSubscription(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.subscription.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Subscription not found');
  if (existing.status !== 'draft') throw httpError(400, 'Only draft subscriptions can be edited');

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

  if (pick(body, 'amount') !== undefined) {
    const amount = optionalDecimal(pick(body, 'amount'));
    if (amount == null || amount.lessThanOrEqualTo(0)) {
      throw httpError(400, 'amount must be a positive number');
    }
    data.amount = amount;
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

  if (pick(body, 'units') !== undefined) {
    data.units = optionalDecimal(pick(body, 'units'));
  }

  if (pick(body, 'currency') !== undefined) {
    data.currency = String(pick(body, 'currency') || 'NGN');
  }

  if (pick(body, 'memo') !== undefined) {
    data.memo = (pick(body, 'memo') as string) || null;
  }

  const nextAmount = (data.amount as Prisma.Decimal | undefined) ?? existing.amount;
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

  // Recompute units whenever amount/price/fees change; only keep explicit units when provided
  const unitsExplicitlyProvided = pick(body, 'units') !== undefined;
  const explicitUnits = unitsExplicitlyProvided ? (data.units as Prisma.Decimal | null) : null;
  const computed = computeSubscriptionAmounts(nextAmount, nextPrice, nextFees, explicitUnits);
  data.units = computed.units;
  data.netAmount = computed.netAmount;

  await prisma.subscription.update({ where: { id }, data: data as any });
  const updated = await loadSub(actor.organisationId, id);

  await writeAudit({
    user: actor,
    action: 'update',
    module: 'subscriptions',
    entityType: 'Subscription',
    entityId: id,
    summary: `Updated draft ${existing.code}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>
  });

  return serialize(updated);
}

export async function submitSubscription(actor: AuthUser, id: string) {
  const existing = await prisma.subscription.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Subscription not found');
  if (existing.status !== 'draft') throw httpError(400, 'Only draft subscriptions can be submitted');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.subscription.update({
      where: { id },
      data: { status: 'pending_approval', submittedById: actor.id, submittedAt: now }
    });
    await recordApproval(actor.organisationId, 'subscription', id, 'submit', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'submit',
    module: 'subscriptions',
    entityType: 'Subscription',
    entityId: id,
    summary: `Submitted ${existing.code} for approval`
  });

  return serialize(await loadSub(actor.organisationId, id));
}

export async function approveSubscription(actor: AuthUser, id: string) {
  const existing = await prisma.subscription.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Subscription not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending subscriptions can be approved');
  }
  assertNotSelfApprove(existing.createdById, actor.id);

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.subscription.update({
      where: { id },
      data: { status: 'approved', approvedById: actor.id, approvedAt: now }
    });
    await recordApproval(actor.organisationId, 'subscription', id, 'approve', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'approve',
    module: 'subscriptions',
    entityType: 'Subscription',
    entityId: id,
    summary: `Approved ${existing.code}`
  });

  return serialize(await loadSub(actor.organisationId, id));
}

export async function rejectSubscription(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.subscription.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Subscription not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending subscriptions can be rejected');
  }
  const reason = String(pick(body, 'reason', 'rejection_reason', 'rejectionReason') ?? '').trim();
  if (!reason) throw httpError(400, 'rejection reason is required');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.subscription.update({
      where: { id },
      data: {
        status: 'rejected',
        rejectedById: actor.id,
        rejectedAt: now,
        rejectionReason: reason
      }
    });
    await recordApproval(actor.organisationId, 'subscription', id, 'reject', actor.id, reason, tx);
  });

  await writeAudit({
    user: actor,
    action: 'reject',
    module: 'subscriptions',
    entityType: 'Subscription',
    entityId: id,
    summary: `Rejected ${existing.code}`
  });

  return serialize(await loadSub(actor.organisationId, id));
}

export async function postSubscription(actor: AuthUser, id: string) {
  const existing = await prisma.subscription.findFirst({
    where: { id, organisationId: actor.organisationId },
    include: { unitHolder: true }
  });
  if (!existing) throw httpError(404, 'Subscription not found');
  if (existing.status !== 'approved') {
    throw httpError(400, 'Subscription must be approved before posting');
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
    const claimed = await tx.subscription.updateMany({
      where: { id, organisationId: actor.organisationId, status: 'approved' },
      data: { status: 'posted', postedById: actor.id, postedAt: now }
    });
    if (claimed.count === 0) {
      throw httpError(400, 'Subscription already posted or not approved');
    }

    const uh = await tx.unitHolder.findFirst({
      where: { id: existing.unitHolderId, organisationId: actor.organisationId }
    });
    if (!uh) throw httpError(400, 'Unit holder not found');

    const newBalance = uh.unitBalance.add(existing.units);
    await tx.unitHolder.update({
      where: { id: uh.id },
      data: { unitBalance: newBalance }
    });
    await tx.fund.update({
      where: { id: uh.fundId },
      data: { outstandingUnits: { increment: existing.units } }
    });

    const lines: Array<{
      accountId: string;
      debit?: number | string | Prisma.Decimal;
      credit?: number | string | Prisma.Decimal;
      description?: string;
    }> = [];

    if (existing.fees.greaterThan(0)) {
      // Dr cash = gross amount; Cr liability = net; Cr fee_income = fees
      lines.push(
        {
          accountId: accounts.cash_settlement.accountId,
          debit: existing.amount,
          description: `Subscription cash ${existing.code}`
        },
        {
          accountId: accounts.investor_liability.accountId,
          credit: existing.netAmount,
          description: `Investor liability ${existing.code}`
        },
        {
          accountId: accounts.fee_income.accountId,
          credit: existing.fees,
          description: `Subscription fees ${existing.code}`
        }
      );
    } else {
      lines.push(
        {
          accountId: accounts.cash_settlement.accountId,
          debit: existing.netAmount,
          description: `Subscription cash ${existing.code}`
        },
        {
          accountId: accounts.investor_liability.accountId,
          credit: existing.netAmount,
          description: `Investor liability ${existing.code}`
        }
      );
    }

    const journal = await createBalancedJournal(
      actor,
      {
        transactionDate: existing.dealingDate,
        memo: existing.memo || `Subscription ${existing.code}`,
        sourceType: 'subscription',
        sourceId: existing.id,
        idempotencyKey: `subscription:${existing.id}`,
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
      entryType: 'subscription',
      sourceType: 'subscription',
      sourceId: existing.id,
      unitsDelta: existing.units,
      amountDelta: existing.netAmount,
      balanceUnitsAfter: newBalance,
      memo: existing.memo
    });

    const updated = await tx.subscription.update({
      where: { id },
      data: { journalEntryId: journalId },
      include: subInclude
    });

    await recordApproval(actor.organisationId, 'subscription', id, 'post', actor.id, null, tx);
    return updated;
  });

  await writeAudit({
    user: actor,
    action: 'post',
    module: 'subscriptions',
    entityType: 'Subscription',
    entityId: id,
    summary: `Posted ${existing.code}`
  });

  if (posted.journalEntryId) {
    await syncJournalAfterCreate(actor, posted.journalEntryId);
  }

  return serialize(posted);
}
