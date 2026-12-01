import { HttpModule, HttpService } from '@nestjs/axios';
import { CacheInterceptor, CacheModule } from '@nestjs/cache-manager';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { TerminusModule } from '@nestjs/terminus';
import axios from 'axios';
import axiosBetterStacktrace from 'axios-better-stacktrace';
import { LoggerModule } from 'nestjs-pino';
import { AppController } from './controller/app/app.controller';
import { ClientsController } from './controller/clients/clients.controller';
import { FilecoinPayController } from './controller/filecoin-pay/filecoin-pay.controller';
import { PoRepController } from './controller/po-rep/po-rep.controller';
import { StorageProvidersController } from './controller/storage-providers/storage-providers.controller';
import { DbModule } from './db/db.module';
import { PrismaService } from './db/prisma.service';
import { IpniAdvertisementFetcherJobService } from './jobs/ipni-advertisement-fetcher-job/ipni-advertisement-fetcher-job.service';
import { ErrorHandlerMiddleware } from './middleware/error-handler.middleware';
import { RequestLoggerMiddleware } from './middleware/request-logger.middleware';
import { PoRepIndexerModule } from './po-rep-indexer';
import { PrometheusMetricModule } from './prometheus';
import { CidContactService } from './service/cid-contact/cid-contact.service';
import { ClientsService } from './service/clients/clients.service';
import { ERC20TokenInfoService } from './service/erc20-token-info/erc20-token-info.service';
import { EthApiService } from './service/eth-api/eth-api.service';
import { LotusApiService } from './service/lotus-api/lotus-api.service';
import { PoRepPriceOracleService } from './service/po-rep-price-oracle/po-rep-price-oracle.service';
import { PoRepService } from './service/po-rep/po-rep.service';
import { UrlFinderService } from './service/url-finder/url-finder.service';
import { IpniReportingDailyRunnerService } from 'src/jobs/ipni-reporting-daily-runner/ipni-reporting-daily-runner.service';
import { IPNIController } from 'src/controller/ipni/ipni.controller';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.NODE_ENV === 'test' ? 'silent' : 'debug',
        formatters: {
          level(label) {
            return { level: label };
          },
        },
      },
    }),
    ConfigModule.forRoot(),
    ScheduleModule.forRoot(),
    HttpModule.register({ timeout: 5000 }), // 5 seconds
    CacheModule.register({ ttl: 1000 * 60, max: 100000 }), // 1 minute
    TerminusModule.forRoot(),
    PrometheusMetricModule,
    DbModule,
    PoRepIndexerModule,
  ],
  controllers: [
    PoRepController,
    StorageProvidersController,
    ClientsController,
    FilecoinPayController,
    AppController,
    IPNIController,
  ],
  providers: [
    IpniAdvertisementFetcherJobService,
    IpniReportingDailyRunnerService,
    PrismaService,
    CidContactService,
    ClientsService,
    ERC20TokenInfoService,
    EthApiService,
    LotusApiService,
    PoRepPriceOracleService,
    PoRepService,
    UrlFinderService,
    { provide: APP_FILTER, useClass: ErrorHandlerMiddleware },
    { provide: APP_INTERCEPTOR, useClass: CacheInterceptor },
    {
      provide: 'AXIOS_INSTANCE',
      useFactory: () => {
        const axiosInstance = axios.create();
        axiosBetterStacktrace(axiosInstance);
        return axiosInstance;
      },
    },
  ],
})
export class AppModule implements NestModule {
  constructor(private readonly httpService: HttpService) {
    axiosBetterStacktrace(this.httpService.axiosRef);
  }

  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('*');
  }
}
