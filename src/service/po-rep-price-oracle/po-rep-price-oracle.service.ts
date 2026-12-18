import { Injectable } from '@nestjs/common';
import { getAddress } from 'viem';

const USD_STABLECOIN_ADDRESSES = new Set([
  '0x80B98d3aa09ffff255c3ba4A241111Ff1262F045',
  '0xEB466342C4d449BC9f53A865D5Cb90586f405215',
  '0xb3042734b608a1B16e9e86B374A3f3e389B4cDf0',
]);

@Injectable()
export class PoRepPriceOracleService {
  public isUsdStablecoin(tokenAddress: string): boolean {
    return USD_STABLECOIN_ADDRESSES.has(getAddress(tokenAddress));
  }
}
