export abstract class PaddockStatusRepository {
  abstract upsert(
    paddockId: string,
    data: {
      isOccupied: boolean;
      activeEventId: string | null;
      lastGrazedAt?: Date | null;
      currentUgmPerHa?: number | null;
    },
  ): Promise<void>;

  abstract findByPaddockId(paddockId: string): Promise<{
    paddockId: string;
    isOccupied: boolean;
    activeEventId: string | null;
    lastGrazedAt: Date | null;
    currentUgmPerHa: number | null;
    updatedAt: Date;
  } | null>;

  abstract findByPaddockIds(paddockIds: string[]): Promise<
    Array<{
      paddockId: string;
      isOccupied: boolean;
      activeEventId: string | null;
      lastGrazedAt: Date | null;
      currentUgmPerHa: number | null;
      updatedAt: Date;
    }>
  >;
}
