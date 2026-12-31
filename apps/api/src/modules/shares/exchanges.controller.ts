import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CurrentUser } from '../auth/current-user.decorator'
import { SharesService, type ShareActor } from './shares.service'
import { AcceptExchangeDto, InitiateExchangeDto } from './dto/share.dto'

@ApiTags('exchanges')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('exchanges')
export class ExchangesController {
  constructor(private readonly sharesService: SharesService) {}

  @Get()
  @ApiOperation({ summary: 'List my contact exchanges' })
  async list(@CurrentUser() user: ShareActor) {
    return this.sharesService.listExchanges(user)
  }

  @Post('initiate')
  @ApiOperation({ summary: 'Initiate a cryptographic time-limited contact/card exchange' })
  async initiate(@CurrentUser() user: ShareActor, @Body() body: InitiateExchangeDto) {
    return this.sharesService.initiateExchange(user, body)
  }

  @Post('accept')
  @ApiOperation({ summary: 'Accept a contact/card exchange using an exchange code' })
  async accept(@CurrentUser() user: ShareActor, @Body() body: AcceptExchangeDto) {
    return this.sharesService.acceptExchange(user, body)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Cancel a pending contact exchange' })
  async cancel(@CurrentUser() user: ShareActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.sharesService.cancelExchange(user, id)
  }
}
