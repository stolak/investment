import { prisma } from '../utils/prisma.js';
import {
  httpError,
  pick,
  requireString,
  serialize,
  shortId
} from '../utils/helpers.js';
import { decryptSecret, encryptSecret } from '../utils/secret-box.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';
import { DEFAULT_ACCOUNT_KEYS } from './default-account.service.js';
import {
  defaultTradeStratixBaseUrl,
  getIntegrationMode,
  getTradeStratixClient
} from './tradestratix.client.js';

const PROVIDER = 'tradestratix';

function allowPlain(): boolean {
  return (
    process.env.INTEGRATION_ALLOW_PLAIN === 'true' ||
    process.env.INTEGRATION_ALLOW_PLAIN === '1'
  );
}

function storePassword(plain: string): string {
  if (allowPlain()) return plain;
  return encryptSecret(plain);
}

function connectionPublic(row: {
  id: string;
  organisationId: string;
  provider: string;
  baseUrl: string;
  username: string | null;
  passwordEnc: string | null;
  businessIdRemote: string | null;
  branchIdRemote: string | null;
  status: string;
  lastHealthAt: Date | null;
  lastError: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  const { passwordEnc: _pw, ...rest } = row;
  return serialize({
    ...rest,
    passwordSet: Boolean(_pw),
    integrationMode: getIntegrationMode()
  });
}

export async function getConnection(actor: AuthUser) {
  const row = await prisma.integrationConnection.findUnique({
    where: {
      organisationId_provider: {
        organisationId: actor.organisationId,
        provider: PROVIDER
      }
    }
  });
  if (!row) {
    return {
      provider: PROVIDER,
      base_url: defaultTradeStratixBaseUrl(),
      username: null,
      password_set: false,
      business_id_remote: null,
      branch_id_remote: null,
      status: 'disconnected',
      last_health_at: null,
      last_error: null,
      is_active: true,
      integration_mode: getIntegrationMode()
    };
  }
  return connectionPublic(row);
}

export async function upsertConnection(actor: AuthUser, body: Record<string, any>) {
  const baseUrl = requireString(
    pick(body, 'base_url', 'baseUrl') ?? defaultTradeStratixBaseUrl(),
    'base_url'
  );
  const username =
    pick(body, 'username') !== undefined
      ? String(pick(body, 'username') || '').trim() || null
      : undefined;
  const passwordRaw = pick(body, 'password');
  const branchIdRemote =
    pick(body, 'branch_id_remote', 'branchIdRemote') !== undefined
      ? String(pick(body, 'branch_id_remote', 'branchIdRemote') || '').trim() || null
      : undefined;
  const businessIdRemote =
    pick(body, 'business_id_remote', 'businessIdRemote') !== undefined
      ? String(pick(body, 'business_id_remote', 'businessIdRemote') || '').trim() || null
      : undefined;
  const isActive =
    pick(body, 'is_active', 'isActive') !== undefined
      ? Boolean(pick(body, 'is_active', 'isActive'))
      : undefined;

  const existing = await prisma.integrationConnection.findUnique({
    where: {
      organisationId_provider: {
        organisationId: actor.organisationId,
        provider: PROVIDER
      }
    }
  });

  const data: Record<string, unknown> = {
    baseUrl: baseUrl.replace(/\/+$/, '')
  };
  if (username !== undefined) data.username = username;
  if (branchIdRemote !== undefined) data.branchIdRemote = branchIdRemote;
  if (businessIdRemote !== undefined) data.businessIdRemote = businessIdRemote;
  if (isActive !== undefined) data.isActive = isActive;
  if (passwordRaw !== undefined && passwordRaw !== null && String(passwordRaw).length > 0) {
    data.passwordEnc = storePassword(String(passwordRaw));
  }

  let row;
  if (existing) {
    row = await prisma.integrationConnection.update({
      where: { id: existing.id },
      data
    });
  } else {
    if (!data.username) {
      throw httpError(400, 'username is required when creating a connection');
    }
    if (!data.passwordEnc) {
      throw httpError(400, 'password is required when creating a connection');
    }
    row = await prisma.integrationConnection.create({
      data: {
        id: shortId('ic'),
        organisationId: actor.organisationId,
        provider: PROVIDER,
        baseUrl: data.baseUrl as string,
        username: data.username as string,
        passwordEnc: data.passwordEnc as string,
        branchIdRemote: (data.branchIdRemote as string | null) ?? null,
        businessIdRemote: (data.businessIdRemote as string | null) ?? null,
        isActive: (data.isActive as boolean | undefined) ?? true,
        status: 'disconnected'
      }
    });
  }

  await writeAudit({
    user: actor,
    action: existing ? 'update' : 'create',
    module: 'integrations',
    entityType: 'IntegrationConnection',
    entityId: row.id,
    summary: `${existing ? 'Updated' : 'Created'} TradeStratix connection`
  });

  return connectionPublic(row);
}

async function loadCreds(organisationId: string) {
  const row = await prisma.integrationConnection.findUnique({
    where: {
      organisationId_provider: { organisationId, provider: PROVIDER }
    }
  });
  if (!row || !row.isActive) {
    throw httpError(400, 'TradeStratix connection is not configured');
  }
  if (!row.username || !row.passwordEnc) {
    throw httpError(400, 'TradeStratix credentials are incomplete');
  }
  let password: string;
  try {
    password = decryptSecret(row.passwordEnc);
  } catch (err: any) {
    throw httpError(400, err.message || 'Unable to decrypt stored password');
  }
  return { row, password };
}

export async function testConnection(actor: AuthUser) {
  const { row, password } = await loadCreds(actor.organisationId);
  const client = getTradeStratixClient();
  try {
    const token = await client.login(row.baseUrl, row.username!, password);
    await client.listAccounts(token, row.baseUrl, row.branchIdRemote);
    const updated = await prisma.integrationConnection.update({
      where: { id: row.id },
      data: {
        status: 'connected',
        lastHealthAt: new Date(),
        lastError: null
      }
    });
    await writeAudit({
      user: actor,
      action: 'test',
      module: 'integrations',
      entityType: 'IntegrationConnection',
      entityId: row.id,
      summary: 'TradeStratix connection test succeeded'
    });
    return connectionPublic(updated);
  } catch (err: any) {
    const updated = await prisma.integrationConnection.update({
      where: { id: row.id },
      data: {
        status: 'error',
        lastHealthAt: new Date(),
        lastError: err.message || 'Connection test failed'
      }
    });
    return connectionPublic(updated);
  }
}

export async function listRemoteAccounts(actor: AuthUser) {
  // Mock mode can return accounts even without a saved connection
  if (getIntegrationMode() === 'mock') {
    const client = getTradeStratixClient();
    const conn = await prisma.integrationConnection.findUnique({
      where: {
        organisationId_provider: {
          organisationId: actor.organisationId,
          provider: PROVIDER
        }
      }
    });
    const baseUrl = conn?.baseUrl || defaultTradeStratixBaseUrl();
    const token = await client.login(baseUrl, conn?.username || 'mock', 'mock');
    return client.listAccounts(token, baseUrl, conn?.branchIdRemote);
  }

  const { row, password } = await loadCreds(actor.organisationId);
  const client = getTradeStratixClient();
  const token = await client.login(row.baseUrl, row.username!, password);
  return client.listAccounts(token, row.baseUrl, row.branchIdRemote);
}

export async function listMappings(actor: AuthUser) {
  const rows = await prisma.accountMapping.findMany({
    where: { organisationId: actor.organisationId },
    orderBy: { settingKey: 'asc' }
  });
  return {
    keys: [...DEFAULT_ACCOUNT_KEYS],
    mappings: serialize(rows)
  };
}

export async function upsertMapping(actor: AuthUser, body: Record<string, any>) {
  const settingKey = requireString(pick(body, 'setting_key', 'settingKey'), 'setting_key');
  if (!(DEFAULT_ACCOUNT_KEYS as readonly string[]).includes(settingKey)) {
    throw httpError(400, `Unsupported setting_key. Allowed: ${DEFAULT_ACCOUNT_KEYS.join(', ')}`);
  }
  const remoteAccountId = requireString(
    pick(body, 'remote_account_id', 'remoteAccountId'),
    'remote_account_id'
  );
  const remoteAccountCode =
    pick(body, 'remote_account_code', 'remoteAccountCode') !== undefined
      ? String(pick(body, 'remote_account_code', 'remoteAccountCode') || '').trim() || null
      : undefined;
  const remoteAccountName =
    pick(body, 'remote_account_name', 'remoteAccountName') !== undefined
      ? String(pick(body, 'remote_account_name', 'remoteAccountName') || '').trim() || null
      : undefined;
  const description =
    pick(body, 'description') !== undefined
      ? String(pick(body, 'description') || '').trim() || null
      : undefined;

  const existing = await prisma.accountMapping.findUnique({
    where: {
      organisationId_settingKey: {
        organisationId: actor.organisationId,
        settingKey
      }
    }
  });

  let row;
  if (existing) {
    row = await prisma.accountMapping.update({
      where: { id: existing.id },
      data: {
        remoteAccountId,
        ...(remoteAccountCode !== undefined ? { remoteAccountCode } : {}),
        ...(remoteAccountName !== undefined ? { remoteAccountName } : {}),
        ...(description !== undefined ? { description } : {})
      }
    });
  } else {
    row = await prisma.accountMapping.create({
      data: {
        id: shortId('am'),
        organisationId: actor.organisationId,
        settingKey,
        remoteAccountId,
        remoteAccountCode: remoteAccountCode ?? null,
        remoteAccountName: remoteAccountName ?? null,
        description: description ?? null
      }
    });
  }

  await writeAudit({
    user: actor,
    action: existing ? 'update' : 'create',
    module: 'integrations',
    entityType: 'AccountMapping',
    entityId: row.id,
    summary: `Mapped ${settingKey} → remote ${remoteAccountId}`
  });

  return serialize(row);
}

export async function requireMappingsForKeys(organisationId: string, keys: string[]) {
  const rows = await prisma.accountMapping.findMany({
    where: { organisationId, settingKey: { in: keys } }
  });
  const map = new Map(rows.map((r) => [r.settingKey, r]));
  const missing = keys.filter((k) => !map.has(k));
  if (missing.length) {
    throw httpError(400, `Account mapping incomplete: ${missing.join(', ')}`);
  }
  return map;
}

/** Resolve stored connection + decrypted password for sync (internal). */
export async function getConnectionCredsForSync(organisationId: string) {
  return loadCreds(organisationId);
}
