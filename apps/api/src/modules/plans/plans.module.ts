import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Plan } from './entities/plan.entity'
import { PlansService } from './plans.service'
import { PlansController } from './plans.controller'
import { SettingsModule } from '../settings/settings.module'

@Module({
  imports: [TypeOrmModule.forFeature([Plan]), SettingsModule],
  controllers: [PlansController],
  providers: [PlansService],
  exports: [PlansService],
})
export class PlansModule {}