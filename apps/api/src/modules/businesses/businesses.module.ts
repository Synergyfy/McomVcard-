import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuthModule } from '../auth/auth.module'
import { McomCoreModule } from '../mcom/mcom-core.module'
import { CatalogModule } from '../catalog/catalog.module'
import { BusinessesController } from './businesses.controller'
import { BusinessesService } from './businesses.service'
import { BusinessFamilyController } from './business-family.controller'
import { BusinessFamilyService } from './business-family.service'
import { BusinessConsumerDistributionController } from './business-consumer-distribution.controller'
import { BusinessConsumerDistributionService } from './business-consumer-distribution.service'
import { Business } from './entities/business.entity'
import { BusinessCategory } from './entities/business-category.entity'
import { BusinessLocation } from './entities/business-location.entity'
import { BusinessHour } from './entities/business-hour.entity'
import { Brand } from './entities/brand.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { Card } from '../cards/entities/card.entity'
import { Template } from '../cards/entities/template.entity'
import { BusinessFamilyMember } from './entities/business-family-member.entity'
import { ConsumerCardIssuance } from '../consumer/entities/consumer-card-issuance.entity'
import { User } from '../users/entities/user.entity'
import { ActivityLog } from '../activity/entities/activity-log.entity'
import { MailModule } from '../mail/mail.module'

@Module({
  imports: [
    AuthModule,
    McomCoreModule,
    CatalogModule,
    MailModule,
    TypeOrmModule.forFeature([Business, BusinessCategory, BusinessLocation, BusinessHour, Brand, Membership, MembershipTier, Card, Template, BusinessFamilyMember, ConsumerCardIssuance, User, ActivityLog]),
  ],
  controllers: [BusinessesController, BusinessFamilyController, BusinessConsumerDistributionController],
  providers: [BusinessesService, BusinessFamilyService, BusinessConsumerDistributionService],
  exports: [BusinessesService],
})
export class BusinessesModule {}