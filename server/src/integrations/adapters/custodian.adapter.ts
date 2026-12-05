/**
 * Custodian adapter interface — stub for future custody position feeds.
 * Not configured in v1; holdings are maintained in IMS.
 */

export class NotConfiguredError extends Error {
  readonly code = 'ADAPTER_NOT_CONFIGURED';
  constructor(adapter: string) {
    super(`${adapter} adapter is not configured`);
    this.name = 'NotConfiguredError';
  }
}

export type CustodianPosition = {
  externalId: string;
  isin?: string;
  ticker?: string;
  quantity: number;
  currency: string;
  asOf: string;
};

export interface CustodianAdapter {
  readonly name: string;
  listPositions(accountRef: string): Promise<CustodianPosition[]>;
  ping(): Promise<{ ok: boolean; message: string }>;
}

/** Default stub — throws NotConfiguredError on every call. */
export class StubCustodianAdapter implements CustodianAdapter {
  readonly name = 'stub-custodian';

  async listPositions(_accountRef: string): Promise<CustodianPosition[]> {
    throw new NotConfiguredError('Custodian');
  }

  async ping(): Promise<{ ok: boolean; message: string }> {
    throw new NotConfiguredError('Custodian');
  }
}

export function getCustodianAdapter(): CustodianAdapter {
  return new StubCustodianAdapter();
}
