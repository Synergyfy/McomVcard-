import { MigrationInterface, QueryRunner } from 'typeorm'

export class AlterVoucherTitleLength1712000000064 implements MigrationInterface {
  name = 'AlterVoucherTitleLength1712000000064'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "vouchers" ALTER COLUMN "title" TYPE character varying(160)`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "vouchers" ALTER COLUMN "title" TYPE character varying(100) USING LEFT("title", 100)`,
    )
  }
}
