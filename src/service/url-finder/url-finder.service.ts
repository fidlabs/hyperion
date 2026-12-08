import { HttpService } from '@nestjs/axios';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Semaphore } from 'async-mutex';
import { DateTime } from 'luxon';
import { lastValueFrom } from 'rxjs';
import { Retryable } from 'src/utils/retryable';
import {
  UrlFinderDealBmsResult,
  UrlFinderDealMeasurement,
  UrlFinderDealRunBmsResponse,
  UrlFinderDealSliHistoryResponse,
} from './types.url-finder';

const historyRangeDays = 31;
const maxConcurrentRequests = 10;

@Injectable()
export class UrlFinderService {
  private readonly requestsSemaphore = new Semaphore(maxConcurrentRequests);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  public async getDealMeasurements(
    dealId: bigint,
    from: DateTime,
    to: DateTime,
  ): Promise<UrlFinderDealMeasurement[]> {
    const ranges: [string, string][] = [];
    const today = DateTime.utc().startOf('day');

    for (
      let rangeStart = from.toUTC().startOf('day');
      rangeStart <= to;
      rangeStart = rangeStart.plus({ days: historyRangeDays })
    ) {
      const rangeEnd = DateTime.min(
        rangeStart.plus({ days: historyRangeDays - 1 }),
        today,
      );

      ranges.push([rangeStart.toISODate(), rangeEnd.toISODate()]);
    }

    const history = await Promise.all(
      ranges.map(([rangeFrom, rangeTo]) =>
        this.getDealSliHistory(dealId.toString(), rangeFrom, rangeTo),
      ),
    );

    return history.flat().filter((measurement) => {
      if (!measurement.tested_at) {
        return false;
      }

      const testedAt = DateTime.fromISO(measurement.tested_at, { zone: 'UTC' });
      return testedAt >= from && testedAt <= to;
    });
  }

  public async getDealRunBmsResults(
    dealId: bigint,
    runId: string,
  ): Promise<UrlFinderDealBmsResult[]> {
    const bmsResults: UrlFinderDealBmsResult[] = [];
    let cursor: string | null = null;

    do {
      const page = await this.getDealRunBmsPage(
        dealId.toString(),
        runId,
        cursor,
      );

      bmsResults.push(...page.data);
      cursor = page.next_cursor;
    } while (cursor !== null);

    return bmsResults;
  }

  private async getDealSliHistory(
    dealId: string,
    from: string,
    to: string,
  ): Promise<UrlFinderDealMeasurement[]> {
    const measurements: UrlFinderDealMeasurement[] = [];
    let cursor: string | null = null;

    do {
      const page = await this.getDealSliHistoryPage(dealId, from, to, cursor);

      if (page === null) {
        return [];
      }

      measurements.push(...Object.values(page.data).flat());
      cursor = page.next_cursor;
    } while (cursor !== null);

    return measurements;
  }

  @Retryable({ retries: 3, delay: 5000 }) // 5 seconds
  private async getDealSliHistoryPage(
    dealId: string,
    from: string,
    to: string,
    cursor: string | null,
  ): Promise<UrlFinderDealSliHistoryResponse | null> {
    const endpoint = `${this.configService.get<string>('URL_FINDER_API_URL')}/deals/${dealId}/history/sli`;

    try {
      const { data } = await this.requestsSemaphore.runExclusive(() =>
        lastValueFrom(
          this.httpService.get<UrlFinderDealSliHistoryResponse>(endpoint, {
            params: {
              from: from,
              to: to,
              limit: 500,
              cursor: cursor ?? undefined,
            },
          }),
        ),
      );

      return data;
    } catch (err) {
      if (err.response?.status === HttpStatus.NOT_FOUND) {
        return null;
      }

      throw new Error(
        `Error fetching URL Finder SLI history for deal ${dealId}: ${err.message}`,
        { cause: err },
      );
    }
  }

  @Retryable({ retries: 3, delay: 5000 }) // 5 seconds
  private async getDealRunBmsPage(
    dealId: string,
    runId: string,
    cursor: string | null,
  ): Promise<UrlFinderDealRunBmsResponse> {
    const endpoint = `${this.configService.get<string>('URL_FINDER_API_URL')}/deals/${dealId}/runs/${runId}/bms`;

    try {
      const { data } = await this.requestsSemaphore.runExclusive(() =>
        lastValueFrom(
          this.httpService.get<UrlFinderDealRunBmsResponse>(endpoint, {
            params: {
              limit: 500,
              cursor: cursor ?? undefined,
            },
          }),
        ),
      );

      return data;
    } catch (err) {
      throw new Error(
        `Error fetching URL Finder BMS results for deal ${dealId} run ${runId}: ${err.message}`,
        { cause: err },
      );
    }
  }
}
