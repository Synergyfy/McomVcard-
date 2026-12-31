import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuthModule } from '../auth/auth.module'
import { CardsModule } from '../cards/cards.module'
import { SharesController } from './shares.controller'
import { ExchangesController } from './exchanges.controller'
import { RedeemController } from './redeem.controller'
import { SharesService } from './shares.service'
import { Share } from './entities/share.entity'
import { ShareableContent } from './entities/shareable-content.entity'
import { ContactExchange } from './entities/contact-exchange.entity'
import { Affiliate } from '../affiliates/entities/affiliate.entity'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { VoucherTransaction } from '../vouchers/entities/voucher-transaction.entity'
import { Coupon } from '../campaigns/entities/coupon.entity'
import { Offer } from '../campaigns/entities/offer.entity'
import { Card } from '../cards/entities/card.entity'
import { Business } from '../businesses/entities/business.entity'
import { User } from '../users/entities/user.entity'
import { ProgressionRule } from '../consumer/entities/progression-rule.entity'
import { ConsumerProgressionEvent } from '../consumer/entities/consumer-progression-event.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'

@Module({
  imports: [
    AuthModule,
    CardsModule,
    TypeOrmModule.forFeature([
      Share,
      ShareableContent,
      ContactExchange,
      Affiliate,
      Voucher,
      VoucherTransaction,
      Coupon,
      Offer,
      Card,
      Business,
      User,
      ProgressionRule,
      ConsumerProgressionEvent,
      Membership,
      MembershipTier,
    ]),
  ],
  controllers: [SharesController, ExchangesController, RedeemController],
  providers: [SharesService],
  exports: [SharesService],
})
export class SharesModule {}