import { type TransactionContext } from 'src/db';
import { type AbiEvent, type Address, getAbiItem } from 'viem';
import {
  AbstractFilecoinIndexerRunner,
  type LogsForEvents,
} from '../core/abstract-filecoin-indexer.runner';

import ServiceProviderRegistryABI from './abis/service-provider-registry.abi';

// https://filecoin.blockscout.com/tx/0xedcc7c1262c2d67b2108795395520d55e88bec9df22bb2e91f066d1df728dade
const FWSS_MAINNET_ORIGIN_BLOCK = 5459611n;

const events = [
  getAbiItem({ abi: ServiceProviderRegistryABI, name: 'ProviderRegistered' }),
  getAbiItem({ abi: ServiceProviderRegistryABI, name: 'ProviderRemoved' }),
  getAbiItem({ abi: ServiceProviderRegistryABI, name: 'ProductAdded' }),
  getAbiItem({ abi: ServiceProviderRegistryABI, name: 'ProductRemoved' }),
] as const satisfies AbiEvent[];

type EventType = (typeof events)[number];
type Logs = LogsForEvents<EventType>;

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

  protected getOriginAddresses(): Address | Address[] | undefined {
    return [
      this.configService.get('FWSS_SP_REGISTRY_CONTRACT_ADDRESS'),
      this.configService.get('FWSS_PROXY_CONTRACT_ADDRESS'),
    ] satisfies Address[];
  }

  protected getBatchBlockSize(): bigint {
    return 2n * 60n * 12n; // 12h worth of logs
  }

  protected getEventTypes() {
    return events;
  }

  protected async cleanup(tx: TransactionContext): Promise<void> {
    await tx.deleteFrom('fwss_storage_provider_product').execute();
    await tx.deleteFrom('fwss_storage_provider').execute();
  }

  protected getChanges(logs: Logs): Logs {
    return logs;
  }

  protected async updateDb(tx: TransactionContext, logs: Logs): Promise<void> {
    // Preserve log order: a product can be removed and re-added in one block.
    for (const log of logs) {
      const providerId = log.args.providerId.toString();
      const block = log.blockNumber.toString();

      switch (log.eventName) {
        case 'ProviderRegistered':
          await tx
            .insertInto('fwss_storage_provider')
            .values({
              providerId: providerId,
              serviceProvider: log.args.serviceProvider,
              payee: log.args.payee,
              registeredAtBlock: block,
              removedAtBlock: null,
            })
            .execute();

          break;

        case 'ProductAdded':
          await tx
            .insertInto('fwss_storage_provider_product')
            .values({
              id: undefined,
              providerId: providerId,
              productType: log.args.productType,
              addedAtBlock: block,
              removedAtBlock: null,
            })
            .execute();

          break;

        case 'ProductRemoved':
        case 'ProviderRemoved': {
          let closeProducts = tx
            .updateTable('fwss_storage_provider_product')
            .set({ removedAtBlock: block })
            .where('providerId', '=', providerId)
            .where('removedAtBlock', 'is', null);

          if (log.eventName === 'ProductRemoved') {
            closeProducts = closeProducts.where(
              'productType',
              '=',
              log.args.productType,
            );
          } else {
            // Provider removal also disables products without a ProductRemoved log.
            await tx
              .updateTable('fwss_storage_provider')
              .set({ removedAtBlock: block })
              .where('providerId', '=', providerId)
              .execute();
          }

          await closeProducts.execute();
          break;
        }
      }
    }
  }
}
