import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuthModule } from '../auth/auth.module'
import { MailModule } from '../mail/mail.module'
import { VoucherVendorsController } from './voucher-vendors.controller'
import { VouchersController } from './vouchers.controller'
import { EcardsController } from './ecards.controller'
import { VouchersService } from './vouchers.service'
import { VoucherVendor } from './entities/voucher-vendor.entity'
import { Voucher } from './entities/voucher.entity'
import { VoucherTransaction } from './entities/voucher-transaction.entity'
import { Business } from '../businesses/entities/business.entity'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { User } from '../users/entities/user.entity'
import { Card } from '../cards/entities/card.entity'

@Module({
  imports: [
    AuthModule,
    MailModule,
    TypeOrmModule.forFeature([
      VoucherVendor,
      Voucher,
      VoucherTransaction,
      Business,
      ChildCard,
      User,
      Card,
    ]),
  ],
  controllers: [VoucherVendorsController, VouchersController, EcardsController],
  providers: [VouchersService],
  exports: [VouchersService],
})
export class VouchersModule {}