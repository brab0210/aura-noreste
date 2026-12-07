import { MigrationInterface, QueryRunner } from 'typeorm';

export class Payments1796268555525 implements MigrationInterface {
  name = 'Payments1796268555525';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."payments_status_enum" AS ENUM('PENDING', 'IN_PROCESS', 'APPROVED', 'REJECTED', 'CANCELLED', 'REFUNDED', 'CHARGED_BACK')`,
    );
    await queryRunner.query(
      `CREATE TABLE "payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "order_id" uuid NOT NULL, "provider" character varying(30) NOT NULL DEFAULT 'mercadopago', "preference_id" character varying(80), "init_point" text, "sandbox_init_point" text, "provider_payment_id" character varying(40), "status" "public"."payments_status_enum" NOT NULL DEFAULT 'PENDING', "status_detail" character varying(80), "amount_ars" numeric(12,2) NOT NULL, "requires_refund" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b2f7b823a21562eeca20e72b00" ON "payments"  ("order_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_9670987a405c3f3a93b3ac08a4" ON "payments"  ("provider_payment_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."webhook_events_status_enum" AS ENUM('RECEIVED', 'PROCESSED', 'FAILED', 'IGNORED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "webhook_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "provider" character varying(30) NOT NULL DEFAULT 'mercadopago', "event_key" character varying(160) NOT NULL, "type" character varying(60), "action" character varying(60), "resource_id" character varying(60), "status" "public"."webhook_events_status_enum" NOT NULL DEFAULT 'RECEIVED', "error" text, "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "processed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_4cba37e6a0acb5e1fc49c34ebfd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_62e5567a413c66d430c9c64b64" ON "webhook_events"  ("event_key") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_62e5567a413c66d430c9c64b64"`,
    );
    await queryRunner.query(`DROP TABLE "webhook_events"`);
    await queryRunner.query(`DROP TYPE "public"."webhook_events_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9670987a405c3f3a93b3ac08a4"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b2f7b823a21562eeca20e72b00"`,
    );
    await queryRunner.query(`DROP TABLE "payments"`);
    await queryRunner.query(`DROP TYPE "public"."payments_status_enum"`);
  }
}
