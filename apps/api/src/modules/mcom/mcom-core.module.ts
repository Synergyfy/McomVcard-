import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { McomService } from './mcom.service'

/**
 * Shared Central Hub client provider. Kept separate from McomModule so the
 * businesses module can pull fresh canonical profiles without importing the
 * webhook/payments module graph (which itself needs BusinessesService).
 */
@Module({
  imports: [ConfigModule],
  providers: [McomService],
  exports: [McomService],
})
export class McomCoreModule {}
