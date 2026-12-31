import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddECardClaimAndBusinessEntitlements1712000000068 implements MigrationInterface {
  name = 'AddECardClaimAndBusinessEntitlements1712000000068'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "recipient_email" character varying(255)`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "claim_token" character varying(64)`)
    await queryRunner.query(`ALTER TABLE "vouchers" ADD COLUMN IF NOT EXISTS "claimed_at" TIMESTAMP WITH TIME ZONE`)

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_vouchers_claim_token" ON "vouchers" ("claim_token") WHERE "claim_token" IS NOT NULL`,
    )
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_vouchers_recipient_email" ON "vouchers" ("recipient_email")`,
    )

    // Make eCard entitlements explicit for every existing business plan.
    // Existing plans keep their current eCards flag. If a plan has no flag,
    // keep the legacy permissive behaviour (-1 = unlimited) so migration does
    // not silently remove a feature; Admin can tighten it afterwards.
    await queryRunner.query(`
      UPDATE "plans"
      SET "configuration" =
        COALESCE("configuration", '{}'::jsonb)
        || jsonb_build_object(
          'quotas',
          COALESCE("configuration"->'quotas', '{}'::jsonb)
          || jsonb_build_object(
            'maxECardsIssued',
            COALESCE(
              ("configuration"->'quotas'->>'maxECardsIssued')::int,
              CASE WHEN "configuration"->'featureFlags'->>'eCards' = 'false' THEN 0 ELSE -1 END
            ),
            'maxECardValue',
            COALESCE(
              ("configuration"->'quotas'->>'maxECardValue')::int,
              CASE WHEN "configuration"->'featureFlags'->>'eCards' = 'false' THEN 0 ELSE -1 END
            )
          ),
          'featureFlags',
          COALESCE("configuration"->'featureFlags', '{}'::jsonb)
          || jsonb_build_object(
            'eCards',
            COALESCE(("configuration"->'featureFlags'->>'eCards')::boolean, true)
          )
        )
      WHERE "audience" = 'business'
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_vouchers_recipient_email"`)
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_vouchers_claim_token"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "claimed_at"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "claim_token"`)
    await queryRunner.query(`ALTER TABLE "vouchers" DROP COLUMN IF EXISTS "recipient_email"`)
  }
}
