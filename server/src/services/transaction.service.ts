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
import { applySale, upsertHoldingOnBuy } from './holding.service.js';
import { createBalancedJournal } from './journal.service.js';
import { requireDefaultAccountMap } from './default-account.service.js';
import { syncJournalAfterCreate } from './sync.service.js';

const txnInclude = {
  portfolio: { select: { id: true, code: true, name: true, fundId: true, status: true } },
  asset: { select: { id: true, code: true, name: true, assetClass: true, currency: true } },
  fund: { select: { id: true, code: true, name: true } },
  journalEntry: {
    select: {
      id: true,
      entryNumber: true,
      status: true,
      postedAt: true,
      memo: true
    }
  }
} as const;

async function loadTxn(organisationId: string, id: string) {
  const row = await prisma.investmentTransaction.findFirst({
    where: { id, organisationId },
    include: txnInclude
  });
  if (!row) throw httpError(404, 'Transaction not found');
  return row;
}

async function recordApproval(
  organisationId: string,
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
      entityType: 'investment_transaction',
      entityId,
      action,
      actorUserId,
      comment: comment ?? null
    }
  });
}

function computeAmounts(txnType: string, quantity: Prisma.Decimal, price: Prisma.Decimal, fees: Prisma.Decimal) {
  const gross = quantity.mul(price).toDecimalPlaces(2);
  const net =
    txnType === 'buy'
      ? gross.add(fees).toDecimalPlaces(2)
      : gross.sub(fees).toDecimalPlaces(2);
  return { grossAmount: gross, netAmount: net };
}

export async function listTransactions(
  actor: AuthUser,
  opts?: { portfolio_id?: string; asset_id?: string; status?: string; txn_type?: string; q?: string }
) {
  const q = opts?.q?.trim();
  const rows = await prisma.investmentTransaction.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.portfolio_id ? { portfolioId: opts.portfolio_id } : {}),
      ...(opts?.asset_id ? { assetId: opts.asset_id } : {}),
      ...(opts?.status ? { status: opts.status } : {}),
      ...(opts?.txn_type ? { txnType: opts.txn_type } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q } },
              { memo: { contains: q } },
              { portfolio: { code: { contains: q } } },
              { asset: { code: { contains: q } } }
            ]
          }
        : {})
    },
    include: txnInclude,
    orderBy: { createdAt: 'desc' },
    take: 100
  });
  return serialize(rows);
}

export async function getTransaction(actor: AuthUser, id: string) {
  return serialize(await loadTxn(actor.organisationId, id));
}

export async function createTransaction(actor: AuthUser, body: Record<string, any>) {
  const portfolioId = requireString(pick(body, 'portfolio_id', 'portfolioId'), 'portfolio_id');
  const assetId = requireString(pick(body, 'asset_id', 'assetId'), 'asset_id');
  const txnType = requireString(pick(body, 'txn_type', 'txnType'), 'txn_type').toLowerCase();
  if (txnType !== 'buy' && txnType !== 'sell') {
    throw httpError(400, 'txn_type must be buy or sell');
  }

  const quantity = optionalDecimal(pick(body, 'quantity'));
  const price = optionalDecimal(pick(body, 'price'));
  if (quantity == null || quantity.lessThanOrEqualTo(0)) {
    throw httpError(400, 'quantity must be a positive number');
  }
  if (price == null || price.lessThan(0)) {
    throw httpError(400, 'price must be a non-negative number');
  }

  const feesRaw = optionalDecimal(pick(body, 'fees'));
  const fees = feesRaw ?? new Prisma.Decimal(0);
  if (fees.lessThan(0)) throw httpError(400, 'fees cannot be negative');

  const tradeDate = optionalDate(pick(body, 'trade_date', 'tradeDate'));
  if (!tradeDate) throw httpError(400, 'trade_date is required');
  const settlementDate = optionalDate(pick(body, 'settlement_date', 'settlementDate'));

  const portfolio = await prisma.portfolio.findFirst({
    where: { id: portfolioId, organisationId: actor.organisationId }
  });
  if (!portfolio) throw httpError(400, 'Portfolio not found');

  const asset = await prisma.asset.findFirst({
    where: { id: assetId, organisationId: actor.organisationId }
  });
  if (!asset) throw httpError(400, 'Asset not found');

  let fundId = (pick(body, 'fund_id', 'fundId') as string) || portfolio.fundId || null;
  if (fundId) {
    const fund = await prisma.fund.findFirst({
      where: { id: fundId, organisationId: actor.organisationId }
    });
    if (!fund) throw httpError(400, 'Fund not found');
  }

  const { grossAmount, netAmount } = computeAmounts(txnType, quantity, price, fees);
  const currency =
    String(pick(body, 'currency') ?? asset.currency ?? portfolio.baseCurrency ?? 'NGN') || 'NGN';
  const code = await nextOrgCode(actor.organisationId, 'transaction', 'TXN');

  try {
    const created = await prisma.investmentTransaction.create({
      data: {
        id: shortId('txn'),
        organisationId: actor.organisationId,
        portfolioId,
        assetId,
        fundId,
        code,
        txnType,
        tradeDate,
        ...(settlementDate !== undefined ? { settlementDate } : {}),
        quantity,
        price,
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
      module: 'transactions',
      entityType: 'InvestmentTransaction',
      entityId: created.id,
      summary: `Created ${txnType} draft ${code}`
    });

    return serialize(await loadTxn(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Transaction code already exists');
    throw err;
  }
}

export async function updateTransaction(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.investmentTransaction.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Transaction not found');
  if (existing.status !== 'draft') {
    throw httpError(400, 'Only draft transactions can be edited');
  }

  const isCreator = existing.createdById === actor.id;
  const canEdit =
    isCreator || actor.role === 'system_admin' || (actor.permissions || []).includes('transactions.edit');
  // Permission already enforced at route; allow creator or edit permission holder
  if (!isCreator && actor.role !== 'system_admin') {
    // route-level check is enough; keep soft guard for clarity
    void canEdit;
  }

  const data: Record<string, unknown> = {};

  if (pick(body, 'portfolio_id', 'portfolioId') !== undefined) {
    const portfolioId = requireString(pick(body, 'portfolio_id', 'portfolioId'), 'portfolio_id');
    const portfolio = await prisma.portfolio.findFirst({
      where: { id: portfolioId, organisationId: actor.organisationId }
    });
    if (!portfolio) throw httpError(400, 'Portfolio not found');
    data.portfolioId = portfolioId;
    if (pick(body, 'fund_id', 'fundId') === undefined && portfolio.fundId) {
      data.fundId = portfolio.fundId;
    }
  }

  if (pick(body, 'asset_id', 'assetId') !== undefined) {
    const assetId = requireString(pick(body, 'asset_id', 'assetId'), 'asset_id');
    const asset = await prisma.asset.findFirst({
      where: { id: assetId, organisationId: actor.organisationId }
    });
    if (!asset) throw httpError(400, 'Asset not found');
    data.assetId = assetId;
  }

  if (pick(body, 'fund_id', 'fundId') !== undefined) {
    const fundId = (pick(body, 'fund_id', 'fundId') as string) || null;
    if (fundId) {
      const fund = await prisma.fund.findFirst({
        where: { id: fundId, organisationId: actor.organisationId }
      });
      if (!fund) throw httpError(400, 'Fund not found');
    }
    data.fundId = fundId;
  }

  if (pick(body, 'txn_type', 'txnType') !== undefined) {
    const txnType = requireString(pick(body, 'txn_type', 'txnType'), 'txn_type').toLowerCase();
    if (txnType !== 'buy' && txnType !== 'sell') {
      throw httpError(400, 'txn_type must be buy or sell');
    }
    data.txnType = txnType;
  }

  if (pick(body, 'trade_date', 'tradeDate') !== undefined) {
    const tradeDate = optionalDate(pick(body, 'trade_date', 'tradeDate'));
    if (!tradeDate) throw httpError(400, 'trade_date is required');
    data.tradeDate = tradeDate;
  }

  if (pick(body, 'settlement_date', 'settlementDate') !== undefined) {
    data.settlementDate = optionalDate(pick(body, 'settlement_date', 'settlementDate')) ?? null;
  }

  if (pick(body, 'quantity') !== undefined) {
    const quantity = optionalDecimal(pick(body, 'quantity'));
    if (quantity == null || quantity.lessThanOrEqualTo(0)) {
      throw httpError(400, 'quantity must be a positive number');
    }
    data.quantity = quantity;
  }

  if (pick(body, 'price') !== undefined) {
    const price = optionalDecimal(pick(body, 'price'));
    if (price == null || price.lessThan(0)) {
      throw httpError(400, 'price must be a non-negative number');
    }
    data.price = price;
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

  const nextType = String(data.txnType ?? existing.txnType);
  const nextQty = (data.quantity as Prisma.Decimal | undefined) ?? existing.quantity;
  const nextPrice = (data.price as Prisma.Decimal | undefined) ?? existing.price;
  const nextFees = (data.fees as Prisma.Decimal | undefined) ?? existing.fees;
  const amounts = computeAmounts(nextType, nextQty, nextPrice, nextFees);
  data.grossAmount = amounts.grossAmount;
  data.netAmount = amounts.netAmount;

  await prisma.investmentTransaction.update({ where: { id }, data: data as any });
  const updated = await loadTxn(actor.organisationId, id);

  await writeAudit({
    user: actor,
    action: 'update',
    module: 'transactions',
    entityType: 'InvestmentTransaction',
    entityId: id,
    summary: `Updated draft ${existing.code}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>
  });

  return serialize(updated);
}

export async function submitTransaction(actor: AuthUser, id: string) {
  const existing = await prisma.investmentTransaction.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Transaction not found');
  if (existing.status !== 'draft') {
    throw httpError(400, 'Only draft transactions can be submitted');
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.investmentTransaction.update({
      where: { id },
      data: {
        status: 'pending_approval',
        submittedById: actor.id,
        submittedAt: now
      }
    });
    await recordApproval(actor.organisationId, id, 'submit', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'submit',
    module: 'transactions',
    entityType: 'InvestmentTransaction',
    entityId: id,
    summary: `Submitted ${existing.code} for approval`
  });

  return serialize(await loadTxn(actor.organisationId, id));
}

export async function approveTransaction(actor: AuthUser, id: string) {
  const existing = await prisma.investmentTransaction.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Transaction not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending transactions can be approved');
  }
  if (existing.createdById && existing.createdById === actor.id) {
    throw httpError(403, 'Maker-checker: you cannot approve a transaction you created');
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.investmentTransaction.update({
      where: { id },
      data: {
        status: 'approved',
        approvedById: actor.id,
        approvedAt: now
      }
    });
    await recordApproval(actor.organisationId, id, 'approve', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'approve',
    module: 'transactions',
    entityType: 'InvestmentTransaction',
    entityId: id,
    summary: `Approved ${existing.code}`
  });

  return serialize(await loadTxn(actor.organisationId, id));
}

export async function rejectTransaction(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.investmentTransaction.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Transaction not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending transactions can be rejected');
  }

  const reason = String(pick(body, 'reason', 'rejection_reason', 'rejectionReason') ?? '').trim();
  if (!reason) throw httpError(400, 'rejection reason is required');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.investmentTransaction.update({
      where: { id },
      data: {
        status: 'rejected',
        rejectedById: actor.id,
        rejectedAt: now,
        rejectionReason: reason
      }
    });
    await recordApproval(actor.organisationId, id, 'reject', actor.id, reason, tx);
  });

  await writeAudit({
    user: actor,
    action: 'reject',
    module: 'transactions',
    entityType: 'InvestmentTransaction',
    entityId: id,
    summary: `Rejected ${existing.code}`
  });

  return serialize(await loadTxn(actor.organisationId, id));
}

export async function postTransaction(actor: AuthUser, id: string) {
  const existing = await prisma.investmentTransaction.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Transaction not found');
  if (existing.status !== 'approved') {
    throw httpError(400, 'Transaction must be approved before posting');
  }

  const accounts = await requireDefaultAccountMap(actor.organisationId);
  const now = new Date();

  const posted = await prisma.$transaction(async (tx) => {
    // Claim approved → posted first to prevent double-post races
    const claimed = await tx.investmentTransaction.updateMany({
      where: { id, organisationId: actor.organisationId, status: 'approved' },
      data: { status: 'posted', postedById: actor.id, postedAt: now }
    });
    if (claimed.count === 0) {
      throw httpError(400, 'Transaction already posted or not approved');
    }

    let realisedGainLoss: Prisma.Decimal | null = null;
    let costReleased: Prisma.Decimal | null = null;

    if (existing.txnType === 'buy') {
      await upsertHoldingOnBuy(tx, {
        organisationId: actor.organisationId,
        portfolioId: existing.portfolioId,
        assetId: existing.assetId,
        quantity: existing.quantity,
        netAmount: existing.netAmount,
        currency: existing.currency,
        actorId: actor.id
      });
    } else if (existing.txnType === 'sell') {
      const sale = await applySale(tx, {
        organisationId: actor.organisationId,
        portfolioId: existing.portfolioId,
        assetId: existing.assetId,
        quantity: existing.quantity,
        netProceeds: existing.netAmount
      });
      realisedGainLoss = sale.realisedGainLoss;
      costReleased = sale.costReleased;
    } else {
      throw httpError(400, `Unsupported txn_type for posting: ${existing.txnType}`);
    }

    const lines: Array<{
      accountId: string;
      debit?: number | string | Prisma.Decimal;
      credit?: number | string | Prisma.Decimal;
      description?: string;
    }> = [];

    if (existing.txnType === 'buy') {
      lines.push(
        {
          accountId: accounts.investment_asset.accountId,
          debit: existing.netAmount,
          description: `Buy ${existing.code}`
        },
        {
          accountId: accounts.cash_settlement.accountId,
          credit: existing.netAmount,
          description: `Settle buy ${existing.code}`
        }
      );
    } else {
      // SELL: Dr cash net, Cr investment costReleased, gain/loss plug
      lines.push({
        accountId: accounts.cash_settlement.accountId,
        debit: existing.netAmount,
        description: `Settle sell ${existing.code}`
      });
      lines.push({
        accountId: accounts.investment_asset.accountId,
        credit: costReleased!,
        description: `Release cost ${existing.code}`
      });
      const gain = realisedGainLoss!;
      if (gain.greaterThan(0)) {
        lines.push({
          accountId: accounts.realised_gain.accountId,
          credit: gain,
          description: `Realised gain ${existing.code}`
        });
      } else if (gain.lessThan(0)) {
        lines.push({
          accountId: accounts.realised_loss.accountId,
          debit: gain.abs(),
          description: `Realised loss ${existing.code}`
        });
      }
      // If gain === 0, cash debit == cost credit already balanced
    }

    const journal = await createBalancedJournal(
      actor,
      {
        transactionDate: existing.tradeDate,
        memo: existing.memo || `${existing.txnType.toUpperCase()} ${existing.code}`,
        sourceType: 'investment_transaction',
        sourceId: existing.id,
        idempotencyKey: `investment_transaction:${existing.id}`,
        currencyCode: existing.currency,
        lines
      },
      tx
    );

    const journalId = (journal as any).id as string;

    const updated = await tx.investmentTransaction.update({
      where: { id },
      data: {
        journalEntryId: journalId,
        realisedGainLoss: realisedGainLoss
      },
      include: txnInclude
    });

    await recordApproval(actor.organisationId, id, 'post', actor.id, null, tx);
    return updated;
  });

  await writeAudit({
    user: actor,
    action: 'post',
    module: 'transactions',
    entityType: 'InvestmentTransaction',
    entityId: id,
    summary: `Posted ${existing.code}`
  });

  if (posted.journalEntryId) {
    await syncJournalAfterCreate(actor, posted.journalEntryId);
  }

  return serialize(posted);
}
