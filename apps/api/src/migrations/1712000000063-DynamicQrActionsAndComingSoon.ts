import { MigrationInterface, QueryRunner } from 'typeorm'

export class DynamicQrActionsAndComingSoon1712000000063 implements MigrationInterface {
  name = 'DynamicQrActionsAndComingSoon1712000000063'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "qr_codes" ADD COLUMN IF NOT EXISTS "business_id" uuid`)
    await queryRunner.query(`ALTER TABLE "qr_codes" ADD COLUMN IF NOT EXISTS "title" character varying(160)`)
    await queryRunner.query(`ALTER TABLE "qr_codes" ADD COLUMN IF NOT EXISTS "content_payload" jsonb NOT NULL DEFAULT '{}'`)
    await queryRunner.query(`ALTER TABLE "qr_codes" ADD COLUMN IF NOT EXISTS "active_from" TIMESTAMP WITH TIME ZONE`)
    await queryRunner.query(`ALTER TABLE "qr_codes" ADD COLUMN IF NOT EXISTS "active_until" TIMESTAMP WITH TIME ZONE`)
    await queryRunner.query(`ALTER TABLE "qr_codes" ADD COLUMN IF NOT EXISTS "schedule_rules" jsonb NOT NULL DEFAULT '{}'`)
    await queryRunner.query(`ALTER TABLE "qr_codes" ADD COLUMN IF NOT EXISTS "enable_social_share_on_scan" boolean NOT NULL DEFAULT false`)
    await queryRunner.query(`ALTER TABLE "qr_codes" ADD COLUMN IF NOT EXISTS "share_payload" jsonb NOT NULL DEFAULT '{}'`)
    await queryRunner.query(`ALTER TABLE "qr_codes" ADD COLUMN IF NOT EXISTS "max_scans" integer`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_qr_codes_business" ON "qr_codes" ("business_id")`)

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "shareable_contents" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_id" uuid,
        "created_by_user_id" uuid NOT NULL,
        "content_type" character varying(40) NOT NULL,
        "title" character varying(200) NOT NULL,
        "summary" text,
        "media_url" text,
        "target_url" text,
        "active_from" TIMESTAMP WITH TIME ZONE,
        "active_until" TIMESTAMP WITH TIME ZONE,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_shareable_contents" PRIMARY KEY ("id")
      )
    `)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_shareable_contents_business" ON "shareable_contents" ("business_id")`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_shareable_contents_active" ON "shareable_contents" ("is_active")`)

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "contact_exchanges" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "initiator_user_id" uuid NOT NULL,
        "initiator_card_id" uuid,
        "recipient_user_id" uuid,
        "recipient_card_id" uuid,
        "business_id" uuid,
        "exchange_code" character varying(64) NOT NULL,
        "channel" character varying(32) NOT NULL DEFAULT 'qr',
        "status" character varying(20) NOT NULL DEFAULT 'pending',
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "completed_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_contact_exchanges" PRIMARY KEY ("id"),
        CONSTRAINT "uq_contact_exchanges_code" UNIQUE ("exchange_code")
      )
    `)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_contact_exchanges_initiator" ON "contact_exchanges" ("initiator_user_id")`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_contact_exchanges_recipient" ON "contact_exchanges" ("recipient_user_id")`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_contact_exchanges_status" ON "contact_exchanges" ("status")`)

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "coming_soon_modules" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "key" character varying(64) NOT NULL,
        "title" character varying(120) NOT NULL,
        "badge_text" character varying(40) NOT NULL DEFAULT 'Coming Soon',
        "custom_message" text NOT NULL,
        "cta_label" character varying(80),
        "is_visible" boolean NOT NULL DEFAULT true,
        "target_audiences" jsonb NOT NULL DEFAULT '["business","consumer"]',
        "sort_order" integer NOT NULL DEFAULT 0,
        "updated_by_admin_id" uuid,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "pk_coming_soon_modules" PRIMARY KEY ("id"),
        CONSTRAINT "uq_coming_soon_modules_key" UNIQUE ("key")
      )
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "coming_soon_modules"`)
    await queryRunner.query(`DROP TABLE IF EXISTS "contact_exchanges"`)
    await queryRunner.query(`DROP TABLE IF EXISTS "shareable_contents"`)

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_qr_codes_business"`)
    await queryRunner.query(`ALTER TABLE "qr_codes" DROP COLUMN IF EXISTS "max_scans"`)
    await queryRunner.query(`ALTER TABLE "qr_codes" DROP COLUMN IF EXISTS "share_payload"`)
    await queryRunner.query(`ALTER TABLE "qr_codes" DROP COLUMN IF EXISTS "enable_social_share_on_scan"`)
    await queryRunner.query(`ALTER TABLE "qr_codes" DROP COLUMN IF EXISTS "schedule_rules"`)
    await queryRunner.query(`ALTER TABLE "qr_codes" DROP COLUMN IF EXISTS "active_until"`)
    await queryRunner.query(`ALTER TABLE "qr_codes" DROP COLUMN IF EXISTS "active_from"`)
    await queryRunner.query(`ALTER TABLE "qr_codes" DROP COLUMN IF EXISTS "content_payload"`)
    await queryRunner.query(`ALTER TABLE "qr_codes" DROP COLUMN IF EXISTS "title"`)
    await queryRunner.query(`ALTER TABLE "qr_codes" DROP COLUMN IF EXISTS "business_id"`)
  }
}
