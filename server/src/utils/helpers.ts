import { v4 as uuidv4 } from 'uuid';
import { Prisma } from '@prisma/client';

export function toSnakeCaseKey(key: string): string {
  return key.replace(/([A-Z])/g, '_$1').toLowerCase();
}

export function serialize<T = unknown>(value: unknown): T {
  if (value === null || value === undefined) return value as T;
  if (Array.isArray(value)) return value.map((item) => serialize(item)) as T;
  if (value instanceof Date) return value.toISOString() as T;
  if (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { toNumber?: unknown }).toNumber === 'function'
  ) {
    return (value as { toNumber: () => number }).toNumber() as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[toSnakeCaseKey(k)] = serialize(v);
    }
    return out as T;
  }
  return value as T;
}

/** Round money for display / 2-decimal posting lines. Prefer Decimal for storage math. */
export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function toDec(n: Prisma.Decimal | number | string): Prisma.Decimal {
  if (n instanceof Prisma.Decimal || Prisma.Decimal.isDecimal(n)) {
    return n as Prisma.Decimal;
  }
  return new Prisma.Decimal(typeof n === 'number' ? roundMoney(n) : n);
}

export function shortId(prefix: string): string {
  return `${prefix}-${uuidv4().slice(0, 8)}`;
}

export function uuidId(prefix: string): string {
  return `${prefix}-${uuidv4()}`;
}

export function omitPassword<T extends { passwordHash?: string }>(user: T) {
  const { passwordHash: _pw, ...rest } = user;
  return rest;
}

export function httpError(status: number, message: string, extra?: Record<string, unknown>) {
  return Object.assign(new Error(message), { status, ...extra });
}

export function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw httpError(400, `${field} is required`);
  }
  return value.trim();
}

export function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function pick(body: Record<string, any>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (body[key] !== undefined) return body[key];
  }
  return undefined;
}

/** Allocate INV-000001 style codes from existing values. */
export function allocateNextCode(existingCodes: string[], prefix: string, width = 6): string {
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`, 'i');
  let max = 0;
  for (const code of existingCodes) {
    const m = String(code).match(re);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(width, '0')}`;
}

export type OrgCodeKind =
  | 'investor'
  | 'fund'
  | 'asset'
  | 'portfolio'
  | 'unitHolder'
  | 'transaction'
  | 'journal'
  | 'subscription'
  | 'redemption'
  | 'capitalCall'
  | 'distribution'
  | 'dividend'
  | 'valuation'
  | 'nav';

export async function nextOrgCode(
  organisationId: string,
  kind: OrgCodeKind,
  prefix: string
): Promise<string> {
  const { prisma } = await import('./prisma.js');
  const startsWith = `${prefix}-`;
  let codes: string[] = [];

  switch (kind) {
    case 'investor':
      codes = (
        await prisma.investor.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'fund':
      codes = (
        await prisma.fund.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'asset':
      codes = (
        await prisma.asset.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'portfolio':
      codes = (
        await prisma.portfolio.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'unitHolder':
      codes = (
        await prisma.unitHolder.findMany({
          where: { organisationId, accountNumber: { startsWith } },
          select: { accountNumber: true }
        })
      ).map((r) => r.accountNumber);
      break;
    case 'transaction':
      codes = (
        await prisma.investmentTransaction.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'journal':
      codes = (
        await prisma.journalEntry.findMany({
          where: { organisationId, entryNumber: { startsWith } },
          select: { entryNumber: true }
        })
      ).map((r) => r.entryNumber);
      break;
    case 'subscription':
      codes = (
        await prisma.subscription.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'redemption':
      codes = (
        await prisma.redemption.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'capitalCall':
      codes = (
        await prisma.capitalCall.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'distribution':
      codes = (
        await prisma.distribution.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'dividend':
      codes = (
        await prisma.dividendDeclaration.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'valuation':
      codes = (
        await prisma.valuationRun.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
    case 'nav':
      codes = (
        await prisma.navRecord.findMany({
          where: { organisationId, code: { startsWith } },
          select: { code: true }
        })
      ).map((r) => r.code);
      break;
  }

  return allocateNextCode(codes, prefix);
}

export function optionalDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) throw httpError(400, 'Invalid date');
  return d;
}

export function optionalDecimal(value: unknown): Prisma.Decimal | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  try {
    return new Prisma.Decimal(String(value));
  } catch {
    throw httpError(400, 'Invalid decimal value');
  }
}
