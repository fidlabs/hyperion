import { ApiProperty, IntersectionType, PickType } from '@nestjs/swagger';
import {
  DealRailState,
  PaginationMetadata,
  PaginationParameters,
  PoRepHistoryParameters,
} from 'src/service/po-rep/types.po-rep';
import {
  ServiceType,
  ServiceTypeSplitValue,
  ServiceTypeValue,
  StatisticsRequest,
} from '../base/types.controller-base';

export class EconomicsHistoryRequest extends IntersectionType(
  StatisticsRequest,
  PoRepHistoryParameters,
) {}

export class EconomicsRevenueHistoryEntry {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Total amount settled on Filecoin Pay rails of deals in the
      window, in USD, before fees. One-time payments are not included.`,
  })
  revenueUSD: ServiceTypeValue;
}

export class EconomicsFeeShareHistoryEntry {
  @ApiProperty({
    description: 'Window start ISO date (UTC)',
  })
  date: string;

  @ApiProperty({
    description: `Share of the total amount settled on Filecoin Pay rails of
      deals in the window that is not paid out as net amount, calculated as
      (total - net) / total. Null when nothing was settled in the window.
      One-time payments are not included.`,
  })
  feeShare: ServiceTypeSplitValue;
}

export class EconomicsRailsRequest extends IntersectionType(
  PickType(StatisticsRequest, ['service']),
  PaginationParameters,
) {}

export class EconomicsRail {
  @ApiProperty({
    description: 'Filecoin Pay rail ID',
  })
  railId: string;

  @ApiProperty({
    description: 'Service the rail is used by',
    enum: ['fcss', 'fwss'],
  })
  service: Exclude<ServiceType, 'all'>;

  @ApiProperty({
    description: `Client (payer wallet) EVM address. Together with manifest
      hash it identifies the dataset.`,
  })
  clientAddress: string;

  @ApiProperty({
    description: `Manifest hash of the deal. Together with client address it
      identifies the dataset.`,
  })
  manifestHash: string;

  @ApiProperty({
    description: 'State of the rail',
    enum: DealRailState,
    nullable: true,
  })
  railState: DealRailState | null;

  @ApiProperty({
    description: 'Predicted revenue of the deal for its whole duration, in USD',
  })
  predictedRevenueUSD: number;

  @ApiProperty({
    description: 'Count of settlements on the rail',
  })
  settlementsCount: number;

  @ApiProperty({
    description: 'Total amount settled on the rail, in USD',
  })
  amountSettledUSD: number;

  @ApiProperty({
    description: 'ISO Datetime of the last settlement, null when not settled',
    type: Date,
    nullable: true,
  })
  lastSettlementAt: Date | null;
}

export class EconomicsRails {
  @ApiProperty({
    description: 'Rails sorted by rail ID, descending',
    type: [EconomicsRail],
  })
  data: EconomicsRail[];

  @ApiProperty({
    description: 'Pagination metadata',
    type: PaginationMetadata,
  })
  pagination: PaginationMetadata;
}
