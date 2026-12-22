import { CacheTTL } from '@nestjs/cache-manager';
import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotImplementedResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { PoRepService } from 'src/service/po-rep/po-rep.service';
import { ControllerBase } from '../base/controller-base';
import { DatasetsList, DatasetsListRequest } from './types.datasets';

@Controller('datasets')
@CacheTTL(1000 * 60 * 30)
export class DatasetsController extends ControllerBase {
  constructor(private readonly poRepService: PoRepService) {
    super();
  }

  @Get()
  @ApiOperation({
    summary:
      'Get list of datasets with size, predicted SLA, monthly cost and status',
  })
  @ApiOkResponse({
    type: DatasetsList,
  })
  @ApiBadRequestResponse({
    description: 'Query parameters validation error',
  })
  @ApiNotImplementedResponse({
    description: 'List for FWSS is not implemented yet',
  })
  public async getDatasets(
    @Query() { service = 'all', limit, page }: DatasetsListRequest,
  ): Promise<DatasetsList> {
    this.validateServiceImplemented(service);

    const datasets = await this.poRepService.getDatasets({
      limit: limit,
      page: page,
    });

    return {
      data: datasets.data.map((dataset) => ({
        ...dataset,
        service: 'fcss',
      })),
      pagination: datasets.pagination,
    };
  }
}
