export type TsAccount = {
  id: string;
  code: string;
  name: string;
  account_type?: string;
};

export type TsJournalLine = {
  account_id: string;
  debit: number | string;
  credit: number | string;
  description?: string | null;
};

export type TsJournalBody = {
  transaction_date: string;
  memo?: string | null;
  post: boolean;
  source_type?: string | null;
  source_id?: string | null;
  idempotency_key: string;
  lines: TsJournalLine[];
};

export type TsJournalResult = {
  id: string;
  entry_number?: string;
  status?: string;
  raw?: unknown;
};

export interface TradeStratixClient {
  login(baseUrl: string, username: string, password: string): Promise<string>;
  listAccounts(token: string, baseUrl: string, branchId?: string | null): Promise<TsAccount[]>;
  createJournal(
    token: string,
    baseUrl: string,
    body: TsJournalBody,
    branchId?: string | null
  ): Promise<TsJournalResult>;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

async function parseJson(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

function authHeaders(token: string, branchId?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };
  if (branchId) headers['X-Branch-Id'] = branchId;
  return headers;
}

export class LiveTradeStratixClient implements TradeStratixClient {
  async login(baseUrl: string, username: string, password: string): Promise<string> {
    const url = `${normalizeBaseUrl(baseUrl)}/auth/login`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await parseJson(res);
    if (!res.ok) {
      throw new Error(data.error || data.message || `TradeStratix login failed (${res.status})`);
    }
    const token = data.token || data.access_token || data.data?.token;
    if (!token || typeof token !== 'string') {
      throw new Error('TradeStratix login response missing token');
    }
    return token;
  }

  async listAccounts(
    token: string,
    baseUrl: string,
    branchId?: string | null
  ): Promise<TsAccount[]> {
    const url = `${normalizeBaseUrl(baseUrl)}/accounts`;
    const res = await fetch(url, {
      method: 'GET',
      headers: authHeaders(token, branchId)
    });
    const data = await parseJson(res);
    if (!res.ok) {
      throw new Error(data.error || data.message || `TradeStratix list accounts failed (${res.status})`);
    }
    const rows = Array.isArray(data) ? data : data.data || data.accounts || [];
    return (rows as any[]).map((a) => ({
      id: String(a.id),
      code: String(a.code ?? a.account_code ?? ''),
      name: String(a.name ?? a.account_name ?? ''),
      account_type: a.account_type ?? a.type
    }));
  }

  async createJournal(
    token: string,
    baseUrl: string,
    body: TsJournalBody,
    branchId?: string | null
  ): Promise<TsJournalResult> {
    const url = `${normalizeBaseUrl(baseUrl)}/journals`;
    const res = await fetch(url, {
      method: 'POST',
      headers: authHeaders(token, branchId),
      body: JSON.stringify(body)
    });
    const data = await parseJson(res);
    if (!res.ok) {
      throw new Error(data.error || data.message || `TradeStratix create journal failed (${res.status})`);
    }
    const journal = data.data || data.journal || data;
    return {
      id: String(journal.id || journal.journal_id),
      entry_number: journal.entry_number ? String(journal.entry_number) : undefined,
      status: journal.status ? String(journal.status) : undefined,
      raw: data
    };
  }
}

/** In-memory mock used when INTEGRATION_MODE=mock. */
export class MockTradeStratixClient implements TradeStratixClient {
  static lastLogin: { baseUrl: string; username: string } | null = null;
  static lastJournals: TsJournalBody[] = [];

  async login(baseUrl: string, username: string, _password: string): Promise<string> {
    MockTradeStratixClient.lastLogin = { baseUrl, username };
    return `mock-token-${username || 'anon'}`;
  }

  async listAccounts(
    _token: string,
    _baseUrl: string,
    _branchId?: string | null
  ): Promise<TsAccount[]> {
    return [
      { id: 'ts-acc-1100', code: '1100', name: 'Investments (mock)', account_type: 'asset' },
      { id: 'ts-acc-1200', code: '1200', name: 'Cash (mock)', account_type: 'asset' },
      { id: 'ts-acc-2100', code: '2100', name: 'Investor liability (mock)', account_type: 'liability' },
      { id: 'ts-acc-3200', code: '3200', name: 'Capital (mock)', account_type: 'equity' },
      { id: 'ts-acc-4100', code: '4100', name: 'Realised gain (mock)', account_type: 'revenue' },
      { id: 'ts-acc-4200', code: '4200', name: 'Fee income (mock)', account_type: 'revenue' },
      { id: 'ts-acc-5100', code: '5100', name: 'Realised loss (mock)', account_type: 'expense' },
      { id: 'ts-acc-5200', code: '5200', name: 'Distribution expense (mock)', account_type: 'expense' }
    ];
  }

  async createJournal(
    _token: string,
    _baseUrl: string,
    body: TsJournalBody,
    _branchId?: string | null
  ): Promise<TsJournalResult> {
    MockTradeStratixClient.lastJournals.push(body);
    const suffix = body.idempotency_key.replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'x';
    return {
      id: `ts-je-mock-${suffix}`,
      entry_number: `TS-JE-${suffix.toUpperCase()}`,
      status: 'posted',
      raw: { mock: true, body }
    };
  }
}

export function getIntegrationMode(): 'mock' | 'live' {
  const mode = (process.env.INTEGRATION_MODE || 'mock').toLowerCase();
  return mode === 'live' ? 'live' : 'mock';
}

export function getTradeStratixClient(): TradeStratixClient {
  return getIntegrationMode() === 'live' ? new LiveTradeStratixClient() : new MockTradeStratixClient();
}

export function defaultTradeStratixBaseUrl(): string {
  return (
    process.env.TRADESTRATIX_BASE_URL ||
    'http://localhost:5009/api/v1'
  ).replace(/\/+$/, '');
}
