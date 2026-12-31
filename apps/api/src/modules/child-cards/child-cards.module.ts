import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuthModule } from '../auth/auth.module'
import { CardsModule } from '../cards/cards.module'
import { UsersModule } from '../users/users.module'
import { ChildCardsController } from './child-cards.controller'
import { ChildCardsService } from './child-cards.service'
import { ChildCard } from './entities/child-card.entity'
import { Card } from '../cards/entities/card.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { Wallet } from '../finance/entities/wallet.entity'
import { WalletTransaction } from '../finance/entities/wallet-transaction.entity'
import { ActivityLog } from '../activity/entities/activity-log.entity'
import { User } from '../users/entities/user.entity'
import { Voucher } from '../vouchers/entities/voucher.entity'

@Module({
  imports: [
    AuthModule,
    CardsModule,
    UsersModule,
    TypeOrmModule.forFeature([
      ChildCard,
      Card,
      Membership,
      MembershipTier,
      Wallet,
      WalletTransaction,
      ActivityLog,
      User,
      Voucher,
    ]),
  ],
  controllers: [ChildCardsController],
  providers: [ChildCardsService],
  exports: [ChildCardsService],
})
export class ChildCardsModule {}