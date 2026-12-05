import { prisma } from '../utils/prisma.js';
import { httpError, optionalDate, serialize } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';

function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export async function listUnitPrices(
  actor: AuthUser,
  opts?: { fund_id?: string; from?: string; to?: string }
) {
  const from = opts?.from ? optionalDate(opts.from) : undefined;
  const to = opts?.to ? optionalDate(opts.to) : undefined;
  const rows = await prisma.unitPrice.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.fund_id ? { fundId: opts.fund_id } : {}),
      ...(from || to
        ? {
            asOfDate: {
              ...(from ? { gte: startOfDay(from) } : {}),
              ...(to ? { lte: startOfDay(to) } : {})
            }
          }
        : {})
    },
    include: {
      fund: { select: { id: true, code: true, name: true, baseCurrency: true } },
      navRecord: { select: { id: true, code: true, status: true, navPerUnit: true } }
    },
    orderBy: [{ asOfDate: 'desc' }, { fund: { code: 'asc' } }]
  });
  return serialize(rows);
}

/**
 * Latest published unit price for a fund on or before optional date.
 * Subscription dealing still uses manual unit_price unless the client wires this.
 */
export async function getFundUnitPrice(
  actor: AuthUser,
  fundId: string,
  date?: string
) {
  const fund = await prisma.fund.findFirst({
    where: { id: fundId, organisationId: actor.organisationId },
    select: { id: true, code: true, name: true, outstandingUnits: true }
  });
  if (!fund) throw httpError(404, 'Fund not found');

  const asOf = date ? optionalDate(date) : undefined;
  const row = await prisma.unitPrice.findFirst({
    where: {
      organisationId: actor.organisationId,
      fundId,
      ...(asOf ? { asOfDate: { lte: startOfDay(asOf) } } : {})
    },
    include: {
      navRecord: { select: { id: true, code: true, status: true } }
    },
    orderBy: { asOfDate: 'desc' }
  });

  if (!row) {
    return serialize({
      fund,
      unit_price: null,
      message:
        'No published unit price found. Subscription dealing unit_price remains manual until a NAV is published.'
    });
  }

  return serialize({
    fund,
    unit_price: row,
    note: 'Subscription dealing still accepts manual unit_price unless the client wires this endpoint.'
  });
}
