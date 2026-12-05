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

  console.log('Seed complete.');
  console.log(`  Organisation: ${org.name} (${org.id})`);
  console.log(`  Admin:        admin / Admin@123`);
  console.log(`  Demo:         fund_accountant / Accountant@123`);
  console.log(`  Demo:         investment_ops / Ops@123`);
  console.log(`  Demo:         managing_director / Director@123`);
  console.log(`  Permissions:  ${allCodes.length}`);
  console.log(`  Roles:        ${SYSTEM_ROLES.length}`);
  console.log(`  Menus:        ${MENUS.length}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
