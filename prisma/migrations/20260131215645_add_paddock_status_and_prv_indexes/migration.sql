-- CreateTable
CREATE TABLE "paddock_status" (
    "paddock_id" UUID NOT NULL,
    "is_occupied" BOOLEAN NOT NULL DEFAULT false,
    "active_event_id" UUID,
    "last_grazed_at" TIMESTAMP(3),
    "current_ugm_per_ha" DECIMAL(10,4),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "paddock_status_pkey" PRIMARY KEY ("paddock_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "paddock_status_active_event_id_key" ON "paddock_status"("active_event_id");

-- CreateIndex
CREATE INDEX "grazing_events_paddock_status_idx" ON "grazing_events"("paddock_id", "status");

-- CreateIndex
CREATE INDEX "grazing_events_paddock_end_at_idx" ON "grazing_events"("paddock_id", "end_at");

-- AddForeignKey
ALTER TABLE "paddock_status" ADD CONSTRAINT "paddock_status_paddock_id_fkey" FOREIGN KEY ("paddock_id") REFERENCES "paddocks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paddock_status" ADD CONSTRAINT "paddock_status_active_event_id_fkey" FOREIGN KEY ("active_event_id") REFERENCES "grazing_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;
