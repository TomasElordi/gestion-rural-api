-- CreateEnum
CREATE TYPE "PastureMeasurementMethod" AS ENUM ('height', 'kg_dm');

-- AlterTable
ALTER TABLE "farms" ADD COLUMN     "forage_density_kg_per_cm" DECIMAL(6,1) NOT NULL DEFAULT 250,
ADD COLUMN     "intake_pct_live_weight" DECIMAL(4,2) NOT NULL DEFAULT 2.5,
ADD COLUMN     "residual_kg_dm_per_ha" DECIMAL(7,1) NOT NULL DEFAULT 1200;

-- CreateTable
CREATE TABLE "pasture_measurements" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "paddock_id" UUID NOT NULL,
    "measured_at" DATE NOT NULL,
    "method" "PastureMeasurementMethod" NOT NULL,
    "height_cm" DECIMAL(5,1),
    "kg_dm_per_ha" DECIMAL(7,1) NOT NULL,
    "photo_url" TEXT,
    "notes" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "pasture_measurements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pasture_measurements_farm_date_idx" ON "pasture_measurements"("farm_id", "measured_at");

-- CreateIndex
CREATE INDEX "pasture_measurements_paddock_date_idx" ON "pasture_measurements"("paddock_id", "measured_at");

-- AddForeignKey
ALTER TABLE "pasture_measurements" ADD CONSTRAINT "pasture_measurements_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pasture_measurements" ADD CONSTRAINT "pasture_measurements_paddock_id_fkey" FOREIGN KEY ("paddock_id") REFERENCES "paddocks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
