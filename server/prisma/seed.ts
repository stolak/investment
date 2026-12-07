import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

function id(prefix: string) {
  return `${prefix}-${uuidv4().slice(0, 8)}`;
}

const MODULES = [
  'dashboard',
  'portfolios',
  'assets',
  'holdings',
  'transactions',
  'valuations',
  'funds',
  'nav',
  'unit_pricing',
  'investors',
  'subscriptions',
  'redemptions',
  'capital_calls',
  'contributions',
  'distributions',
  'dividends',
  'accounting',
  'reports',
  'integrations',
  'users',
  'roles',
  'settings',
  'audit',
  'notifications'
];

const ACTIONS = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'reject',
  'post',
  'reverse',
  'export',
  'print'
];

const EXTRA_PERMISSIONS: Array<{ code: string; name: string; module: string; action: string }> = [
  { code: 'nav.calculate', name: 'Calculate NAV', module: 'nav', action: 'calculate' },
  { code: 'nav.approve', name: 'Approve NAV', module: 'nav', action: 'approve' },
  { code: 'integrations.sync', name: 'Sync integrations', module: 'integrations', action: 'sync' },
  { code: 'investors.kyc', name: 'Manage investor KYC', module: 'investors', action: 'kyc' },
  { code: 'accounting.coa', name: 'Chart of accounts', module: 'accounting', action: 'coa' },
  { code: 'accounting.journals', name: 'Journal entries', module: 'accounting', action: 'journals' },
  { code: 'accounting.mapping', name: 'Account mapping', module: 'accounting', action: 'mapping' },
  { code: 'reports.regulatory', name: 'Regulatory reports', module: 'reports', action: 'regulatory' }
];

const SYSTEM_ROLES = [
  { code: 'system_admin', name: 'System Admin', sortOrder: 1, description: 'Full platform access' },
  { code: 'managing_director', name: 'Managing Director', sortOrder: 2, description: 'Executive view and approvals' },
  { code: 'portfolio_manager', name: 'Portfolio Manager', sortOrder: 3, description: 'Portfolios, holdings, valuations' },
  { code: 'fund_accountant', name: 'Fund Accountant', sortOrder: 4, description: 'NAV, journals, fund accounts' },
  { code: 'investment_ops', name: 'Investment Operations', sortOrder: 5, description: 'Subscriptions, redemptions, capital ops' },
  { code: 'investor_relations', name: 'Investor Relations', sortOrder: 6, description: 'Investors and statements' },
  { code: 'compliance_officer', name: 'Compliance Officer', sortOrder: 7, description: 'Audit and regulatory oversight' },
  { code: 'auditor', name: 'Auditor', sortOrder: 8, description: 'Read-only with export' },
  { code: 'viewer', name: 'Viewer', sortOrder: 9, description: 'Dashboard and approved reports' }
];

const MENUS = [
  { code: 'dashboard', name: 'Dashboard', route: 'dashboard', section: 'Overview', sortOrder: 1, icon: 'LayoutDashboard' },
  { code: 'portfolios', name: 'Portfolios', route: 'portfolios', section: 'Investment Management', sortOrder: 10, icon: 'Briefcase' },
  { code: 'assets', name: 'Asset Register', route: 'assets', section: 'Investment Management', sortOrder: 11, icon: 'Landmark' },
  { code: 'holdings', name: 'Holdings', route: 'holdings', section: 'Investment Management', sortOrder: 12, icon: 'Layers' },
  { code: 'transactions', name: 'Investment Transactions', route: 'transactions', section: 'Investment Management', sortOrder: 13, icon: 'ArrowLeftRight' },
  { code: 'valuations', name: 'Market Valuation', route: 'valuations', section: 'Investment Management', sortOrder: 14, icon: 'LineChart' },
  { code: 'funds', name: 'Funds', route: 'funds', section: 'Fund Management', sortOrder: 20, icon: 'PieChart' },
  { code: 'nav', name: 'NAV Management', route: 'nav', section: 'Fund Management', sortOrder: 21, icon: 'Calculator' },
  { code: 'unit_pricing', name: 'Unit Pricing', route: 'unit_pricing', section: 'Fund Management', sortOrder: 22, icon: 'BadgeDollarSign' },
  { code: 'investors', name: 'Investors', route: 'investors', section: 'Investor Management', sortOrder: 30, icon: 'Users' },
  { code: 'subscriptions', name: 'Subscriptions', route: 'subscriptions', section: 'Investor Management', sortOrder: 31, icon: 'UserPlus' },
  { code: 'redemptions', name: 'Redemptions', route: 'redemptions', section: 'Investor Management', sortOrder: 32, icon: 'UserMinus' },
  { code: 'capital_calls', name: 'Capital Calls', route: 'capital_calls', section: 'Capital Management', sortOrder: 40, icon: 'PhoneCall' },
  { code: 'contributions', name: 'Contributions', route: 'contributions', section: 'Capital Management', sortOrder: 41, icon: 'HandCoins' },
  { code: 'distributions', name: 'Distributions', route: 'distributions', section: 'Capital Management', sortOrder: 42, icon: 'Banknote' },
  { code: 'dividends', name: 'Dividends', route: 'dividends', section: 'Capital Management', sortOrder: 43, icon: 'Coins' },
  { code: 'accounting', name: 'Accounting', route: 'accounting', section: 'Accounting', sortOrder: 50, icon: 'BookOpen' },
  { code: 'reports', name: 'Reports', route: 'reports', section: 'Reports', sortOrder: 60, icon: 'BarChart3' },
  { code: 'integrations', name: 'Integrations', route: 'integrations', section: 'Integrations', sortOrder: 70, icon: 'Plug' },
  { code: 'users', name: 'Users', route: 'users', section: 'Administration', sortOrder: 80, icon: 'UserCog' },
  { code: 'roles', name: 'Roles & Permissions', route: 'roles', section: 'Administration', sortOrder: 81, icon: 'Shield' },
  { code: 'settings', name: 'Settings', route: 'settings', section: 'Administration', sortOrder: 82, icon: 'Settings' },
  { code: 'audit', name: 'Audit Log', route: 'audit', section: 'Administration', sortOrder: 83, icon: 'ScrollText' }
];

function resolvePermissionCodes(spec: string[] | '*', allCodes: string[]): string[] {
  if (spec === '*') return [...allCodes];
  const out = new Set<string>();
  for (const item of spec) {
    if (item === '*') {
      for (const c of allCodes) out.add(c);
      continue;
    }
    if (item.endsWith('.*')) {
      const prefix = item.slice(0, -1);
      for (const c of allCodes) {
        if (c.startsWith(prefix)) out.add(c);
      }
      continue;
    }
    if (allCodes.includes(item)) out.add(item);
  }
  return [...out];
}

const ROLE_ACCESS: Record<string, { menus: string[] | '*'; permissions: string[] | '*' }> = {
  system_admin: { menus: '*', permissions: '*' },
  managing_director: {
    menus: '*',
    permissions: [
      'dashboard.*',
      'portfolios.*',
      'assets.*',
      'holdings.*',
      'transactions.view',
      'transactions.approve',
      'transactions.reject',
      'transactions.export',
      'valuations.*',
      'funds.*',
      'nav.view',
      'nav.approve',
      'nav.export',
      'unit_pricing.view',
      'investors.*',
      'subscriptions.view',
      'subscriptions.approve',
      'subscriptions.reject',
      'redemptions.view',
      'redemptions.approve',
      'redemptions.reject',
      'capital_calls.view',
      'capital_calls.approve',
      'capital_calls.reject',
      'contributions.view',
      'contributions.reject',
      'distributions.view',
      'distributions.approve',
      'distributions.reject',
      'dividends.view',
      'dividends.approve',
      'dividends.reject',
      'accounting.view',
      'accounting.coa',
      'accounting.journals',
      'accounting.export',
      'reports.*',
      'integrations.view',
      'users.view',
      'roles.view',
      'settings.view',
      'audit.view',
      'audit.export',
      'notifications.view'
    ]
  },
  portfolio_manager: {
    menus: [
      'dashboard',
      'portfolios',
      'assets',
      'holdings',
      'transactions',
      'valuations',
      'funds',
      'nav',
      'unit_pricing',
      'reports',
      'audit'
    ],
    permissions: [
      'dashboard.view',
      'portfolios.*',
      'assets.*',
      'holdings.*',
      'transactions.*',
      'valuations.*',
      'funds.view',
      'nav.view',
      'unit_pricing.view',
      'reports.view',
      'reports.export',
      'audit.view'
    ]
  },
  fund_accountant: {
    menus: [
      'dashboard',
      'portfolios',
      'assets',
      'holdings',
      'transactions',
      'valuations',
      'funds',
      'nav',
      'unit_pricing',
      'subscriptions',
      'redemptions',
      'capital_calls',
      'contributions',
      'distributions',
      'dividends',
      'accounting',
      'integrations',
      'reports',
      'audit'
    ],
    permissions: [
      'dashboard.view',
      'portfolios.view',
      'assets.view',
      'holdings.view',
      'transactions.view',
      'transactions.create',
      'transactions.edit',
      'transactions.approve',
      'transactions.reject',
      'transactions.post',
      'valuations.*',
      'funds.*',
      'investors.view',
      'nav.*',
      'nav.calculate',
      'nav.approve',
      'unit_pricing.*',
      'subscriptions.view',
      'subscriptions.create',
      'subscriptions.edit',
      'subscriptions.approve',
      'subscriptions.reject',
      'subscriptions.post',
      'redemptions.view',
      'redemptions.create',
      'redemptions.edit',
      'redemptions.approve',
      'redemptions.reject',
      'redemptions.post',
      'capital_calls.view',
      'capital_calls.create',
      'capital_calls.edit',
      'contributions.*',
      'distributions.view',
      'distributions.create',
      'distributions.edit',
      'dividends.view',
      'dividends.create',
      'dividends.edit',
      'accounting.*',
      'accounting.coa',
      'accounting.journals',
      'accounting.mapping',
      'integrations.view',
      'integrations.edit',
      'integrations.sync',
      'reports.*',
      'audit.view'
    ]
  },
  investment_ops: {
    menus: [
      'dashboard',
      'investors',
      'subscriptions',
      'redemptions',
      'capital_calls',
      'contributions',
      'distributions',
      'dividends',
      'funds',
      'reports'
    ],
    permissions: [
      'dashboard.view',
      'investors.view',
      'investors.create',
      'investors.edit',
      'investors.kyc',
      'subscriptions.*',
      'redemptions.*',
      'capital_calls.*',
      'contributions.*',
      'distributions.*',
      'dividends.*',
      'funds.view',
      'reports.view',
      'reports.export'
    ]
  },
  investor_relations: {
    menus: ['dashboard', 'investors', 'subscriptions', 'redemptions', 'distributions', 'dividends', 'reports'],
    permissions: [
      'dashboard.view',
      'investors.view',
      'investors.create',
      'investors.edit',
      'investors.kyc',
      'subscriptions.view',
      'subscriptions.create',
      'redemptions.view',
      'redemptions.create',
      'distributions.view',
      'dividends.view',
      'reports.view',
      'reports.print',
      'reports.export'
    ]
  },
  compliance_officer: {
    menus: ['dashboard', 'investors', 'reports', 'audit', 'integrations'],
    permissions: [
      'dashboard.view',
      'investors.view',
      'investors.kyc',
      'reports.*',
      'reports.regulatory',
      'audit.view',
      'audit.export',
      'integrations.view'
    ]
  },
  auditor: {
    menus: [
      'dashboard',
      'portfolios',
      'holdings',
      'funds',
      'nav',
      'investors',
      'accounting',
      'reports',
      'audit'
    ],
    permissions: [
      'dashboard.view',
      'portfolios.view',
      'holdings.view',
      'funds.view',
      'nav.view',
      'investors.view',
      'accounting.view',
      'accounting.coa',
      'accounting.journals',
      'reports.view',
      'reports.export',
      'reports.print',
      'audit.view',
      'audit.export'
    ]
  },
  viewer: {
    menus: ['dashboard', 'reports'],
    permissions: ['dashboard.view', 'reports.view', 'reports.print']
  }
};

async function main() {
  console.log('Seeding Zigma-Alpha IMS…');

  // Permissions grid
  const allPermissionCodes: string[] = [];
  let sort = 0;
  for (const module of MODULES) {
    for (const action of ACTIONS) {
      const code = `${module}.${action}`;
      allPermissionCodes.push(code);
      sort += 1;
      await prisma.permission.upsert({
        where: { code },
        update: {
          name: `${module} ${action}`,
          module,
          action,
          isActive: true,
          sortOrder: sort
        },
        create: {
          id: id('prm'),
          code,
          name: `${module} ${action}`,
          module,
          action,
          isActive: true,
          sortOrder: sort
        }
      });
    }
  }

  for (const extra of EXTRA_PERMISSIONS) {
    if (!allPermissionCodes.includes(extra.code)) allPermissionCodes.push(extra.code);
    sort += 1;
    await prisma.permission.upsert({
      where: { code: extra.code },
      update: {
        name: extra.name,
        module: extra.module,
        action: extra.action,
        isActive: true,
        sortOrder: sort
      },
      create: {
        id: id('prm'),
        code: extra.code,
        name: extra.name,
        module: extra.module,
        action: extra.action,
        isActive: true,
        sortOrder: sort
      }
    });
  }

  const permissions = await prisma.permission.findMany({ where: { isActive: true } });
  const permissionByCode = new Map(permissions.map((p) => [p.code, p]));
  const allCodes = permissions.map((p) => p.code);

  // System roles
  const roleByCode = new Map<string, { id: string; code: string }>();
  for (const role of SYSTEM_ROLES) {
    const existing = await prisma.role.findFirst({
      where: { code: role.code, organisationId: null }
    });
    const row = existing
      ? await prisma.role.update({
          where: { id: existing.id },
          data: {
            name: role.name,
            description: role.description,
            isSystem: true,
            isActive: true,
            sortOrder: role.sortOrder
          }
        })
      : await prisma.role.create({
          data: {
            id: id('rol'),
            organisationId: null,
            code: role.code,
            name: role.name,
            description: role.description,
            isSystem: true,
            isActive: true,
            sortOrder: role.sortOrder
          }
        });
    roleByCode.set(role.code, row);
  }

  // Menus
  const menuByCode = new Map<string, { id: string; code: string }>();
  for (const menu of MENUS) {
    const existing = await prisma.menu.findFirst({
      where: { code: menu.code, organisationId: null }
    });
    const row = existing
      ? await prisma.menu.update({
          where: { id: existing.id },
          data: {
            name: menu.name,
            route: menu.route,
            icon: menu.icon,
            section: menu.section,
            sortOrder: menu.sortOrder,
            isActive: true
          }
        })
      : await prisma.menu.create({
          data: {
            id: id('mnu'),
            organisationId: null,
            code: menu.code,
            name: menu.name,
            route: menu.route,
            icon: menu.icon,
            section: menu.section,
            sortOrder: menu.sortOrder,
            isActive: true
          }
        });
    menuByCode.set(menu.code, row);
  }

  // Role access sync
  for (const [code, access] of Object.entries(ROLE_ACCESS)) {
    const role = roleByCode.get(code);
    if (!role) continue;

    const permCodes = resolvePermissionCodes(access.permissions, allCodes);
    const menuCodes = access.menus === '*' ? MENUS.map((m) => m.code) : access.menus;

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    const permRows = permCodes
      .map((c) => permissionByCode.get(c))
      .filter(Boolean)
      .map((p) => ({ roleId: role.id, permissionId: p!.id }));
    if (permRows.length) await prisma.rolePermission.createMany({ data: permRows });

    await prisma.roleMenu.deleteMany({ where: { roleId: role.id } });
    const menuRows = menuCodes
      .map((c) => menuByCode.get(c))
      .filter(Boolean)
      .map((m) => ({ roleId: role.id, menuId: m!.id }));
    if (menuRows.length) await prisma.roleMenu.createMany({ data: menuRows });
  }

  // Organisation
  let org = await prisma.organisation.findFirst({
    where: { name: 'Zigma-Alpha Asset Management Ltd' }
  });
  if (!org) {
    org = await prisma.organisation.create({
      data: {
        id: id('org'),
        name: 'Zigma-Alpha Asset Management Ltd',
        legalName: 'Zigma-Alpha Asset Management Ltd',
        email: 'ops@zigma-alpha.com',
        phone: '+2340000000000',
        country: 'NG',
        defaultCurrency: 'NGN',
        timezone: 'Africa/Lagos',
        fiscalYearStartMonth: 1,
        status: 'active'
      }
    });
  }

  // Default asset categories (idempotent)
  const DEFAULT_CATEGORIES = [
    { code: 'EQUITY', name: 'Equity', sortOrder: 1 },
    { code: 'BOND', name: 'Bond', sortOrder: 2 },
    { code: 'FUND_UNIT', name: 'Fund Unit', sortOrder: 3 },
    { code: 'CASH', name: 'Cash', sortOrder: 4 },
    { code: 'OTHER', name: 'Other', sortOrder: 5 }
  ];
  for (const cat of DEFAULT_CATEGORIES) {
    const existing = await prisma.assetCategory.findFirst({
      where: { organisationId: org.id, code: cat.code }
    });
    if (!existing) {
      await prisma.assetCategory.create({
        data: {
          id: id('acat'),
          organisationId: org.id,
          code: cat.code,
          name: cat.name,
          sortOrder: cat.sortOrder,
          isActive: true
        }
      });
    } else {
      await prisma.assetCategory.update({
        where: { id: existing.id },
        data: { name: cat.name, sortOrder: cat.sortOrder, isActive: true }
      });
    }
  }

  // Default GL accounts + account settings (idempotent)
  const DEFAULT_GL_ACCOUNTS = [
    { code: '1100', name: 'Investment Assets', accountType: 'asset', settingKey: 'investment_asset' },
    { code: '1200', name: 'Cash / Settlement', accountType: 'asset', settingKey: 'cash_settlement' },
    { code: '2100', name: 'Investor Liability', accountType: 'liability', settingKey: 'investor_liability' },
    { code: '3200', name: 'Capital Contributions', accountType: 'equity', settingKey: 'capital_contribution' },
    { code: '4100', name: 'Realised Gains', accountType: 'revenue', settingKey: 'realised_gain' },
    { code: '4200', name: 'Fee Income', accountType: 'revenue', settingKey: 'fee_income' },
    { code: '5100', name: 'Realised Losses', accountType: 'expense', settingKey: 'realised_loss' },
    { code: '5200', name: 'Distribution Expense', accountType: 'expense', settingKey: 'distribution_expense' }
  ];
  for (const acct of DEFAULT_GL_ACCOUNTS) {
    let gl = await prisma.glAccount.findFirst({
      where: { organisationId: org.id, code: acct.code }
    });
    if (!gl) {
      gl = await prisma.glAccount.create({
        data: {
          id: id('gla'),
          organisationId: org.id,
          code: acct.code,
          name: acct.name,
          accountType: acct.accountType,
          isActive: true,
          isSystem: true
        }
      });
    } else {
      gl = await prisma.glAccount.update({
        where: { id: gl.id },
        data: {
          name: acct.name,
          accountType: acct.accountType,
          isActive: true,
          isSystem: true
        }
      });
    }

    const existingSetting = await prisma.defaultAccountSetting.findFirst({
      where: { organisationId: org.id, settingKey: acct.settingKey }
    });
    if (!existingSetting) {
      await prisma.defaultAccountSetting.create({
        data: {
          id: id('das'),
          organisationId: org.id,
          settingKey: acct.settingKey,
          accountId: gl.id,
          description: `Default ${acct.name}`
        }
      });
    } else {
      await prisma.defaultAccountSetting.update({
        where: { id: existingSetting.id },
        data: { accountId: gl.id, description: `Default ${acct.name}` }
      });
    }
  }

  const adminRole = roleByCode.get('system_admin')!;
  const accountantRole = roleByCode.get('fund_accountant')!;
  const opsRole = roleByCode.get('investment_ops')!;

  const adminHash = await bcrypt.hash('Admin@123', 10);
  let admin = await prisma.user.findFirst({
    where: { organisationId: org.id, username: 'admin' }
  });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        id: id('usr'),
        organisationId: org.id,
        username: 'admin',
        passwordHash: adminHash,
        fullName: 'System Administrator',
        role: 'system_admin',
        email: 'admin@zigma-alpha.com',
        department: 'IT',
        status: 'active',
        userRoles: { create: [{ roleId: adminRole.id }] }
      }
    });
  } else {
    await prisma.user.update({
      where: { id: admin.id },
      data: { passwordHash: adminHash, role: 'system_admin', status: 'active' }
    });
    await prisma.userRole.deleteMany({ where: { userId: admin.id } });
    await prisma.userRole.create({ data: { userId: admin.id, roleId: adminRole.id } });
  }

  const acctHash = await bcrypt.hash('Accountant@123', 10);
  let accountant = await prisma.user.findFirst({
    where: { organisationId: org.id, username: 'fund_accountant' }
  });
  if (!accountant) {
    accountant = await prisma.user.create({
      data: {
        id: id('usr'),
        organisationId: org.id,
        username: 'fund_accountant',
        passwordHash: acctHash,
        fullName: 'Demo Fund Accountant',
        role: 'fund_accountant',
        email: 'accountant@zigma-alpha.com',
        department: 'Finance',
        status: 'active',
        userRoles: { create: [{ roleId: accountantRole.id }] }
      }
    });
  } else {
    await prisma.user.update({
      where: { id: accountant.id },
      data: { passwordHash: acctHash, role: 'fund_accountant', status: 'active' }
    });
    await prisma.userRole.deleteMany({ where: { userId: accountant.id } });
    await prisma.userRole.create({ data: { userId: accountant.id, roleId: accountantRole.id } });
  }

  const opsHash = await bcrypt.hash('Ops@123', 10);
  let opsUser = await prisma.user.findFirst({
    where: { organisationId: org.id, username: 'investment_ops' }
  });
  if (!opsUser) {
    opsUser = await prisma.user.create({
      data: {
        id: id('usr'),
        organisationId: org.id,
        username: 'investment_ops',
        passwordHash: opsHash,
        fullName: 'Demo Investment Ops',
        role: 'investment_ops',
        email: 'ops@zigma-alpha.com',
        department: 'Operations',
        status: 'active',
        userRoles: { create: [{ roleId: opsRole.id }] }
      }
    });
  } else {
    await prisma.user.update({
      where: { id: opsUser.id },
      data: { passwordHash: opsHash, role: 'investment_ops', status: 'active' }
    });
    await prisma.userRole.deleteMany({ where: { userId: opsUser.id } });
    await prisma.userRole.create({ data: { userId: opsUser.id, roleId: opsRole.id } });
  }

  const mdRole = roleByCode.get('managing_director')!;
  const mdHash = await bcrypt.hash('Director@123', 10);
  let mdUser = await prisma.user.findFirst({
    where: { organisationId: org.id, username: 'managing_director' }
  });
  if (!mdUser) {
    mdUser = await prisma.user.create({
      data: {
        id: id('usr'),
        organisationId: org.id,
        username: 'managing_director',
        passwordHash: mdHash,
        fullName: 'Demo Managing Director',
        role: 'managing_director',
        email: 'director@zigma-alpha.com',
        department: 'Executive',
        status: 'active',
        userRoles: { create: [{ roleId: mdRole.id }] }
      }
    });
  } else {
    await prisma.user.update({
      where: { id: mdUser.id },
      data: { passwordHash: mdHash, role: 'managing_director', status: 'active' }
    });
    await prisma.userRole.deleteMany({ where: { userId: mdUser.id } });
    await prisma.userRole.create({ data: { userId: mdUser.id, roleId: mdRole.id } });
  }

  const demo = await seedLearningDemo({
    organisationId: org.id,
    adminId: admin.id,
    opsId: opsUser.id,
    accountantId: accountant.id
  });

  console.log('Seed complete.');
  console.log(`  Organisation: ${org.name} (${org.id})`);
  console.log(`  Admin:        admin / Admin@123`);
  console.log(`  Demo:         fund_accountant / Accountant@123`);
  console.log(`  Demo:         investment_ops / Ops@123`);
  console.log(`  Demo:         managing_director / Director@123`);
  console.log(`  Permissions:  ${allCodes.length}`);
  console.log(`  Roles:        ${SYSTEM_ROLES.length}`);
  console.log(`  Menus:        ${MENUS.length}`);
  console.log('  Learning demo:');
  console.log(`    Fund:         ${demo.fundCode} — ${demo.fundName}`);
  console.log(`    Portfolio:    ${demo.portfolioCode}`);
  console.log(`    Assets:       ${demo.assetCodes.join(', ')}`);
  console.log(`    Investors:    ${demo.investorCodes.join(', ')}`);
  console.log(`    Unit price:   ${demo.unitPrice} (published NAV)`);
  console.log(`    Try next:     approve pending SUB/TXN as fund_accountant or managing_director`);
}

/** Sample unit-trust book so a new learner can click through the happy path. */
async function seedLearningDemo(opts: {
  organisationId: string;
  adminId: string;
  opsId: string;
  accountantId: string;
}) {
  const { organisationId: orgId, adminId, opsId, accountantId } = opts;

  const day = (offset = 0) => {
    const d = new Date();
    d.setUTCHours(12, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() + offset);
    return d;
  };

  async function upsertByCode<T extends { id: string }>(
    find: () => Promise<T | null>,
    create: () => Promise<T>,
    update: (row: T) => Promise<T>
  ) {
    const existing = await find();
    return existing ? update(existing) : create();
  }

  const equityCat = await prisma.assetCategory.findFirst({
    where: { organisationId: orgId, code: 'EQUITY' }
  });
  const fixedCat = await prisma.assetCategory.findFirst({
    where: { organisationId: orgId, code: 'FIXED_INCOME' }
  });

  const fund = await upsertByCode(
    () => prisma.fund.findFirst({ where: { organisationId: orgId, code: 'FND-DEMO' } }),
    () =>
      prisma.fund.create({
        data: {
          id: id('fnd'),
          organisationId: orgId,
          code: 'FND-DEMO',
          name: 'Alpha Equity Unit Trust',
          strategy: 'Nigerian equity growth',
          baseCurrency: 'NGN',
          inceptionDate: day(-120),
          status: 'active',
          description: 'Demo open-ended unit trust for learning the IMS dealing cycle.',
          outstandingUnits: 0,
          createdById: adminId
        }
      }),
    (row) =>
      prisma.fund.update({
        where: { id: row.id },
        data: {
          name: 'Alpha Equity Unit Trust',
          strategy: 'Nigerian equity growth',
          status: 'active',
          description: 'Demo open-ended unit trust for learning the IMS dealing cycle.'
        }
      })
  );

  const portfolio = await upsertByCode(
    () => prisma.portfolio.findFirst({ where: { organisationId: orgId, code: 'PRT-DEMO' } }),
    () =>
      prisma.portfolio.create({
        data: {
          id: id('prt'),
          organisationId: orgId,
          fundId: fund.id,
          code: 'PRT-DEMO',
          name: 'Core Equity Book',
          baseCurrency: 'NGN',
          status: 'active',
          inceptionDate: day(-120),
          managerName: 'Demo Portfolio Manager',
          description: 'Main dealing book for Alpha Equity Unit Trust.',
          createdById: adminId
        }
      }),
    (row) =>
      prisma.portfolio.update({
        where: { id: row.id },
        data: {
          fundId: fund.id,
          name: 'Core Equity Book',
          status: 'active',
          managerName: 'Demo Portfolio Manager'
        }
      })
  );

  const assetDefs = [
    {
      code: 'AST-DANGCEM',
      name: 'Dangote Cement',
      assetClass: 'equity',
      ticker: 'DANGCEM',
      exchange: 'NGX',
      categoryId: equityCat?.id ?? null,
      price: 678,
      qty: 4000,
      buyPrice: 650
    },
    {
      code: 'AST-MTNN',
      name: 'MTN Nigeria',
      assetClass: 'equity',
      ticker: 'MTNN',
      exchange: 'NGX',
      categoryId: equityCat?.id ?? null,
      price: 220,
      qty: 8000,
      buyPrice: 205
    },
    {
      code: 'AST-FGN2030',
      name: 'FGN Bond 2030',
      assetClass: 'bond',
      ticker: 'FGN2030',
      exchange: 'FMDQ',
      categoryId: fixedCat?.id ?? null,
      price: 98.5,
      qty: 5000,
      buyPrice: 97
    }
  ] as const;

  const assets: Array<{ id: string; code: string; price: number; qty: number; buyPrice: number }> =
    [];
  for (const a of assetDefs) {
    const row = await upsertByCode(
      () => prisma.asset.findFirst({ where: { organisationId: orgId, code: a.code } }),
      () =>
        prisma.asset.create({
          data: {
            id: id('ast'),
            organisationId: orgId,
            categoryId: a.categoryId,
            code: a.code,
            name: a.name,
            assetClass: a.assetClass,
            currency: 'NGN',
            ticker: a.ticker,
            exchange: a.exchange,
            status: 'active',
            createdById: adminId
          }
        }),
      (existing) =>
        prisma.asset.update({
          where: { id: existing.id },
          data: {
            name: a.name,
            assetClass: a.assetClass,
            categoryId: a.categoryId,
            ticker: a.ticker,
            exchange: a.exchange,
            status: 'active'
          }
        })
    );
    assets.push({
      id: row.id,
      code: a.code,
      price: a.price,
      qty: a.qty,
      buyPrice: a.buyPrice
    });
  }

  for (const a of assets) {
    await upsertByCode(
      () =>
        prisma.marketPrice.findFirst({
          where: { organisationId: orgId, assetId: a.id, asOfDate: day(0) }
        }),
      () =>
        prisma.marketPrice.create({
          data: {
            id: id('mpx'),
            organisationId: orgId,
            assetId: a.id,
            asOfDate: day(0),
            price: a.price,
            currency: 'NGN',
            source: 'manual',
            notes: 'Demo market price',
            createdById: accountantId
          }
        }),
      (row) =>
        prisma.marketPrice.update({
          where: { id: row.id },
          data: { price: a.price, notes: 'Demo market price' }
        })
    );
  }

  let txnSeq = 1;
  for (const a of assets) {
    const code = `TXN-DEMO-${String(txnSeq).padStart(3, '0')}`;
    txnSeq += 1;
    const gross = Number((a.qty * a.buyPrice).toFixed(2));
    const existingTxn = await prisma.investmentTransaction.findFirst({
      where: { organisationId: orgId, code }
    });
    if (!existingTxn) {
      await prisma.investmentTransaction.create({
        data: {
          id: id('txn'),
          organisationId: orgId,
          portfolioId: portfolio.id,
          assetId: a.id,
          fundId: fund.id,
          code,
          txnType: 'buy',
          tradeDate: day(-30),
          settlementDate: day(-29),
          quantity: a.qty,
          price: a.buyPrice,
          grossAmount: gross,
          fees: 0,
          netAmount: gross,
          currency: 'NGN',
          status: 'posted',
          memo: 'Demo seeded buy (posted)',
          createdById: opsId,
          submittedById: opsId,
          submittedAt: day(-30),
          approvedById: accountantId,
          approvedAt: day(-30),
          postedById: accountantId,
          postedAt: day(-30)
        }
      });
    }

    const totalCost = Number((a.qty * a.buyPrice).toFixed(2));
    await upsertByCode(
      () =>
        prisma.holding.findFirst({
          where: { portfolioId: portfolio.id, assetId: a.id }
        }),
      () =>
        prisma.holding.create({
          data: {
            id: id('hld'),
            organisationId: orgId,
            portfolioId: portfolio.id,
            assetId: a.id,
            quantity: a.qty,
            averageCost: a.buyPrice,
            totalCost,
            currency: 'NGN',
            status: 'active',
            createdById: accountantId
          }
        }),
      (row) =>
        prisma.holding.update({
          where: { id: row.id },
          data: {
            quantity: a.qty,
            averageCost: a.buyPrice,
            totalCost,
            status: 'active'
          }
        })
    );
  }

  // Pending buy for maker-checker practice (created by ops → approve as accountant/MD)
  const pendingTxnCode = 'TXN-DEMO-PENDING';
  const dangcem = assets.find((a) => a.code === 'AST-DANGCEM')!;
  if (
    !(await prisma.investmentTransaction.findFirst({
      where: { organisationId: orgId, code: pendingTxnCode }
    }))
  ) {
    await prisma.investmentTransaction.create({
      data: {
        id: id('txn'),
        organisationId: orgId,
        portfolioId: portfolio.id,
        assetId: dangcem.id,
        fundId: fund.id,
        code: pendingTxnCode,
        txnType: 'buy',
        tradeDate: day(0),
        settlementDate: day(1),
        quantity: 500,
        price: dangcem.price,
        grossAmount: Number((500 * dangcem.price).toFixed(2)),
        fees: 0,
        netAmount: Number((500 * dangcem.price).toFixed(2)),
        currency: 'NGN',
        status: 'pending_approval',
        memo: 'Demo pending trade — approve as fund_accountant or managing_director',
        createdById: opsId,
        submittedById: opsId,
        submittedAt: day(0)
      }
    });
  }

  const investors = [
    {
      code: 'INV-ADA',
      type: 'individual',
      fullName: 'Ada Okonkwo',
      email: 'ada.okonkwo@example.com',
      phone: '+2348010000001',
      accountNumber: 'UH-ADA-DEMO',
      postedUnits: 30000,
      postedAmount: 3_000_000
    },
    {
      code: 'INV-LAGOS',
      type: 'corporate',
      fullName: 'Lagos Pension Trustees Ltd',
      legalName: 'Lagos Pension Trustees Limited',
      email: 'invest@lagospension.example.com',
      phone: '+2348010000002',
      accountNumber: 'UH-LAGOS-DEMO',
      postedUnits: 45000,
      postedAmount: 4_500_000
    }
  ] as const;

  const unitPrice = 100;
  const holderIds: string[] = [];
  const investorCodes: string[] = [];

  for (const inv of investors) {
    investorCodes.push(inv.code);
    const investor = await upsertByCode(
      () => prisma.investor.findFirst({ where: { organisationId: orgId, code: inv.code } }),
      () =>
        prisma.investor.create({
          data: {
            id: id('inv'),
            organisationId: orgId,
            code: inv.code,
            type: inv.type,
            fullName: inv.fullName,
            legalName: 'legalName' in inv ? inv.legalName : inv.fullName,
            email: inv.email,
            phone: inv.phone,
            country: 'NG',
            kycStatus: 'verified',
            bankName: 'Demo Bank PLC',
            bankAccountName: inv.fullName,
            bankAccountNumber: '0123456789',
            status: 'active',
            notes: 'Demo investor for learning subscriptions / redemptions.',
            createdById: opsId
          }
        }),
      (row) =>
        prisma.investor.update({
          where: { id: row.id },
          data: {
            fullName: inv.fullName,
            email: inv.email,
            kycStatus: 'verified',
            status: 'active'
          }
        })
    );

    const holder = await upsertByCode(
      () =>
        prisma.unitHolder.findFirst({
          where: { investorId: investor.id, fundId: fund.id }
        }),
      () =>
        prisma.unitHolder.create({
          data: {
            id: id('uh'),
            organisationId: orgId,
            investorId: investor.id,
            fundId: fund.id,
            accountNumber: inv.accountNumber,
            unitBalance: inv.postedUnits,
            status: 'active',
            openedAt: day(-20),
            notes: 'Demo unit account'
          }
        }),
      (row) =>
        prisma.unitHolder.update({
          where: { id: row.id },
          data: {
            accountNumber: inv.accountNumber,
            unitBalance: inv.postedUnits,
            status: 'active'
          }
        })
    );
    holderIds.push(holder.id);

    const subCode = `SUB-DEMO-${inv.code.replace('INV-', '')}`;
    if (
      !(await prisma.subscription.findFirst({
        where: { organisationId: orgId, code: subCode }
      }))
    ) {
      await prisma.subscription.create({
        data: {
          id: id('sub'),
          organisationId: orgId,
          unitHolderId: holder.id,
          code: subCode,
          dealingDate: day(-15),
          amount: inv.postedAmount,
          unitPrice,
          units: inv.postedUnits,
          fees: 0,
          netAmount: inv.postedAmount,
          currency: 'NGN',
          status: 'posted',
          memo: 'Demo seeded subscription (posted)',
          createdById: opsId,
          submittedById: opsId,
          submittedAt: day(-15),
          approvedById: accountantId,
          approvedAt: day(-15),
          postedById: accountantId,
          postedAt: day(-15)
        }
      });
    }

    if (
      !(await prisma.investorLedgerEntry.findFirst({
        where: {
          organisationId: orgId,
          unitHolderId: holder.id,
          sourceType: 'subscription',
          sourceId: subCode
        }
      }))
    ) {
      await prisma.investorLedgerEntry.create({
        data: {
          id: id('ile'),
          organisationId: orgId,
          unitHolderId: holder.id,
          entryDate: day(-15),
          entryType: 'subscription',
          sourceType: 'subscription',
          sourceId: subCode,
          unitsDelta: inv.postedUnits,
          amountDelta: inv.postedAmount,
          balanceUnitsAfter: inv.postedUnits,
          memo: 'Demo seeded subscription ledger'
        }
      });
    }
  }

  const totalUnits = investors.reduce((s, i) => s + i.postedUnits, 0);
  await prisma.fund.update({
    where: { id: fund.id },
    data: { outstandingUnits: totalUnits }
  });

  const portfolioMv = assets.reduce((s, a) => s + a.qty * a.price, 0);
  const navCode = 'NAV-DEMO-001';
  let nav = await prisma.navRecord.findFirst({
    where: { organisationId: orgId, code: navCode }
  });
  if (!nav) {
    nav = await prisma.navRecord.create({
      data: {
        id: id('nav'),
        organisationId: orgId,
        fundId: fund.id,
        code: navCode,
        asOfDate: day(-1),
        totalAssets: Number(portfolioMv.toFixed(2)),
        totalLiabilities: 0,
        netAssetValue: Number((totalUnits * unitPrice).toFixed(2)),
        outstandingUnits: totalUnits,
        navPerUnit: unitPrice,
        status: 'published',
        memo: 'Demo published NAV — unlocks dealing unit price',
        createdById: accountantId,
        submittedById: accountantId,
        submittedAt: day(-1),
        approvedById: adminId,
        approvedAt: day(-1),
        publishedById: accountantId,
        publishedAt: day(-1)
      }
    });
  } else {
    nav = await prisma.navRecord.update({
      where: { id: nav.id },
      data: {
        status: 'published',
        navPerUnit: unitPrice,
        outstandingUnits: totalUnits,
        netAssetValue: Number((totalUnits * unitPrice).toFixed(2)),
        totalAssets: Number(portfolioMv.toFixed(2))
      }
    });
  }

  await upsertByCode(
    () =>
      prisma.unitPrice.findFirst({
        where: { organisationId: orgId, fundId: fund.id, asOfDate: day(-1) }
      }),
    () =>
      prisma.unitPrice.create({
        data: {
          id: id('upx'),
          organisationId: orgId,
          fundId: fund.id,
          asOfDate: day(-1),
          price: unitPrice,
          source: 'nav_publish',
          navRecordId: nav!.id
        }
      }),
    (row) =>
      prisma.unitPrice.update({
        where: { id: row.id },
        data: { price: unitPrice, source: 'nav_publish', navRecordId: nav!.id }
      })
  );

  // Pending subscription for approval practice
  const pendingSubCode = 'SUB-DEMO-PENDING';
  if (
    !(await prisma.subscription.findFirst({
      where: { organisationId: orgId, code: pendingSubCode }
    }))
  ) {
    await prisma.subscription.create({
      data: {
        id: id('sub'),
        organisationId: orgId,
        unitHolderId: holderIds[0],
        code: pendingSubCode,
        dealingDate: day(0),
        amount: 500_000,
        unitPrice,
        units: 5000,
        fees: 0,
        netAmount: 500_000,
        currency: 'NGN',
        status: 'pending_approval',
        memo: 'Demo pending subscription — approve then post',
        createdById: opsId,
        submittedById: opsId,
        submittedAt: day(0)
      }
    });
  }

  // Pending redemption (Ada sells some units)
  const pendingRedCode = 'RED-DEMO-PENDING';
  if (
    !(await prisma.redemption.findFirst({
      where: { organisationId: orgId, code: pendingRedCode }
    }))
  ) {
    const units = 1000;
    const gross = units * unitPrice;
    await prisma.redemption.create({
      data: {
        id: id('red'),
        organisationId: orgId,
        unitHolderId: holderIds[0],
        code: pendingRedCode,
        dealingDate: day(0),
        units,
        unitPrice,
        grossAmount: gross,
        fees: 0,
        netAmount: gross,
        currency: 'NGN',
        status: 'pending_approval',
        memo: 'Demo pending redemption — approve then post',
        createdById: opsId,
        submittedById: opsId,
        submittedAt: day(0)
      }
    });
  }

  // Draft NAV for next dealing day (practice submit/approve/publish)
  const draftNavCode = 'NAV-DEMO-DRAFT';
  if (
    !(await prisma.navRecord.findFirst({
      where: { organisationId: orgId, code: draftNavCode }
    }))
  ) {
    await prisma.navRecord.create({
      data: {
        id: id('nav'),
        organisationId: orgId,
        fundId: fund.id,
        code: draftNavCode,
        asOfDate: day(0),
        totalAssets: Number(portfolioMv.toFixed(2)),
        totalLiabilities: 25_000,
        netAssetValue: Number((portfolioMv - 25_000).toFixed(2)),
        outstandingUnits: totalUnits,
        navPerUnit: Number(((portfolioMv - 25_000) / totalUnits).toFixed(6)),
        status: 'draft',
        memo: 'Demo draft NAV — submit → approve → publish',
        createdById: accountantId
      }
    });
  }

  return {
    fundCode: fund.code,
    fundName: fund.name,
    portfolioCode: portfolio.code,
    assetCodes: assets.map((a) => a.code),
    investorCodes,
    unitPrice
  };
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
