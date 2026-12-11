import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Store the full VCard builder payload on templates.
 *
 * `template_code` links a template created in the admin builder
 * (BVT-000001 / CVT-000001) to its backend row, while `content` keeps the
 * complete section/field/block ordering so issued cards can copy it and
 * resolve personalisation placeholders from real user/business data.
 */
export class AddVCardTemplateContent1712000000056 implements MigrationInterface {
  name = 'AddVCardTemplateContent1712000000056'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "templates" ADD COLUMN IF NOT EXISTS "template_code" character varying(80)`)
    await queryRunner.query(`ALTER TABLE "templates" ADD COLUMN IF NOT EXISTS "content" jsonb`)
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_templates_template_code" ON "templates" ("template_code") WHERE "template_code" IS NOT NULL`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_templates_template_code"`)
    await queryRunner.query(`ALTER TABLE "templates" DROP COLUMN IF EXISTS "content"`)
    await queryRunner.query(`ALTER TABLE "templates" DROP COLUMN IF EXISTS "template_code"`)
  }
}
