import { prisma } from '../utils/prisma.js';
import {
  httpError,
  nextOrgCode,
  optionalDate,
  pick,
  requireString,
  serialize,
  shortId
} from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';

const investorInclude = {
  unitHolders: {
    include: { fund: { select: { id: true, code: true, name: true, status: true } } },
    orderBy: { openedAt: 'desc' as const }
  }
};

async function loadInvestor(organisationId: string, id: string) {
  const row = await prisma.investor.findFirst({
    where: { id, organisationId },
    include: investorInclude
  });
  if (!row) throw httpError(404, 'Investor not found');
  return row;
}

export async function listInvestors(
  user: AuthUser,
  opts?: { q?: string; status?: string; kycStatus?: string }
) {
  const q = opts?.q?.trim();
  const rows = await prisma.investor.findMany({
    where: {
      organisationId: user.organisationId,
      ...(opts?.status ? { status: opts.status } : {}),
      ...(opts?.kycStatus ? { kycStatus: opts.kycStatus } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q } },
              { fullName: { contains: q } },
              { legalName: { contains: q } },
              { email: { contains: q } }
            ]
          }
        : {})
    },
    include: {
      unitHolders: { select: { id: true, accountNumber: true, fundId: true, unitBalance: true, status: true } }
    },
    orderBy: { fullName: 'asc' }
  });
  return serialize(rows);
}

export async function getInvestor(actor: AuthUser, id: string) {
  return serialize(await loadInvestor(actor.organisationId, id));
}

export async function createInvestor(actor: AuthUser, body: Record<string, any>) {
  const fullName = requireString(pick(body, 'full_name', 'fullName'), 'full_name');
  const type = String(pick(body, 'type') ?? 'individual').trim() || 'individual';
  if (!['individual', 'corporate'].includes(type)) throw httpError(400, 'Invalid investor type');

  let code = String(pick(body, 'code') ?? '').trim();
  if (!code) code = await nextOrgCode(actor.organisationId, 'investor', 'INV');

  try {
    const created = await prisma.investor.create({
      data: {
        id: shortId('inv'),
        organisationId: actor.organisationId,
        code,
        type,
        fullName,
        legalName: (pick(body, 'legal_name', 'legalName') as string) || null,
        email: (pick(body, 'email') as string) || null,
        phone: (pick(body, 'phone') as string) || null,
        addressLine1: (pick(body, 'address_line1', 'addressLine1') as string) || null,
        city: (pick(body, 'city') as string) || null,
        state: (pick(body, 'state') as string) || null,
        country: String(pick(body, 'country') ?? 'NG') || 'NG',
        taxId: (pick(body, 'tax_id', 'taxId') as string) || null,
        idType: (pick(body, 'id_type', 'idType') as string) || null,
        idNumber: (pick(body, 'id_number', 'idNumber') as string) || null,
        kycStatus: String(pick(body, 'kyc_status', 'kycStatus') ?? 'pending') || 'pending',
        bankName: (pick(body, 'bank_name', 'bankName') as string) || null,
        bankAccountName: (pick(body, 'bank_account_name', 'bankAccountName') as string) || null,
        bankAccountNumber: (pick(body, 'bank_account_number', 'bankAccountNumber') as string) || null,
        bankSortCode: (pick(body, 'bank_sort_code', 'bankSortCode') as string) || null,
        status: String(pick(body, 'status') ?? 'active') || 'active',
        notes: (pick(body, 'notes') as string) || null,
        createdById: actor.id
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'investors',
      entityType: 'Investor',
      entityId: created.id,
      summary: `Created investor ${code}`
    });

    return serialize(await loadInvestor(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Investor code already exists');
    throw err;
  }
}

export async function updateInvestor(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.investor.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Investor not found');

  const data: Record<string, unknown> = {};
  if (pick(body, 'full_name', 'fullName') !== undefined) {
    data.fullName = requireString(pick(body, 'full_name', 'fullName'), 'full_name');
  }
  if (pick(body, 'type') !== undefined) {
    const type = String(pick(body, 'type')).trim();
    if (!['individual', 'corporate'].includes(type)) throw httpError(400, 'Invalid investor type');
    data.type = type;
  }
  if (pick(body, 'legal_name', 'legalName') !== undefined) {
    data.legalName = (pick(body, 'legal_name', 'legalName') as string) || null;
  }
  if (pick(body, 'email') !== undefined) data.email = (pick(body, 'email') as string) || null;
  if (pick(body, 'phone') !== undefined) data.phone = (pick(body, 'phone') as string) || null;
  if (pick(body, 'address_line1', 'addressLine1') !== undefined) {
    data.addressLine1 = (pick(body, 'address_line1', 'addressLine1') as string) || null;
  }
  if (pick(body, 'city') !== undefined) data.city = (pick(body, 'city') as string) || null;
  if (pick(body, 'state') !== undefined) data.state = (pick(body, 'state') as string) || null;
  if (pick(body, 'country') !== undefined) data.country = String(pick(body, 'country') || 'NG');
  if (pick(body, 'tax_id', 'taxId') !== undefined) {
    data.taxId = (pick(body, 'tax_id', 'taxId') as string) || null;
  }
  if (pick(body, 'id_type', 'idType') !== undefined) {
    data.idType = (pick(body, 'id_type', 'idType') as string) || null;
  }
  if (pick(body, 'id_number', 'idNumber') !== undefined) {
    data.idNumber = (pick(body, 'id_number', 'idNumber') as string) || null;
  }
  if (pick(body, 'kyc_status', 'kycStatus') !== undefined) {
    data.kycStatus = String(pick(body, 'kyc_status', 'kycStatus'));
  }
  if (pick(body, 'bank_name', 'bankName') !== undefined) {
    data.bankName = (pick(body, 'bank_name', 'bankName') as string) || null;
  }
  if (pick(body, 'bank_account_name', 'bankAccountName') !== undefined) {
    data.bankAccountName = (pick(body, 'bank_account_name', 'bankAccountName') as string) || null;
  }
  if (pick(body, 'bank_account_number', 'bankAccountNumber') !== undefined) {
    data.bankAccountNumber = (pick(body, 'bank_account_number', 'bankAccountNumber') as string) || null;
  }
  if (pick(body, 'bank_sort_code', 'bankSortCode') !== undefined) {
    data.bankSortCode = (pick(body, 'bank_sort_code', 'bankSortCode') as string) || null;
  }
  if (pick(body, 'status') !== undefined) data.status = String(pick(body, 'status'));
  if (pick(body, 'notes') !== undefined) data.notes = (pick(body, 'notes') as string) || null;

  await prisma.investor.update({ where: { id }, data: data as any });
  const updated = await loadInvestor(actor.organisationId, id);

  await writeAudit({
    user: actor,
    action: 'update',
    module: 'investors',
    entityType: 'Investor',
    entityId: id,
    summary: `Updated investor ${existing.code}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>
  });

  return serialize(updated);
}

async function loadUnitHolder(organisationId: string, id: string) {
  const row = await prisma.unitHolder.findFirst({
    where: { id, organisationId },
    include: {
      fund: { select: { id: true, code: true, name: true, status: true } },
      investor: { select: { id: true, code: true, fullName: true } }
    }
  });
  if (!row) throw httpError(404, 'Unit holder not found');
  return row;
}

export async function listUnitHolders(actor: AuthUser, investorId: string) {
  await loadInvestor(actor.organisationId, investorId);
  const rows = await prisma.unitHolder.findMany({
    where: { organisationId: actor.organisationId, investorId },
    include: { fund: { select: { id: true, code: true, name: true, status: true } } },
    orderBy: { openedAt: 'desc' }
  });
  return serialize(rows);
}

export async function listAllUnitHolders(
  actor: AuthUser,
  opts?: { fund_id?: string; investor_id?: string }
) {
  const rows = await prisma.unitHolder.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.fund_id ? { fundId: opts.fund_id } : {}),
      ...(opts?.investor_id ? { investorId: opts.investor_id } : {})
    },
    include: {
      fund: { select: { id: true, code: true, name: true, status: true } },
      investor: { select: { id: true, code: true, fullName: true } }
    },
    orderBy: { openedAt: 'desc' }
  });
  return serialize(rows);
}

export async function createUnitHolder(
  actor: AuthUser,
  investorId: string,
  body: Record<string, any>
) {
  await loadInvestor(actor.organisationId, investorId);
  const fundId = requireString(pick(body, 'fund_id', 'fundId'), 'fund_id');

  const fund = await prisma.fund.findFirst({
    where: { id: fundId, organisationId: actor.organisationId }
  });
  if (!fund) throw httpError(400, 'Fund not found');

  let accountNumber = String(pick(body, 'account_number', 'accountNumber') ?? '').trim();
  if (!accountNumber) {
    accountNumber = await nextOrgCode(actor.organisationId, 'unitHolder', 'UHA');
  }

  const openedAt = optionalDate(pick(body, 'opened_at', 'openedAt'));

  try {
    const created = await prisma.unitHolder.create({
      data: {
        id: shortId('uha'),
        organisationId: actor.organisationId,
        investorId,
        fundId,
        accountNumber,
        status: String(pick(body, 'status') ?? 'active') || 'active',
        notes: (pick(body, 'notes') as string) || null,
        ...(openedAt !== undefined ? { openedAt: openedAt ?? new Date() } : {})
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'investors',
      entityType: 'UnitHolder',
      entityId: created.id,
      summary: `Opened unit holder ${accountNumber} on fund ${fund.code}`
    });

    return serialize(await loadUnitHolder(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') {
      throw httpError(409, 'Unit holder account already exists for this investor/fund');
    }
    throw err;
  }
}

export async function updateUnitHolder(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.unitHolder.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Unit holder not found');

  const data: Record<string, unknown> = {};
  if (pick(body, 'status') !== undefined) data.status = String(pick(body, 'status'));
  if (pick(body, 'notes') !== undefined) data.notes = (pick(body, 'notes') as string) || null;
  if (pick(body, 'opened_at', 'openedAt') !== undefined) {
    const openedAt = optionalDate(pick(body, 'opened_at', 'openedAt'));
    if (openedAt === null) throw httpError(400, 'opened_at cannot be null');
    data.openedAt = openedAt;
  }

  await prisma.unitHolder.update({ where: { id }, data: data as any });
  const updated = await loadUnitHolder(actor.organisationId, id);

  await writeAudit({
    user: actor,
    action: 'update',
    module: 'investors',
    entityType: 'UnitHolder',
    entityId: id,
    summary: `Updated unit holder ${existing.accountNumber}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>
  });

  return serialize(updated);
}
