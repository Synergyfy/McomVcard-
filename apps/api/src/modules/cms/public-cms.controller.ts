import { Controller, Get } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { ApiResponse } from '../../lib/utils/api-response'
import { FrontCmsService } from './front-cms.service'

@ApiTags('cms')
@Controller('cms')
export class PublicCmsController {
  constructor(private readonly frontCmsService: FrontCmsService) {}

  @Get('landing')
  @ApiOperation({
    summary: 'Get public landing content',
    description: 'Returns the Admin-managed landing slides and content embeds for public pages.',
  })
  @ApiOkResponse({ description: 'Landing content entries' })
  async landing() {
    const entries = await this.frontCmsService.findByGroup('landing')
    return ApiResponse.success(entries, 'Landing content retrieved', 200)
  }
}
