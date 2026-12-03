import { MigrationInterface, QueryRunner } from 'typeorm';

export class Promotions1796267444763 implements MigrationInterface {
  name = 'Promotions1796267444763';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."promotions_scope_enum" AS ENUM('ALL', 'CATEGORY', 'GENDER', 'PRODUCT')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."promotions_gender_enum" AS ENUM('UNISEX', 'WOMEN', 'MEN')`,
    );
    await queryRunner.query(
      `CREATE TABLE "promotions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(120) NOT NULL, "discount_percentage" integer NOT NULL, "scope" "public"."promotions_scope_enum" NOT NULL, "category_id" uuid, "gender" "public"."promotions_gender_enum", "product_id" uuid, "starts_at" TIMESTAMP WITH TIME ZONE, "ends_at" TIMESTAMP WITH TIME ZONE, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_380cecbbe3ac11f0e5a7c452c34" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_47f90257efdcd9a80462465816" ON "promotions"  ("is_active") `,
    );
    // Conserva los descuentos ya cargados: cada uno pasa a ser una promoción de producto.
    await queryRunner.query(
      `INSERT INTO "promotions" ("name", "discount_percentage", "scope", "product_id") SELECT LEFT('Descuento ' || "name", 120), "discount_percentage", 'PRODUCT', "id" FROM "products" WHERE "discount_percentage" > 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN "discount_percentage"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" ADD "discount_percentage" integer NOT NULL DEFAULT '0'`,
    );
    // Restaura, como mejor esfuerzo, el descuento por producto desde las promociones de producto activas.
    await queryRunner.query(
      `UPDATE "products" p SET "discount_percentage" = pr."discount_percentage" FROM (SELECT "product_id", MAX("discount_percentage") AS "discount_percentage" FROM "promotions" WHERE "scope" = 'PRODUCT' AND "is_active" = true GROUP BY "product_id") pr WHERE p."id" = pr."product_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_47f90257efdcd9a80462465816"`,
    );
    await queryRunner.query(`DROP TABLE "promotions"`);
    await queryRunner.query(`DROP TYPE "public"."promotions_gender_enum"`);
    await queryRunner.query(`DROP TYPE "public"."promotions_scope_enum"`);
  }
}
