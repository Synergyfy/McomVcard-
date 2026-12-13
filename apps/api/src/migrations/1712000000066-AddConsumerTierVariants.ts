import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Explicit consumer level variants. Admin can now define a base level
 * (Bronze/Silver/Gold/Platinum or a custom group) with Standard, Pro and Pro+
 * variants as separate rows. Existing tiers are backfilled as Standard.
 */
export class AddConsumerTierVariants1712000000066 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "group_key" varchar(40)`,
    )
    await queryRunner.query(
      `ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "variant" varchar(20) NOT NULL DEFAULT 'standard'`,
    )

    // Backfill the group from the leading word of the display name. Known
    // colours are the common case; anything else falls back to the slug.
    await queryRunner.query(`
      UPDATE "membership_tiers"
      SET "group_key" = CASE
        WHEN LOWER("name") LIKE 'bronze%' THEN 'bronze'
        WHEN LOWER("name") LIKE 'silver%' THEN 'silver'
        WHEN LOWER("name") LIKE 'gold%' THEN 'gold'
        WHEN LOWER("name") LIKE 'platinum%' THEN 'platinum'
        ELSE LOWER(COALESCE(NULLIF("slug", ''), "name"))
      END
      WHERE "group_key" IS NULL
    `)

    await queryRunner.query(`
      UPDATE "membership_tiers"
      SET "variant" = CASE
        WHEN LOWER("name") LIKE '%pro+%' OR LOWER("name") LIKE '%pro plus%' THEN 'pro_plus'
        WHEN LOWER("name") LIKE '%pro%' THEN 'pro'
        ELSE 'standard'
      END
      WHERE "variant" IS NULL OR "variant" = 'standard'
    `)

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_membership_tiers_group_variant" ON "membership_tiers" ("group_key", "variant") WHERE "group_key" IS NOT NULL`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_membership_tiers_group_variant"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "variant"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "group_key"`)
  }
}
