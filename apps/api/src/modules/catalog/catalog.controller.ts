import { Controller, Get, Query } from '@nestjs/common'
import {
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger'
import { ApiResponse } from '../../lib/utils/api-response'
import {
  CatalogCategory,
  CatalogSector,
  CatalogSubcategory,
  CatalogTreeSector,
  CentralCatalogService,
} from './central-catalog.service'

@ApiTags('catalog')
@Controller('catalog')
export class CatalogController {
  constructor(private readonly centralCatalog: CentralCatalogService) {}

  @Get('sectors')
  @ApiOperation({
    summary: 'List business sectors from MCOM Central Hub Solution',
  })
  @ApiOkResponse({ description: 'Sectors returned by Central Hub' })
  async listSectors() {
    return ApiResponse.success<CatalogSector[]>(
      await this.centralCatalog.getSectors(),
      'Sectors retrieved from MCOM Central Hub Solution',
      200,
    )
  }

  @Get('categories')
  @ApiOperation({
    summary: 'List categories from MCOM Central Hub Solution',
  })
  @ApiQuery({ name: 'sectorId', required: false, description: 'Filter by Central sector ID' })
  @ApiOkResponse({ description: 'Categories returned by Central Hub' })
  async listCategories(@Query('sectorId') sectorId?: string) {
    return ApiResponse.success<CatalogCategory[]>(
      await this.centralCatalog.getCategories(sectorId),
      'Categories retrieved from MCOM Central Hub Solution',
      200,
    )
  }

  @Get('subcategories')
  @ApiOperation({
    summary: 'List subcategories from MCOM Central Hub Solution',
  })
  @ApiQuery({ name: 'categoryId', required: false, description: 'Filter by Central category ID' })
  @ApiOkResponse({ description: 'Subcategories returned by Central Hub' })
  async listSubcategories(@Query('categoryId') categoryId?: string) {
    return ApiResponse.success<CatalogSubcategory[]>(
      await this.centralCatalog.getSubcategories(categoryId),
      'Subcategories retrieved from MCOM Central Hub Solution',
      200,
    )
  }

  @Get('tree')
  @ApiOperation({
    summary: 'Complete sector -> category -> subcategory tree from Central Hub',
  })
  @ApiOkResponse({ description: 'Nested Central Hub taxonomy tree' })
  async getTree() {
    return ApiResponse.success<CatalogTreeSector[]>(
      await this.centralCatalog.getTree(),
      'Catalog tree retrieved from MCOM Central Hub Solution',
      200,
    )
  }
}
