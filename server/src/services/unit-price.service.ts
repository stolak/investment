import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import { httpError, optionalDate, serialize } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';

function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Latest published (nav_publish) unit price for a fund.
 * Optional asOfDate: latest on or before that date.
 */
export async function getPublishedUnitPrice(
  organisationId: string,
  fundId: string,
  asOfDate?: Date | null
) {
  const row = await prisma.unitPrice.findFirst({
    where: {
      organisationId,
      fundId,
      source: 'nav_publish',
      ...(asOfDate ? { asOfDate: { lte: startOfDay(asOfDate) } } : {})
    },
    orderBy: { asOfDate: 'desc' }
  });
  return row;
}

/** Resolve dealing price: explicit body price, else latest published NAV unit price. */
export async function resolveDealingUnitPrice(
  organisationId: string,
  fundId: string,
  explicit: Prisma.Decimal | null | undefined,
  asOfDate?: Date | null
): Promise<Prisma.Decimal> {
  if (explicit != null && explicit.greaterThan(0)) return explicit;
  const published = await getPublishedUnitPrice(organisationId, fundId, asOfDate);
  if (!published) {
    throw httpError(400, 'No published unit price for this fund. Publish NAV first.');
  }
  return published.price;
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
  const row = await getPublishedUnitPrice(actor.organisationId, fundId, asOf);

  if (!row) {
    return serialize({
      fund,
      unit_price: null,
      message: 'No published unit price for this fund. Publish NAV first.'
    });
  }

  return serialize({
    fund,
    unit_price: row,
    note: 'Price sourced from latest published NAV (nav_publish).'
  });
}
