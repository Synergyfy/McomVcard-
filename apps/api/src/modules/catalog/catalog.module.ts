import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { CatalogController } from './catalog.controller'
import { CentralCatalogService } from './central-catalog.service'

@Module({
  imports: [ConfigModule],
  controllers: [CatalogController],
  providers: [CentralCatalogService],
  exports: [CentralCatalogService],
})
export class CatalogModule {}
