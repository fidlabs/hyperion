import { ApiProperty, IntersectionType, PickType } from '@nestjs/swagger';
import { PoRepDealType } from 'src/generated/prisma/enums';

import {
  PaginationMetadata,
  PaginationParameters,
  PoRepDatasetStatus,
  TokenAmount,
} from 'src/service/po-rep/types.po-rep';

import {
  GetStorageProvidersStatisticsRequest,
  ServiceType,
} from '../base/types.controller-base';

export class DatasetsListRequest extends IntersectionType(
  PickType(GetStorageProvidersStatisticsRequest, ['service']),
  PaginationParameters,
) {}

export class DatasetsListEntry {
  @ApiProperty({
    description: `Client (payer wallet) EVM address. Together with manifest
      hash it identifies the dataset.`,
  })
  clientAddress: string;

  @ApiProperty({
    description: `Manifest hash of the dataset deals. Together with client
      address it identifies the dataset.`,
  })
  manifestHash: string;

  @ApiProperty({
    description: 'Service the dataset is stored with',
    enum: ['fcss', 'fwss'],
  })
  service: Exclude<ServiceType, 'all'>;

  @ApiProperty({
    description: `Size of the dataset in bytes, sum of sizes of its deals that
      were not rejected`,
    type: String,
  })
  sizeBytes: bigint;

  @ApiProperty({
    description: `Average SLA of the dataset deals over the last 30 days, share
      of measurements meeting all deal SLIs (0-1). Null when there are no
      measurements.`,
    type: Number,
    nullable: true,
  })
  predictedSla: number | null;

  @ApiProperty({
    description: `Monthly cost of the dataset active deals in USD, summed over
      USD stablecoins only`,
  })
  stablecoinMonthlyCostUSD: number;

  @ApiProperty({
    description: 'Monthly cost of the dataset active deals, per token',
    type: [TokenAmount],
  })
  monthlyCostByToken: TokenAmount[];

  @ApiProperty({
    description: `Type of the dataset latest deal, ${PoRepDealType.PUBLIC} or
      ${PoRepDealType.PRIVATE}. Private means that data retrieval happens
      outside the dashboards.`,
    enum: PoRepDealType,
    enumName: 'PoRepDealType',
  })
  dealType: PoRepDealType;

  @ApiProperty({
    description: `Dataset status. ${PoRepDatasetStatus.ACTIVE} when it has an
      active deal, ${PoRepDatasetStatus.AT_RISK} when it is active and its
      average SLA over the last 30 days is below the SLA target,
      ${PoRepDatasetStatus.PENDING} when its deals are not active yet and
      ${PoRepDatasetStatus.ENDED} in any other case.`,
    enum: PoRepDatasetStatus,
  })
  status: PoRepDatasetStatus;

  @ApiProperty({
    description: `ISO Datetime of the dataset first deal proposal`,
  })
  onboardedAt: Date;
}

export class DatasetsList {
  @ApiProperty({
    description: 'Datasets sorted by onboarding date, descending',
    type: [DatasetsListEntry],
  })
  data: DatasetsListEntry[];

  @ApiProperty({
    description: 'Pagination metadata',
    type: PaginationMetadata,
  })
  pagination: PaginationMetadata;
}
