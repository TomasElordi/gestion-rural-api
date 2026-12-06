-- CreateTable
CREATE TABLE "rain_gauges" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "rain_gauges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rain_records" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "rain_gauge_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "mm" DECIMAL(6,1) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "rain_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rain_gauges_farm_idx" ON "rain_gauges"("farm_id");

-- CreateIndex
CREATE INDEX "rain_records_farm_date_idx" ON "rain_records"("farm_id", "date");

-- CreateIndex
CREATE INDEX "rain_records_gauge_date_idx" ON "rain_records"("rain_gauge_id", "date");

-- AddForeignKey
ALTER TABLE "rain_gauges" ADD CONSTRAINT "rain_gauges_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rain_records" ADD CONSTRAINT "rain_records_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rain_records" ADD CONSTRAINT "rain_records_rain_gauge_id_fkey" FOREIGN KEY ("rain_gauge_id") REFERENCES "rain_gauges"("id") ON DELETE CASCADE ON UPDATE CASCADE;
