import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Admin-controlled consumer Family & Friends entitlements.
 *
 * Consumers do not buy plans. A consumer's allowance comes from either:
 *   1. an explicit per-consumer override on `users`, or
 *   2. the default on the consumer's assigned membership tier.
 *
 * Family invitations are separate from `child_cards` so a consumer can invite
 * someone who does not have a Central account yet. The child card is only
 * created when the invitation is accepted.
 */
export class AddConsumerEntitlements1712000000059 implements MigrationInterface {
  name = 'AddConsumerEntitlements1712000000059'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "family_card_limit" integer`)
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "friend_card_limit" integer`)

    await queryRunner.query(`ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "family_card_limit" integer NOT NULL DEFAULT 0`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" ADD COLUMN IF NOT EXISTS "friend_card_limit" integer NOT NULL DEFAULT 0`)

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "family_invitations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "inviter_user_id" uuid NOT NULL,
        "email" varchar(255) NOT NULL,
        "name" varchar(150) NOT NULL,
        "phone" varchar(40),
        "relationship" varchar(50) NOT NULL DEFAULT 'Family',
        "kind" varchar(20) NOT NULL DEFAULT 'Family',
        "status" varchar(20) NOT NULL DEFAULT 'pending',
        "token" varchar(96) NOT NULL UNIQUE,
        "expires_at" timestamptz NOT NULL,
        "accepted_by" uuid,
        "accepted_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_family_invitations_inviter" FOREIGN KEY ("inviter_user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_family_invitations_accepted_by" FOREIGN KEY ("accepted_by") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `)

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_family_invitations_inviter" ON "family_invitations" ("inviter_user_id")`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_family_invitations_email" ON "family_invitations" (LOWER("email"))`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_family_invitations_status" ON "family_invitations" ("status")`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "family_invitations"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "friend_card_limit"`)
    await queryRunner.query(`ALTER TABLE "membership_tiers" DROP COLUMN IF EXISTS "family_card_limit"`)
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "friend_card_limit"`)
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "family_card_limit"`)
  }
}
