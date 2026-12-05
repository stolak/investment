/**
 * Market data adapter interface — stub for future price feeds.
 * Not configured in v1; dashboard/valuation use manual MarketPrice entries.
 */

export class NotConfiguredError extends Error {
  readonly code = 'ADAPTER_NOT_CONFIGURED';
  constructor(adapter: string) {
    super(`${adapter} adapter is not configured`);
    this.name = 'NotConfiguredError';
  }
}

export type MarketQuote = {
  symbol: string;
  price: number;
  currency: string;
  asOf: string;
  source: string;
};

export interface MarketDataAdapter {
  readonly name: string;
  getQuote(symbol: string): Promise<MarketQuote>;
  getQuotes(symbols: string[]): Promise<MarketQuote[]>;
}

/** Default stub — throws NotConfiguredError on every call. */
export class StubMarketDataAdapter implements MarketDataAdapter {
  readonly name = 'stub-market-data';

  async getQuote(_symbol: string): Promise<MarketQuote> {
    throw new NotConfiguredError('Market data');
  }

  async getQuotes(_symbols: string[]): Promise<MarketQuote[]> {
    throw new NotConfiguredError('Market data');
  }
}

export function getMarketDataAdapter(): MarketDataAdapter {
  return new StubMarketDataAdapter();
}
