import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuthModule } from '../auth/auth.module'
import { CardsModule } from '../cards/cards.module'
import { QrCodesController } from './qr-codes.controller'
import { QrCodesService } from './qr-codes.service'
import { QrCode } from './entities/qr-code.entity'
import { Business } from '../businesses/entities/business.entity'
import { Card } from '../cards/entities/card.entity'
import { ShareableContent } from '../shares/entities/shareable-content.entity'

@Module({
  imports: [AuthModule, CardsModule, TypeOrmModule.forFeature([QrCode, Business, Card, ShareableContent])],
  controllers: [QrCodesController],
  providers: [QrCodesService],
  exports: [QrCodesService],
})
export class QrCodesModule {}