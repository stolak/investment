export type DemoUserSpec = {
  username: string;
  password: string;
  fullName: string;
  label: string;
  role: string;
};

/** Public list for one-click login UI (no password hashes). */
export const DEMO_USERS: DemoUserSpec[] = [
  {
    username: 'admin',
    password: 'Admin@123',
    fullName: 'System Administrator',
    label: 'System Admin',
    role: 'system_admin'
  },
  {
    username: 'fund_accountant',
    password: 'Accountant@123',
    fullName: 'Fund Accountant',
    label: 'Fund Accountant',
    role: 'fund_accountant'
  },
  {
    username: 'investment_ops',
    password: 'Ops@123',
    fullName: 'Investment Operations',
    label: 'Investment Ops (maker)',
    role: 'investment_ops'
  },
  {
    username: 'managing_director',
    password: 'Director@123',
    fullName: 'Managing Director',
    label: 'Managing Director (approver)',
    role: 'managing_director'
  }
];

export function isDemoLoginEnabled() {
  if (process.env.ENABLE_DEMO_LOGIN === 'true') return true;
  if (process.env.ENABLE_DEMO_LOGIN === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

export function publicDemoAccounts() {
  return DEMO_USERS.map(({ username, fullName, label, role }) => ({
    username,
    full_name: fullName,
    label,
    role
  }));
}

export function demoPasswordFor(username: string): string | null {
  const row = DEMO_USERS.find((u) => u.username === username);
  return row?.password ?? null;
}
