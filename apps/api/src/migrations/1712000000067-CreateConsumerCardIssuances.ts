import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Business-initiated consumer VCard issuance. A business creates a pending
 * issuance for an email; the token is emailed to the recipient and redeemed
 * through the existing consumer claim flow.
 */
export class CreateConsumerCardIssuances1712000000067 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "consumer_card_issuances" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "business_id" uuid NOT NULL,
        "issued_by_user_id" uuid NOT NULL,
        "email" varchar(320) NOT NULL,
        "template_id" uuid NULL,
        "status" varchar(20) NOT NULL DEFAULT 'pending',
        "token" varchar(96) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "claimed_by_user_id" uuid NULL,
        "claimed_card_id" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_consumer_card_issuances" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_consumer_card_issuances_token" UNIQUE ("token")
      )
    `)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_consumer_card_issuances_business"
      ON "consumer_card_issuances" ("business_id", "status")
    `)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_consumer_card_issuances_email"
      ON "consumer_card_issuances" ("business_id", "email")
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "consumer_card_issuances"`)
  }
}
