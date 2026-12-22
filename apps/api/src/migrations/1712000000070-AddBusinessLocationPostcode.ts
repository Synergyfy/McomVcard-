import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddBusinessLocationPostcode1712000000070 implements MigrationInterface {
  name = 'AddBusinessLocationPostcode1712000000070'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "business_locations" ADD COLUMN IF NOT EXISTS "postcode" character varying(32)`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "business_locations" DROP COLUMN IF EXISTS "postcode"`,
    )
  }
}
