import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Audit/history for Admin broadcasts. Delivery uses the existing
 * `notifications` table (one row per recipient); this table records the batch
 * so the Admin console can list what was sent, to whom and by whom.
 */
export class CreateAdminNotices1712000000060 implements MigrationInterface {
  name = 'CreateAdminNotices1712000000060'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "admin_notices" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "title" character varying(150) NOT NULL,
        "message" text NOT NULL,
        "audience" character varying(20) NOT NULL,
        "sent_by" uuid,
        "recipients" integer NOT NULL DEFAULT 0,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_admin_notices" PRIMARY KEY ("id")
      )
    `)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_admin_notices_created" ON "admin_notices" ("created_at")`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_admin_notices_created"`)
    await queryRunner.query(`DROP TABLE IF EXISTS "admin_notices"`)
  }
}
