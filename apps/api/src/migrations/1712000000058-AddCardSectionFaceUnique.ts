import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Short cards store the same section schema on both faces (for example a QR
 * block can appear on the front and the back). The old unique index
 * (card_id, schema_id) made that impossible and caused apply-template 500s.
 *
 * Scope uniqueness to the face captured in section.content.face instead.
 */
export class AddCardSectionFaceUnique1712000000058 implements MigrationInterface {
  name = 'AddCardSectionFaceUnique1712000000058'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_card_sections_card_schema"`)
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "idx_card_sections_card_schema_face"
      ON "card_sections" ("card_id", "schema_id", (COALESCE("content"->>'face', 'front')))
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_card_sections_card_schema_face"`)
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "idx_card_sections_card_schema" ON "card_sections" ("card_id", "schema_id")`)
  }
}
