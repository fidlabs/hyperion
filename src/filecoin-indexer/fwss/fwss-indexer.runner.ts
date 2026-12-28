import { type AbiEvent, type Address } from 'viem';
import { AbstractFilecoinIndexerRunner } from '../core/abstract-filecoin-indexer.runner';

const FWSS_MAINNET_ORIGIN_BLOCK = 5459617n;

const events = [] as const satisfies AbiEvent[];
type EventType = (typeof events)[number];

export class FwssIndexerRunner extends AbstractFilecoinIndexerRunner<EventType> {
  public getName(): string {
    return FwssIndexerRunner.name;
  }

  protected getVersion(): number {
    return 1;
  }

  protected getOriginBlock(): bigint {
    return FWSS_MAINNET_ORIGIN_BLOCK;
  }

  protected getOriginAddresses(): Address {
    return this.configService.get('FWSS_PROXY_CONTRACT_ADDRESS');
  }

  protected getBatchBlockSize(): bigint {
    return 2n * 60n * 12n; // 12h worth of logs
  }

  protected getEventTypes() {
    return events;
  }

  protected async cleanup(): Promise<void> {}

  protected getChanges(): never[] {
    return [];
  }

  protected async updateDb(): Promise<void> {}
}
