import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Separate long VCard templates from short (85 × 55 mm) card templates.
 *
 * Both live in the same `templates` table, but they are different products:
 * a VCard has ordered scrolling sections, a card has a front and back face.
 * The dashboard must never offer a VCard template as a business card.
 */
export class AddTemplateKind1712000000057 implements MigrationInterface {
  name = 'AddTemplateKind1712000000057'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "templates" ADD COLUMN IF NOT EXISTS "kind" character varying(20) NOT NULL DEFAULT 'vcard'`)
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_templates_kind" ON "templates" ("kind")`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_templates_kind"`)
    await queryRunner.query(`ALTER TABLE "templates" DROP COLUMN IF EXISTS "kind"`)
  }
}
