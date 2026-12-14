import { MigrationInterface, QueryRunner } from 'typeorm'

export class ConfigurableMembershipsAndProgression1712000000061 implements MigrationInterface {
  name = 'ConfigurableMembershipsAndProgression1712000000061'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "audience_rules" jsonb NOT NULL DEFAULT '{}'`)
    await queryRunner.query(`ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "is_purchasable_by_consumer" boolean NOT NULL DEFAULT false`)
    await queryRunner.query(`ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "display_order" integer NOT NULL DEFAULT 0`)

    const hasSlug = await queryRunner.hasColumn('membership_tiers', 'slug')
    const hasDisplayOrder = await queryRunner.hasColumn('membership_tiers', 'display_order')

    await queryRunner.query(`ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "slug" character varying(80)`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "display_order" integer NOT NULL DEFAULT 0`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "is_active" boolean NOT NULL DEFAULT true`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "e_card_allowed" boolean NOT NULL DEFAULT true`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "max_e_cards" integer NOT NULL DEFAULT 5`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "e_card_max_value" numeric(12,2)`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "permissions_json" jsonb NOT NULL DEFAULT '{}'`)

    if (!hasDisplayOrder) {
      await queryRunner.query(`UPDATE "membership_tiers" SET "display_order" = "sort_order" WHERE "display_order" = 0 AND "sort_order" <> 0`)
    }
    if (!hasSlug) {
      await queryRunner.query(`
        UPDATE "membership_tiers"
        SET "slug" = LOWER(REGEXP_REPLACE(TRIM("name"), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || LEFT("id"::text, 8)
        WHERE "slug" IS NULL
      `)
    }
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_membership_tiers_slug"
      ON "membership_tiers" ("slug")
      WHERE "slug" IS NOT NULL
    `)

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "progression_rules" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "source_tier_id" uuid,
        "target_tier_id" uuid NOT NULL,
        "metric" character varying(40) NOT NULL,
        "threshold" integer NOT NULL,
        "auto_upgrade" boolean NOT NULL DEFAULT true,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_progression_rules" PRIMARY KEY ("id"),
        CONSTRAINT "fk_progression_rules_source_tier" FOREIGN KEY ("source_tier_id") REFERENCES "membership_tiers"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_progression_rules_target_tier" FOREIGN KEY ("target_tier_id") REFERENCES "membership_tiers"("id") ON DELETE CASCADE
      )
    `)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_progression_rules_target" ON "progression_rules" ("target_tier_id")`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_progression_rules_active" ON "progression_rules" ("is_active")`)

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "consumer_progression_events" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "from_tier_id" uuid,
        "to_tier_id" uuid NOT NULL,
        "method" character varying(20) NOT NULL,
        "reason" text,
        "approved_by_user_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_consumer_progression_events" PRIMARY KEY ("id"),
        CONSTRAINT "fk_consumer_progression_events_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_consumer_progression_events_from_tier" FOREIGN KEY ("from_tier_id") REFERENCES "membership_tiers"("id") ON DELETE SET NULL,
        CONSTRAINT "fk_consumer_progression_events_to_tier" FOREIGN KEY ("to_tier_id") REFERENCES "membership_tiers"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_consumer_progression_events_approved_by" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_consumer_progression_events_user" ON "consumer_progression_events" ("user_id", "created_at" DESC)`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "consumer_progression_events"`)
    await queryRunner.query(`DROP TABLE IF EXISTS "progression_rules"`)
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_membership_tiers_slug"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "permissions_json"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "e_card_max_value"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "max_e_cards"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "e_card_allowed"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "is_active"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "display_order"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "slug"`)
    await queryRunner.query(`ALTER TABLE "plans" DROP COLUMN IF EXISTS "display_order"`)
    await queryRunner.query(`ALTER TABLE "plans" DROP COLUMN IF EXISTS "is_purchasable_by_consumer"`)
    await queryRunner.query(`ALTER TABLE "plans" DROP COLUMN IF EXISTS "audience_rules"`)
  }
}
