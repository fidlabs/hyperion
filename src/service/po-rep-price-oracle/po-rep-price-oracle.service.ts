import { Injectable } from '@nestjs/common';

@Injectable()
export class PoRepPriceOracleService {
  public async getTokenExchangeRateUSD(_tokenAddress: string): Promise<number> {
    // Currently we assume only stable coins will be used for PoRep deals
    return 1;
  }

  public async getTokensExchangeRatesUSD<T extends string>(
    tokenAddresses: T[],
  ): Promise<Map<T, number>> {
    const tokenExchangeRateRequests = tokenAddresses.map((tokenAddress) => {
      return Promise.all([
        tokenAddress,
        this.getTokenExchangeRateUSD(tokenAddress),
      ]);
    });

    const tokensExchangeRates = await Promise.all(tokenExchangeRateRequests);
    return new Map(tokensExchangeRates);
  }
}
