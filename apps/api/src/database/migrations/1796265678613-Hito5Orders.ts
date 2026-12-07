import { MigrationInterface, QueryRunner } from 'typeorm';

export class Hito5Orders1796265678613 implements MigrationInterface {
  name = 'Hito5Orders1796265678613';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."inventory_reservations_status_enum" AS ENUM('ACTIVE', 'CONSUMED', 'RELEASED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "inventory_reservations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "order_id" uuid NOT NULL, "variant_id" uuid NOT NULL, "quantity" integer NOT NULL, "status" "public"."inventory_reservations_status_enum" NOT NULL DEFAULT 'ACTIVE', "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "release_reason" character varying(40), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_af438c0ce596eea6c4d472a0489" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f18e859e07c6a1a4f335088649" ON "inventory_reservations"  ("order_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_348a98b786cd1abdb894e7c34e" ON "inventory_reservations"  ("variant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4fce449d8632c522204f5203d5" ON "inventory_reservations"  ("expires_at") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."shipments_method_enum" AS ENUM('DELIVERY', 'PICKUP')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."shipments_status_enum" AS ENUM('PENDING', 'READY_FOR_PICKUP', 'IN_TRANSIT', 'DELIVERED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "shipments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "order_id" uuid NOT NULL, "method" "public"."shipments_method_enum" NOT NULL, "cost_ars" numeric(12,2) NOT NULL, "estimated_delivery_at" TIMESTAMP WITH TIME ZONE, "tracking_code" character varying(40), "status" "public"."shipments_status_enum" NOT NULL DEFAULT 'PENDING', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_e86fac2a18a75dcb82bfbb23f43" UNIQUE ("order_id"), CONSTRAINT "REL_e86fac2a18a75dcb82bfbb23f4" UNIQUE ("order_id"), CONSTRAINT "PK_6deda4532ac542a93eab214b564" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."orders_status_enum" AS ENUM('PENDING_PAYMENT', 'PAID', 'CANCELLED', 'EXPIRED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."orders_delivery_method_enum" AS ENUM('DELIVERY', 'PICKUP')`,
    );
    await queryRunner.query(
      `CREATE TABLE "orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "status" "public"."orders_status_enum" NOT NULL DEFAULT 'PENDING_PAYMENT', "delivery_method" "public"."orders_delivery_method_enum" NOT NULL, "subtotal_ars" numeric(12,2) NOT NULL, "discount_ars" numeric(12,2) NOT NULL, "shipping_ars" numeric(12,2) NOT NULL, "total_ars" numeric(12,2) NOT NULL, "coupon_code" character varying(64), "contact_name" character varying(160) NOT NULL, "contact_phone" character varying(30) NOT NULL, "contact_email" character varying(180) NOT NULL, "shipping_address" jsonb, "pickup_point_id" character varying(40), "usd_sell_rate" numeric(12,2), "usd_rate_fetched_at" TIMESTAMP WITH TIME ZONE, "idempotency_key" character varying(80), "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "cancel_reason" character varying(40), "paid_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a922b820eeef29ac1c6800e826" ON "orders"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d5630ca8f6ad3c8ccd748aa2e6" ON "orders"  ("expires_at") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_7198248833b8f79e09ffb9138a" ON "orders"  ("user_id", "idempotency_key") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "order_id" uuid NOT NULL, "variant_id" uuid NOT NULL, "product_name" character varying(200) NOT NULL, "sku" character varying(50) NOT NULL, "size" character varying(50) NOT NULL, "color" character varying(50) NOT NULL, "image_url" text, "quantity" integer NOT NULL, "unit_price_ars" numeric(12,2) NOT NULL, "line_total_ars" numeric(12,2) NOT NULL, CONSTRAINT "PK_005269d8574e6fac0493715c308" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_145532db85752b29c57d2b7b1f" ON "order_items"  ("order_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "shipments" ADD CONSTRAINT "FK_e86fac2a18a75dcb82bfbb23f43" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD CONSTRAINT "FK_145532db85752b29c57d2b7b1f1" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT "FK_145532db85752b29c57d2b7b1f1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shipments" DROP CONSTRAINT "FK_e86fac2a18a75dcb82bfbb23f43"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_145532db85752b29c57d2b7b1f"`,
    );
    await queryRunner.query(`DROP TABLE "order_items"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7198248833b8f79e09ffb9138a"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d5630ca8f6ad3c8ccd748aa2e6"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a922b820eeef29ac1c6800e826"`,
    );
    await queryRunner.query(`DROP TABLE "orders"`);
    await queryRunner.query(`DROP TYPE "public"."orders_delivery_method_enum"`);
    await queryRunner.query(`DROP TYPE "public"."orders_status_enum"`);
    await queryRunner.query(`DROP TABLE "shipments"`);
    await queryRunner.query(`DROP TYPE "public"."shipments_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."shipments_method_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_4fce449d8632c522204f5203d5"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_348a98b786cd1abdb894e7c34e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f18e859e07c6a1a4f335088649"`,
    );
    await queryRunner.query(`DROP TABLE "inventory_reservations"`);
    await queryRunner.query(
      `DROP TYPE "public"."inventory_reservations_status_enum"`,
    );
  }
}
