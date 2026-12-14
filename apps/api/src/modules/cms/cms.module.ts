import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { FrontCms } from './entities/front-cms.entity'
import { FrontCmsService } from './front-cms.service'
import { PublicCmsController } from './public-cms.controller'

@Module({
  imports: [TypeOrmModule.forFeature([FrontCms])],
  controllers: [PublicCmsController],
  providers: [FrontCmsService],
  exports: [FrontCmsService],
})
export class CmsModule {}
