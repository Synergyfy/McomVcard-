import { MigrationInterface, QueryRunner } from 'typeorm'

export class SubcardLockingAndECardEnhancements1712000000062 implements MigrationInterface {
  name = 'SubcardLockingAndECardEnhancements1712000000062'

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasRelationshipType = await queryRunner.hasColumn('child_cards', 'relationship_type')

    await queryRunner.query(`ALTER TABLE "child_cards" ADD COLUMN IF NOT EXISTS "relationship_type" character varying(20) NOT NULL DEFAULT 'FAMILY'`)
    if (!hasRelationshipType) {
      await queryRunner.query(`
        UPDATE "child_cards"
        SET "relationship_type" = CASE
          WHEN LOWER(COALESCE("relationship", '')) = 'friend' THEN 'FRIEND'
          ELSE 'FAMILY'
        END
      `)
    }
    await queryRunner.query(`ALTER TABLE "child_cards" ADD COLUMN IF NOT EXISTS "is_locked" boolean NOT NULL DEFAULT false`)
    await queryRunner.query(`ALTER TABLE "child_cards" ADD COLUMN IF NOT EXISTS "locked_at" TIMESTAMP WITH TIME ZONE`)
    await queryRunner.query(`ALTER TABLE "child_cards" ADD COLUMN IF NOT EXISTS "locked_by_user_id" uuid`)
    await queryRunner.query(`ALTER TABLE "child_cards" ADD COLUMN IF NOT EXISTS "unlock_status" character varying(20) NOT NULL DEFAULT 'none'`)
    await queryRunner.query(`ALTER TABLE "child_cards" ADD COLUMN IF NOT EXISTS "unlock_reason" text`)
    await queryRunner.query(`ALTER TABLE "child_cards" ADD COLUMN IF NOT EXISTS "unlock_requested_at" TIMESTAMP WITH TIME ZONE`)
    await queryRunner.query(`ALTER TABLE "child_cards" ADD COLUMN IF NOT EXISTS "unlock_resolved_by_admin_id" uuid`)
    await queryRunner.query(`ALTER TABLE "child_cards" ADD COLUMN IF NOT EXISTS "unlock_resolved_at" TIMESTAMP WITH TIME ZONE`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_child_cards_unlock_status" ON "child_cards" ("unlock_status")`)

    await queryRunner.query(`ALTER TABLE "cards" ADD COLUMN IF NOT EXISTS "acquisition_source" character varying(40)`)
    await queryRunner.query(`ALTER TABLE "cards" ADD COLUMN IF NOT EXISTS "acquisition_reference_id" uuid`)
    await queryRunner.query(`ALTER TABLE "cards" ADD COLUMN IF NOT EXISTS "issued_by_business_id" uuid`)

    await queryRunner.query(`ALTER TABLE "businesses" ADD COLUMN IF NOT EXISTS "is_featured" boolean NOT NULL DEFAULT false`)

    const hasSectionFace = await queryRunner.hasColumn('card_sections', 'face')
    await queryRunner.query(`ALTER TABLE "card_sections" ADD COLUMN IF NOT EXISTS "face" character varying(10) NOT NULL DEFAULT 'front'`)
    if (!hasSectionFace) {
      await queryRunner.query(`
        UPDATE "card_sections"
        SET "face" = COALESCE("content"->>'face', 'front')
        WHERE "content"->>'face' IS NOT NULL
      `)
    }

    const hasRemainingBalance = await queryRunner.hasColumn('vouchers', 'remaining_balance')
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "business_id" uuid`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "issuer_user_id" uuid`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "assigned_child_card_id" uuid`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "title" character varying(160)`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "remaining_balance" numeric(12,2)`)
    if (!hasRemainingBalance) {
      await queryRunner.query(`UPDATE "vouchers" SET "remaining_balance" = "value" WHERE "remaining_balance" IS NULL`)
    }
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "minimum_spend" numeric(12,2) NOT NULL DEFAULT 0`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "valid_from" TIMESTAMP WITH TIME ZONE`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "allowed_business_ids" jsonb NOT NULL DEFAULT '[]'`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "allowed_product_ids" jsonb NOT NULL DEFAULT '[]'`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "allowed_location_ids" jsonb NOT NULL DEFAULT '[]'`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "allow_family_subcard" boolean NOT NULL DEFAULT true`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "allow_friend_subcard" boolean NOT NULL DEFAULT true`)

    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_vouchers_business') THEN
          ALTER TABLE "vouchers"
            ADD CONSTRAINT "fk_vouchers_business"
            FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE SET NULL;
        END IF;
      END $$;
    `)
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_vouchers_assigned_child_card') THEN
          ALTER TABLE "vouchers"
            ADD CONSTRAINT "fk_vouchers_assigned_child_card"
            FOREIGN KEY ("assigned_child_card_id") REFERENCES "child_cards"("id") ON DELETE SET NULL;
        END IF;
      END $$;
    `)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_vouchers_business" ON "vouchers" ("business_id")`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_vouchers_assigned_child_card" ON "vouchers" ("assigned_child_card_id")`)

    await queryRunner.query(`ALTER TABLE "voucher_transactions" ADD COLUMN IF NOT EXISTS "idempotency_key" character varying(128)`)
    await queryRunner.query(`ALTER TABLE "voucher_transactions" ADD COLUMN IF NOT EXISTS "business_id" uuid`)
    await queryRunner.query(`ALTER TABLE "voucher_transactions" ADD COLUMN IF NOT EXISTS "product_id" uuid`)
    await queryRunner.query(`ALTER TABLE "voucher_transactions" ADD COLUMN IF NOT EXISTS "location_id" uuid`)
    await queryRunner.query(`ALTER TABLE "voucher_transactions" ADD COLUMN IF NOT EXISTS "order_amount" numeric(12,2)`)
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_voucher_transactions_idempotency_key"
      ON "voucher_transactions" ("idempotency_key")
      WHERE "idempotency_key" IS NOT NULL
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_voucher_transactions_idempotency_key"`)
    await queryRunner.query(`ALTER TABLE "voucher_transactions" DROP COLUMN IF EXISTS "order_amount"`)
    await queryRunner.query(`ALTER TABLE "voucher_transactions" DROP COLUMN IF EXISTS "location_id"`)
    await queryRunner.query(`ALTER TABLE "voucher_transactions" DROP COLUMN IF EXISTS "product_id"`)
    await queryRunner.query(`ALTER TABLE "voucher_transactions" DROP COLUMN IF EXISTS "business_id"`)
    await queryRunner.query(`ALTER TABLE "voucher_transactions" DROP COLUMN IF EXISTS "idempotency_key"`)

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_vouchers_assigned_child_card"`)
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_vouchers_business"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP CONSTRAINT IF EXISTS "fk_vouchers_assigned_child_card"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP CONSTRAINT IF EXISTS "fk_vouchers_business"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "allow_friend_subcard"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "allow_family_subcard"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "allowed_location_ids"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "allowed_product_ids"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "allowed_business_ids"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "valid_from"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "minimum_spend"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "remaining_balance"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "assigned_child_card_id"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "issuer_user_id"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "business_id"`)

    await queryRunner.query(`ALTER TABLE "card_sections" DROP COLUMN IF EXISTS "face"`)
    await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN IF EXISTS "is_featured"`)

    await queryRunner.query(`ALTER TABLE "cards" DROP COLUMN IF EXISTS "issued_by_business_id"`)
    await queryRunner.query(`ALTER TABLE "cards" DROP COLUMN IF EXISTS "acquisition_reference_id"`)
    await queryRunner.query(`ALTER TABLE "cards" DROP COLUMN IF EXISTS "acquisition_source"`)

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_child_cards_unlock_status"`)
    await queryRunner.query(`ALTER TABLE "child_cards" DROP COLUMN IF EXISTS "unlock_resolved_at"`)
    await queryRunner.query(`ALTER TABLE "child_cards" DROP COLUMN IF EXISTS "unlock_resolved_by_admin_id"`)
    await queryRunner.query(`ALTER TABLE "child_cards" DROP COLUMN IF EXISTS "unlock_requested_at"`)
    await queryRunner.query(`ALTER TABLE "child_cards" DROP COLUMN IF EXISTS "unlock_reason"`)
    await queryRunner.query(`ALTER TABLE "child_cards" DROP COLUMN IF EXISTS "unlock_status"`)
    await queryRunner.query(`ALTER TABLE "child_cards" DROP COLUMN IF EXISTS "locked_by_user_id"`)
    await queryRunner.query(`ALTER TABLE "child_cards" DROP COLUMN IF EXISTS "locked_at"`)
    await queryRunner.query(`ALTER TABLE "child_cards" DROP COLUMN IF EXISTS "is_locked"`)
    await queryRunner.query(`ALTER TABLE "child_cards" DROP COLUMN IF EXISTS "relationship_type"`)
  }
}
