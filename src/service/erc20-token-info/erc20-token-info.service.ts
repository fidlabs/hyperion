import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { FilecoinPublicClient, RECENT_NODE_CLIENT } from 'src/filecoin-indexer';
import { Cacheable } from 'src/utils/cacheable';
import {
  type Address,
  isAddress,
  isAddressEqual,
  parseAbi,
  zeroAddress,
} from 'viem';

const erc20Abi = parseAbi([
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
]);

@Injectable()
export class ERC20TokenInfoService {
  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    @Inject(RECENT_NODE_CLIENT)
    private readonly recentNodeClient: FilecoinPublicClient,
  ) {}

  @Cacheable() // Cache permanently, symbol does not change
  public async getTokenSymbol(tokenAddress: string): Promise<string> {
    this.assertValidTokenAddress(tokenAddress);

    if (isAddressEqual(tokenAddress, zeroAddress)) {
      return this.recentNodeClient.chain.nativeCurrency.symbol;
    }

    return this.recentNodeClient.readContract({
      address: tokenAddress,
      abi: erc20Abi,
      functionName: 'symbol',
    });
  }

  @Cacheable() // Cache permanently, decimals do not change
  public async getTokenDecimals(tokenAddress: string): Promise<number> {
    this.assertValidTokenAddress(tokenAddress);

    if (isAddressEqual(tokenAddress, zeroAddress)) {
      return this.recentNodeClient.chain.nativeCurrency.decimals;
    }

    return this.recentNodeClient.readContract({
      address: tokenAddress,
      abi: erc20Abi,
      functionName: 'decimals',
    });
  }

  private assertValidTokenAddress(
    tokenAddress: string,
  ): asserts tokenAddress is Address {
    if (!isAddress(tokenAddress)) {
      throw new TypeError(
        `"${tokenAddress}" is not a valid ERC20 token address`,
      );
    }
  }
}
