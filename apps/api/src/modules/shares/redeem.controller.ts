import { Body, Controller, Headers, HttpCode, Post, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CurrentUser } from '../auth/current-user.decorator'
import { SharesService, type ShareActor } from './shares.service'
import { RedeemConfirmDto, RedeemVerifyDto } from './dto/share.dto'

@ApiTags('redeem')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('redeem')
export class RedeemController {
  constructor(private readonly sharesService: SharesService) {}

  @Post('verify')
  @HttpCode(200)
  @ApiOperation({ summary: 'Verify an eCard (Voucher) or CouponCode before redemption' })
  async verify(@CurrentUser() user: ShareActor, @Body() body: RedeemVerifyDto) {
    return this.sharesService.verifyRedeem(user, body)
  }

  @Post('confirm')
  @HttpCode(200)
  @ApiOperation({ summary: 'Confirm transactional/idempotent redemption of an eCard or CouponCode' })
  async confirm(
    @CurrentUser() user: ShareActor,
    @Body() body: RedeemConfirmDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.sharesService.confirmRedeem(user, body, idempotencyKey)
  }
}
