import { prisma } from '../utils/prisma.js';
import { httpError, pick, requireString, serialize, shortId } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';

export const DEFAULT_ACCOUNT_KEYS = [
  'investment_asset',
  'cash_settlement',
  'realised_gain',
  'realised_loss',
  'investor_liability',
  'capital_contribution',
  'distribution_expense',
  'fee_income'
] as const;

export type DefaultAccountKey = (typeof DEFAULT_ACCOUNT_KEYS)[number];

/** Phase 2 keys required for investment transaction posting. */
export const TRANSACTION_ACCOUNT_KEYS = [
  'investment_asset',
  'cash_settlement',
  'realised_gain',
  'realised_loss'
] as const satisfies readonly DefaultAccountKey[];

export async function getDefaultAccountMap(organisationId: string) {
  const rows = await prisma.defaultAccountSetting.findMany({
    where: { organisationId },
    include: { account: true }
  });
  const map: Partial<Record<DefaultAccountKey, { settingId: string; accountId: string; account: any }>> =
    {};
  for (const row of rows) {
    if ((DEFAULT_ACCOUNT_KEYS as readonly string[]).includes(row.settingKey)) {
      map[row.settingKey as DefaultAccountKey] = {
        settingId: row.id,
        accountId: row.accountId,
        account: row.account
      };
    }
  }
  return map;
}

export async function requireAccountKeys(
  organisationId: string,
  keys: readonly DefaultAccountKey[]
) {
  const map = await getDefaultAccountMap(organisationId);
  const missing = keys.filter((k) => !map[k]?.accountId);
  if (missing.length) {
    throw httpError(400, `Default account mapping incomplete: ${missing.join(', ')}`);
  }
  return map as Record<DefaultAccountKey, { settingId: string; accountId: string; account: any }>;
}

export async function requireDefaultAccountMap(organisationId: string) {
  return requireAccountKeys(organisationId, TRANSACTION_ACCOUNT_KEYS);
}

export async function listDefaults(actor: AuthUser) {
  const rows = await prisma.defaultAccountSetting.findMany({
    where: { organisationId: actor.organisationId },
    include: { account: true },
    orderBy: { settingKey: 'asc' }
  });
  return serialize(rows);
}

export async function upsertDefault(actor: AuthUser, body: Record<string, any>) {
  const settingKey = requireString(pick(body, 'setting_key', 'settingKey'), 'setting_key');
  if (!(DEFAULT_ACCOUNT_KEYS as readonly string[]).includes(settingKey)) {
    throw httpError(400, `Unsupported setting_key. Allowed: ${DEFAULT_ACCOUNT_KEYS.join(', ')}`);
  }
  const accountId = requireString(pick(body, 'account_id', 'accountId'), 'account_id');
  const account = await prisma.glAccount.findFirst({
    where: { id: accountId, organisationId: actor.organisationId, isActive: true }
  });
  if (!account) throw httpError(400, 'GL account not found');

  const description =
    pick(body, 'description') !== undefined
      ? ((pick(body, 'description') as string) || null)
      : undefined;

  const existing = await prisma.defaultAccountSetting.findFirst({
    where: { organisationId: actor.organisationId, settingKey }
  });

  let row;
  if (existing) {
    row = await prisma.defaultAccountSetting.update({
      where: { id: existing.id },
      data: {
        accountId,
        ...(description !== undefined ? { description } : {})
      },
      include: { account: true }
    });
  } else {
    row = await prisma.defaultAccountSetting.create({
      data: {
        id: shortId('das'),
        organisationId: actor.organisationId,
        settingKey,
        accountId,
        description: description ?? null
      },
      include: { account: true }
    });
  }

  await writeAudit({
    user: actor,
    action: existing ? 'update' : 'create',
    module: 'accounting',
    entityType: 'DefaultAccountSetting',
    entityId: row.id,
    summary: `Mapped ${settingKey} → ${account.code}`
  });

  return serialize(row);
}
