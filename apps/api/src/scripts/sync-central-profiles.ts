import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { AppModule } from '../app.module'
import { UsersService } from '../modules/users/users.service'
import { BusinessesService } from '../modules/businesses/businesses.service'

/**
 * One-off / maintenance backfill: pull every Central-linked user's canonical
 * profile and mirror the business details (contact info, location, opening
 * hours) into VCard. Safe to re-run.
 */
async function run() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  })

  try {
    const usersService = app.get(UsersService)
    const businessesService = app.get(BusinessesService)
    const users = (await usersService.findAll()).filter((user) => Boolean(user.mcomUserId))

    let synced = 0
    let failed = 0
    for (const user of users) {
      try {
        await businessesService.ensureBusinessForOwner(user.id, {
          forceRefresh: true,
          forceOverwrite: true,
        })
        synced += 1
        console.log(`Synced Central profile for ${user.email}`)
      } catch (err) {
        failed += 1
        console.error(
          `Failed to sync ${user.email}: ${err instanceof Error ? err.message : String(err)}`,
        )
      }
    }

    console.log(`Central profile sync complete: ${synced} synced, ${failed} failed`)
  } finally {
    await app.close()
  }
}

run().catch((err) => {
  console.error('Central profile sync failed:', err)
  process.exit(1)
})
