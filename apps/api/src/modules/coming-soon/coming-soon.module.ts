import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { ComingSoonModuleEntity } from '../admin/entities/coming-soon-module.entity'
import { ComingSoonController } from './coming-soon.controller'

@Module({
  imports: [TypeOrmModule.forFeature([ComingSoonModuleEntity])],
  controllers: [ComingSoonController],
  exports: [TypeOrmModule],
})
export class ComingSoonModule {}
