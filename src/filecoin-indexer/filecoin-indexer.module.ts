import { FactoryProvider, Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DiscoveryModule, DiscoveryService } from '@nestjs/core';
import { DbModule } from '../db/db.module';
import { PrismaService } from '../db/prisma.service';
import { DealManifestService } from './po-rep/deal-manifest.service';
import {
  ARCHIVE_NODE_CLIENT,
  RECENT_NODE_CLIENT,
} from './core/filecoin-indexer.constants';
import {
  type FilecoinIndexerConfig,
  type FilecoinPublicClient,
} from './core/filecoin-indexer.types';
import {
  createClientForChainOrThrow,
  validateFilecoinIndexerConfig,
} from './core/filecoin-indexer.utils';
import { RpcMetricsContext } from './core/rpc-metrics-context.service';
import { AbstractFilecoinIndexerRunner } from './core/abstract-filecoin-indexer.runner';
import { FilecoinPayIndexerRunner } from './filecoin-pay/filecoin-pay-indexer.runner';
import { FwssIndexerRunner } from './fwss/fwss-indexer.runner';
import { PoRepProvidersAndDealsIndexerRunner } from './po-rep/po-rep-indexer.runner';

const recentNodeClient: FactoryProvider<FilecoinPublicClient> = {
  provide: RECENT_NODE_CLIENT,
  useFactory: (
    configService: ConfigService<FilecoinIndexerConfig, true>,
    rpcMetricsContext: RpcMetricsContext,
  ) => {
    return createClientForChainOrThrow({
      chainId: configService.get('PO_REP_CHAIN_ID'),
      rpcUrl: configService.get('PO_REP_RECENT_RPC_URL'),
      authToken: configService.get('PO_REP_RECENT_RPC_AUTH_TOKEN'),
      rpcMetricsContext,
    });
  },
  inject: [ConfigService, RpcMetricsContext],
};

const archiveNodeClient: FactoryProvider<FilecoinPublicClient> = {
  provide: ARCHIVE_NODE_CLIENT,
  useFactory: (
    configService: ConfigService<FilecoinIndexerConfig, true>,
    rpcMetricsContext: RpcMetricsContext,
  ) => {
    return createClientForChainOrThrow({
      chainId: configService.get('PO_REP_CHAIN_ID'),
      rpcUrl: configService.get('PO_REP_ARCHIVE_RPC_URL'),
      authToken: configService.get('PO_REP_ARCHIVE_RPC_AUTH_TOKEN'),
      rpcMetricsContext,
    });
  },
  inject: [ConfigService, RpcMetricsContext],
};

@Module({
  imports: [
    ConfigModule.forRoot({
      validate: validateFilecoinIndexerConfig,
    }),
    DiscoveryModule,
    DbModule,
  ],
  providers: [
    PrismaService,
    PoRepProvidersAndDealsIndexerRunner,
    FilecoinPayIndexerRunner,
    FwssIndexerRunner,
    RpcMetricsContext,
    recentNodeClient,
    archiveNodeClient,
    DealManifestService,
  ],
  exports: [recentNodeClient, archiveNodeClient],
})
export class FilecoinIndexerModule implements OnModuleInit {
  constructor(private readonly discoveryService: DiscoveryService) {}

  onModuleInit() {
    const providers = this.discoveryService.getProviders();
    const indexerRunnersDuplicateNames = providers
      .map((provider) => {
        return provider.instance;
      })
      .filter(
        (
          providerInstance,
        ): providerInstance is AbstractFilecoinIndexerRunner => {
          return providerInstance instanceof AbstractFilecoinIndexerRunner;
        },
      )
      .map((providerInstance) => providerInstance.getName())
      .filter((name, index, names) => {
        return names.indexOf(name) !== index;
      });

    if (indexerRunnersDuplicateNames.length > 0) {
      throw new TypeError(
        `Multiple Filecoin indexer runners with same names found: ${indexerRunnersDuplicateNames.join(', ')}`,
      );
    }
  }
}
