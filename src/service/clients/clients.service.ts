import { Inject, Injectable } from '@nestjs/common';
import { DateTime } from 'luxon';
import { InjectQueryBuilder, QueryBuilder } from 'src/db';
import {
  createClientsCountQuery,
  createClientsListQuery,
  CreateClientsListQueryParameters,
} from 'src/db/queries/clients.query';
import { FilecoinPublicClient, RECENT_NODE_CLIENT } from 'src/filecoin-indexer';
import { dateToFilecoinBlockHeight, stringToNumber } from 'src/utils/utils';
import { getAddress } from 'viem';
import { filecoinCalibration } from 'viem/chains';
import { PoRepClientWalletStatus } from '../po-rep/types.po-rep';
import {
  ClientsServiceList,
  ClientsServiceListEntry,
  ClientsServiceListParameters,
} from './types.clients';

const walletLowBalanceDays = 30;

@Injectable()
export class ClientsService {
  constructor(
    @Inject(RECENT_NODE_CLIENT)
    private readonly recentNodeClient: FilecoinPublicClient,
    @InjectQueryBuilder() private readonly queryBuilder: QueryBuilder,
  ) {}

  public async getClients({
    service = 'all',
    limit = 0,
    page = 1,
  }: ClientsServiceListParameters): Promise<ClientsServiceList> {
    let resultsQuery = this.createListQuery(service)
      .orderBy('datasets_count', 'desc')
      .orderBy('client_address', 'asc');

    if (limit) {
      resultsQuery = resultsQuery.limit(limit).offset((page - 1) * limit);
    }

    const [results, countResult] = await Promise.all([
      resultsQuery.execute(),
      createClientsCountQuery(this.queryBuilder, {
        service: service,
      }).executeTakeFirstOrThrow(),
    ]);

    const totalCount = stringToNumber(countResult.count.toString()) ?? 0;

    return {
      data: results.map((result) => this.toListEntry(result)),
      pagination: {
        page: page,
        pagesCount: limit ? Math.ceil(totalCount / limit) : 1,
        totalCount: totalCount,
      },
    };
  }

  public async getClient(
    clientAddress: string,
  ): Promise<ClientsServiceListEntry | null> {
    const result = await this.createListQuery('all')
      .where('cd.client', '=', getAddress(clientAddress))
      .executeTakeFirst();

    return result ? this.toListEntry(result) : null;
  }

  private toListEntry(result: {
    client_address: string;
    datasets_count: string;
    fcss_datasets_count: string;
    wallet_status: PoRepClientWalletStatus;
  }): ClientsServiceListEntry {
    return {
      clientAddress: result.client_address,
      datasetsCount: {
        total: stringToNumber(result.datasets_count),
        fcss: stringToNumber(result.fcss_datasets_count),
        fwss: null,
      },
      walletStatus: result.wallet_status,
    };
  }

  private createListQuery(
    service: CreateClientsListQueryParameters['service'],
  ) {
    const now = DateTime.utc();

    return createClientsListQuery(this.queryBuilder, {
      service: service,
      currentEpoch: dateToFilecoinBlockHeight(now.toJSDate(), {
        testnet: this.isTestnet(),
      }),
      lowBalanceEpoch: dateToFilecoinBlockHeight(
        now.plus({ days: walletLowBalanceDays }).toJSDate(),
        { testnet: this.isTestnet() },
      ),
    });
  }

  private isTestnet(): boolean {
    return this.recentNodeClient.chain.id === filecoinCalibration.id;
  }
}
