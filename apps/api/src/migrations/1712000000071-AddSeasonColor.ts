import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddSeasonColor1712000000071 implements MigrationInterface {
  name = 'AddSeasonColor1712000000071'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "seasons" ADD COLUMN IF NOT EXISTS "color" character varying(16) NOT NULL DEFAULT '#F97316'`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "seasons" DROP COLUMN IF EXISTS "color"`,
    )
  }
}
