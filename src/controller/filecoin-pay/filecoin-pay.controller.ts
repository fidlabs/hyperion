import { Cache, CACHE_MANAGER, CacheTTL } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';
import type { PoRepConfig } from 'src/po-rep-indexer/po-rep-indexer.types';
import { dateToFilecoinBlockHeight, stringToNumber } from 'src/utils/utils';
import { PoRepService } from 'src/service/po-rep/po-rep.service';
import { uniq } from 'lodash';
import { InjectQueryBuilder, type QueryBuilder } from 'src/db';
import { PrismaService } from 'src/db/prisma.service';
import { ERC20TokenInfoService } from 'src/service/erc20-token-info/erc20-token-info.service';
import {
  ControllerBase,
  StatisticsPeriodBoundaries,
} from '../base/controller-base';
import {
  PaginationInfoRequest,
  GetStorageProvidersStatisticsRequest,
  ServiceType,
} from '../base/types.controller-base';

import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  PipeTransform,
  Query,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { sql } from 'kysely';
import { uniq } from 'lodash';
import { InjectQueryBuilder, QueryBuilder } from 'src/db';
import { PrismaService } from 'src/db/prisma.service';
import { stringToNumber } from 'src/utils/utils';
import { ERC20TokenInfoService } from 'src/service/erc20-token-info/erc20-token-info.service';
import { ControllerBase } from '../base/controller-base';
import {
  FilecoinPayPayment,
  GetFilecoinPayRailResponse,
  GetFilecoinPayRailPaymentsResponse,
  GetFilecoinPayRailsRequest,
  GetFilecoinPayRailsResponse,
  RailService,
  GetTransactionsCountResponse,
  TransactionsCountStatistics,
} from './types.filecoin-pay';

class BigIntTransform implements PipeTransform<string, bigint> {
  transform(value: string): bigint {
    try {
      return BigInt(value);
    } catch {
      const message = `'${value}' is not a valid rail id`;
      throw new BadRequestException(message, message);
    }
  }
}

@Controller('filecoin-pay')
export class FilecoinPayController extends ControllerBase {
  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly prismaService: PrismaService,
    private readonly tokenInfoService: ERC20TokenInfoService,
    private readonly poRepService: PoRepService,
    @InjectQueryBuilder() private readonly queryBuilder: QueryBuilder,
    private readonly configService: ConfigService<PoRepConfig, true>,
  ) {
    super();
  }

  @Get('/rails')
  @ApiOperation({
    summary: 'Get list of FilecoinPay payment rails',
  })
  @ApiOkResponse({
    description: 'List of FilecoinPay payment rails',
    type: GetFilecoinPayRailsResponse,
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @CacheTTL(1000 * 60 * 5) // 5 minutes
  public async getRails(
    @Query() query: GetFilecoinPayRailsRequest,
  ): Promise<GetFilecoinPayRailsResponse> {
    type Rail = GetFilecoinPayRailsResponse['data'][number];
    type Token = Rail['token'];

    const { take, skip } = this.validateQueryPagination(
      this.validatePaginationInfo(query),
    );
    const railsQuery = this.createRailsQuery(query.service);
    const [rails, countResult] = await Promise.all([
      railsQuery
        .orderBy('r.createdAtBlock', 'desc')
        .$if(take !== undefined, (q) => q.limit(take as number).offset(skip))
        .execute(),
      railsQuery
        .clearSelect()
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .executeTakeFirstOrThrow(),
    ]);
    const totalCount = stringToNumber(countResult.count) ?? 0;

    const uniqueTokens = uniq(rails.map((rail) => rail.token));
    const tokenInfoRequests = uniqueTokens.map((tokenAddress) => {
      return Promise.all([
        tokenAddress,
        this.tokenInfoService.getTokenSymbol(tokenAddress),
        this.tokenInfoService.getTokenDecimals(tokenAddress),
      ]);
    });

    const tokenInfoResponses = await Promise.all(tokenInfoRequests);
    const tokensMap = tokenInfoResponses.reduce((result, tokenInfo) => {
      const [address, symbol, decimals] = tokenInfo;
      return result.set(address, {
        address: address,
        symbol: symbol,
        decimals: decimals,
      });
    }, new Map<string, Token>());

    const data = rails.map<GetFilecoinPayRailsResponse['data'][number]>(
      (rail) => {
        const token = tokensMap.get(rail.token);

        return {
          railId: rail.railId.toString(),
          service: rail.service,
          token: token,
          from: rail.from,
          to: rail.to,
          operator: rail.operator,
          validator: rail.validator,
          paymentRate: rail.paymentRate.toString(),
          lockupFixed: rail.lockupFixed.toString(),
          lockupPeriod: rail.lockupPeriod.toString(),
          settledUpTo: rail.settledUpTo.toString(),
          endEpoch: rail.endEpoch.toString(),
          commissionRateBps: rail.commissionRateBps,
          serviceFeeRecipient: rail.serviceFeeRecipient,
          finalized: rail.finalized,
          createdAtBlock: rail.createdAtBlock.toString(),
        };
      },
    );

    return this.withPaginationInfo(
      {
        data: data,
      },
      query,
      totalCount,
    );
  }

  @Get('/rails/:railId')
  @ApiOperation({
    summary: 'Get FilecoinPay payment rail by ID',
  })
  @ApiOkResponse({
    description: 'FilecoinPay payment rail with given ID',
    type: GetFilecoinPayRailResponse,
  })
  @ApiBadRequestResponse({
    description: 'Invalid rail id was provided',
  })
  @ApiNotFoundResponse({
    description: 'No matching rail was found',
  })
  @CacheTTL(1000 * 60) // 1 minute
  public async getRailById(
    @Param('railId', BigIntTransform) railId: bigint,
  ): Promise<FilecoinPayRail> {
    const rail = await this.createRailsQuery()
      .where('r.railId', '=', railId.toString())
      .executeTakeFirst();

    if (!rail) {
      const notFoundMessage = `Rail with ID '${railId.toString()}' not found`;
      throw new NotFoundException(notFoundMessage, notFoundMessage);
    }

    const [symbol, decimals] = await Promise.all([
      this.tokenInfoService.getTokenSymbol(rail.token),
      this.tokenInfoService.getTokenDecimals(rail.token),
    ]);

    return {
      railId: rail.railId.toString(),
      service: rail.service,
      token: {
        address: rail.token,
        symbol: symbol,
        decimals: decimals,
      },
      from: rail.from,
      to: rail.to,
      operator: rail.operator,
      validator: rail.validator,
      paymentRate: rail.paymentRate.toString(),
      lockupFixed: rail.lockupFixed.toString(),
      lockupPeriod: rail.lockupPeriod.toString(),
      settledUpTo: rail.settledUpTo.toString(),
      endEpoch: rail.endEpoch.toString(),
      commissionRateBps: rail.commissionRateBps,
      serviceFeeRecipient: rail.serviceFeeRecipient,
      finalized: rail.finalized,
      createdAtBlock: rail.createdAtBlock.toString(),
    };
  }

  @Get('/rails/:railId/payments')
  @ApiOperation({
    summary: 'Get list of payments registered for given rail',
  })
  @ApiOkResponse({
    description: 'List of payments registered for given rail',
    type: GetFilecoinPayRailPaymentsResponse,
  })
  @ApiBadRequestResponse({
    description: 'Invalid rail id was provided',
  })
  @ApiNotFoundResponse({
    description: 'No matching rail was found',
  })
  @CacheTTL(1000 * 60 * 5) // 5 minutes
  public async getRailPayments(
    @Param('railId', BigIntTransform) railId: bigint,
    @Query() query: PaginationInfoRequest,
  ): Promise<GetFilecoinPayRailPaymentsResponse> {
    const rail = await this.prismaService.filecoin_pay_rail.findFirst({
      where: {
        railId: railId,
      },
    });

    if (!rail) {
      const notFoundMessage = `Rail with ID '${railId.toString()}' not found`;
      throw new NotFoundException(notFoundMessage, notFoundMessage);
    }

    const paginationInfo = this.validatePaginationInfo(query);
    const [payments, totalCount] = await this.prismaService.$transaction([
      this.prismaService.filecoin_pay_payment.findMany({
        ...this.validateQueryPagination(paginationInfo),
        where: {
          railId: rail.railId,
        },
        orderBy: {
          createdAtBlock: 'desc',
        },
      }),
      this.prismaService.filecoin_pay_payment.count({
        where: {
          railId: rail.railId,
        },
      }),
    ]);

    const [symbol, decimals] = await Promise.all([
      this.tokenInfoService.getTokenSymbol(rail.token),
      this.tokenInfoService.getTokenDecimals(rail.token),
    ]);

    const data = payments.map<FilecoinPayPayment>((payment) => {
      return {
        id: payment.id,
        railId: payment.railId.toString(),
        token: {
          address: rail.token,
          symbol: symbol,
          decimals: decimals,
        },
        totalAmount: payment.totalAmount.toString(),
        netPayeeAmount: payment.netPayeeAmount.toString(),
        operatorCommission: payment.operatorCommission.toString(),
        networkFee: payment.networkFee.toString(),
        oneTime: payment.oneTime,
        createdAtBlock: payment.createdAtBlock.toString(),
      };
    });

    return this.withPaginationInfo(
      {
        data: data,
      },
      query,
      totalCount,
    );
  }

  private createRailsQuery(services: RailService[] = []) {
    return this.queryBuilder
      .selectFrom('filecoin_pay_rail as r')
      .leftJoin('po_rep_deal as d', 'd.railId', 'r.railId')
      .selectAll('r')
      .select((eb) =>
        eb
          .case()
          .when('d.railId', 'is not', null)
          .then(sql.lit<RailService>('fcss'))
          .else(sql.lit<RailService>('other'))
          .end()
          .as('service'),
      )
      .$if(services.length > 0, (q) =>
        q.where((eb) =>
          eb.or(
            services.map((service) => {
              if (service === 'fcss') return eb('d.railId', 'is not', null);
              if (service === 'other') return eb('d.railId', 'is', null);
              return eb.lit(false);
            }),
          ),
        ),
      );
  }

  private __getTransactionsCountQuery(period: StatisticsPeriodBoundaries) {
    const config = { testnet: this.poRepService.isTestnet() };
    const endBlock = dateToFilecoinBlockHeight(period.end.toJSDate(), config);
    const query = this.queryBuilder
      .selectFrom('filecoin_pay_payment as p')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('p.createdAtBlock', '<', endBlock.toString());

    if (!period.start) return query;

    const startBlock = dateToFilecoinBlockHeight(
      period.start.toJSDate(),
      config,
    );

    return query.where('p.createdAtBlock', '>=', startBlock.toString());
  }

  private async _getFcssTransactionsCount(
    period: StatisticsPeriodBoundaries,
  ): Promise<number> {
    const { count } = await this.__getTransactionsCountQuery(period)
      .where((eb) =>
        eb.exists(
          eb
            .selectFrom('po_rep_deal as d')
            .select('d.railId')
            .whereRef('d.railId', '=', 'p.railId'),
        ),
      )
      .executeTakeFirstOrThrow();

    return stringToNumber(count.toString());
  }

  private async _getFwssTransactionsCount(
    period: StatisticsPeriodBoundaries,
  ): Promise<number> {
    const operator = this.configService
      .get('FWSS_PROXY_CONTRACT_ADDRESS', { infer: true })
      .toLowerCase();

    const { count } = await this.__getTransactionsCountQuery(period)
      .innerJoin('filecoin_pay_rail as r', 'r.railId', 'p.railId')
      .where((eb) => eb.fn<string>('lower', ['r.operator']), '=', operator)
      .executeTakeFirstOrThrow();

    return stringToNumber(count.toString());
  }

  private async _getTransactionsCountForPeriod(
    period: StatisticsPeriodBoundaries,
    service: ServiceType,
  ): Promise<TransactionsCountStatistics> {
    const [fcss, fwss] = await Promise.all([
      service === 'fwss' ? null : this._getFcssTransactionsCount(period),
      service === 'fcss' ? null : this._getFwssTransactionsCount(period),
    ]);

    return {
      periodStart: period.start?.toJSDate() ?? null,
      periodEnd: period.end.toJSDate(),
      fcss: fcss,
      fwss: fwss,
      total: (fcss ?? 0) + (fwss ?? 0),
    };
  }

  @Get('/transactions/count')
  @ApiOperation({
    summary: 'Get number of Filecoin Pay payment events for each service',
    description:
      'Number of Filecoin Pay payment events (settlements and one-time payments) for each service, ' +
      'for the given period.',
  })
  @ApiOkResponse({
    type: GetTransactionsCountResponse,
  })
  @CacheTTL(1000 * 60 * 5)
  public async getTransactionsCount(
    @Query()
    { period = '30d', service = 'all' }: GetStorageProvidersStatisticsRequest,
  ): Promise<GetTransactionsCountResponse> {
    const periods = this.getStatisticsPeriods(period);

    const [current, previous] = await Promise.all([
      this._getTransactionsCountForPeriod(periods.current, service),
      periods.previous
        ? this._getTransactionsCountForPeriod(periods.previous, service)
        : null,
    ]);

    return {
      period: period,
      service: service,
      current: current,
      previous: previous,
    };
  }
}
