import { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateDashboardAccessTables1712000000069 implements MigrationInterface {
  name = 'CreateDashboardAccessTables1712000000069'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "dashboard_access_control" (
        "id" smallint NOT NULL DEFAULT 1,
        "version" integer NOT NULL DEFAULT 1,
        "updated_by" uuid NULL,
        "updated_by_name" text NULL,
        "updated_by_email" text NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_dashboard_access_control_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_dashboard_access_control_singleton" CHECK ("id" = 1),
        CONSTRAINT "CHK_dashboard_access_control_version" CHECK ("version" >= 1)
      )
    `)

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "dashboard_access_states" (
        "surface" varchar(32) NOT NULL,
        "entity_type" varchar(16) NOT NULL,
        "entity_key" varchar(128) NOT NULL,
        "enabled" boolean NOT NULL,
        "updated_by" uuid NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_dashboard_access_states" PRIMARY KEY ("surface", "entity_type", "entity_key"),
        CONSTRAINT "CHK_dashboard_access_states_surface" CHECK ("surface" IN ('business', 'customer')),
        CONSTRAINT "CHK_dashboard_access_states_entity_type" CHECK ("entity_type" IN ('section', 'page'))
      )
    `)

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_dashboard_access_states_surface"
        ON "dashboard_access_states" ("surface")
    `)

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "dashboard_access_audit_logs" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "version" integer NOT NULL,
        "actor_id" uuid NULL,
        "actor_name" text NULL,
        "actor_email" text NULL,
        "catalog_version" varchar(80) NOT NULL,
        "raw_changes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "effective_summary" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_dashboard_access_audit_logs" PRIMARY KEY ("id")
      )
    `)

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_dashboard_access_audit_logs_created_at"
        ON "dashboard_access_audit_logs" ("created_at" DESC)
    `)

    await queryRunner.query(`
      INSERT INTO "dashboard_access_control" ("id", "version", "updated_at")
      VALUES (1, 1, now())
      ON CONFLICT ("id") DO NOTHING
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "dashboard_access_audit_logs"`)
    await queryRunner.query(`DROP TABLE IF EXISTS "dashboard_access_states"`)
    await queryRunner.query(`DROP TABLE IF EXISTS "dashboard_access_control"`)
  }
}
