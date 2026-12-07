import { MigrationInterface, QueryRunner } from 'typeorm';

export class Admin1796677064482 implements MigrationInterface {
  name = 'Admin1796677064482';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "admin_audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "actor_id" uuid NOT NULL, "method" character varying(10) NOT NULL, "path" character varying(300) NOT NULL, "payload" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_de7a8fc2fbb525484c71a86bb96" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_472967f954204bfc00191c43e7" ON "admin_audit_logs"  ("actor_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ee43923e8ce21dbe10bccaba85" ON "admin_audit_logs"  ("created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "brands" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(100) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_96db6bbbaa6f23cad26871339b6" UNIQUE ("name"), CONSTRAINT "PK_b0c437120b624da1034a81fc561" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "colors" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(50) NOT NULL, "code" character varying(10), CONSTRAINT "UQ_cf12321fa0b7b9539e89c7dfeb7" UNIQUE ("name"), CONSTRAINT "PK_3a62edc12d29307872ab1777ced" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "sizes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(50) NOT NULL, "sort_order" integer NOT NULL DEFAULT '0', CONSTRAINT "UQ_9fc6e663546e7a6cfdc465e86df" UNIQUE ("name"), CONSTRAINT "PK_09ffc681886e25eb5ce3b319fab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`ALTER TABLE "products" ADD "brand_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "products" ADD "archived_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_1530a6f15d3c79d1b70be98f2be" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    // Los diccionarios arrancan con lo que ya usan las variantes existentes.
    await queryRunner.query(
      `INSERT INTO "colors" ("name", "code") SELECT "color", MAX("color_code") FROM "product_variants" GROUP BY "color"`,
    );
    await queryRunner.query(
      `INSERT INTO "sizes" ("name", "sort_order") SELECT "size", COALESCE(array_position(ARRAY['XS','S','M','L','XL','XXL'], "size"::text), 100) FROM "product_variants" GROUP BY "size"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_1530a6f15d3c79d1b70be98f2be"`,
    );
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "archived_at"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "brand_id"`);
    await queryRunner.query(`DROP TABLE "sizes"`);
    await queryRunner.query(`DROP TABLE "colors"`);
    await queryRunner.query(`DROP TABLE "brands"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_ee43923e8ce21dbe10bccaba85"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_472967f954204bfc00191c43e7"`,
    );
    await queryRunner.query(`DROP TABLE "admin_audit_logs"`);
  }
}
