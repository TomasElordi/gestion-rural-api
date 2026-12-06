export type RainGaugeData = {
  id: string;
  farmId: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type RainRecordData = {
  id: string;
  farmId: string;
  rainGaugeId: string;
  rainGaugeName: string;
  /** Día de la lluvia, YYYY-MM-DD. */
  date: string;
  mm: number;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateRainGaugeData = {
  name: string;
  latitude?: number | null;
  longitude?: number | null;
  isDefault?: boolean;
};

export type UpdateRainGaugeData = Partial<
  Pick<CreateRainGaugeData, 'name' | 'latitude' | 'longitude'>
>;

export type CreateRainRecordData = {
  rainGaugeId: string;
  date: string;
  mm: number;
  notes?: string | null;
};

export type UpdateRainRecordData = Partial<CreateRainRecordData>;

export type RainRecordFilter = {
  from?: string;
  to?: string;
  rainGaugeId?: string;
};

export abstract class RainfallRepository {
  abstract farmBelongsToOrganization(
    farmId: string,
    organizationId: string,
  ): Promise<boolean>;

  abstract listGauges(farmId: string): Promise<RainGaugeData[]>;
  abstract findGauge(id: string, farmId: string): Promise<RainGaugeData | null>;
  abstract findDefaultGauge(farmId: string): Promise<RainGaugeData | null>;
  abstract createGauge(
    farmId: string,
    data: CreateRainGaugeData,
  ): Promise<RainGaugeData>;
  abstract updateGauge(
    id: string,
    farmId: string,
    data: UpdateRainGaugeData,
  ): Promise<RainGaugeData>;
  /** Soft delete del pluviómetro y de sus registros. */
  abstract deleteGauge(id: string, farmId: string): Promise<void>;

  abstract listRecords(
    farmId: string,
    filter: RainRecordFilter,
  ): Promise<RainRecordData[]>;
  abstract findRecord(
    id: string,
    farmId: string,
  ): Promise<RainRecordData | null>;
  abstract findRecordByGaugeAndDate(
    rainGaugeId: string,
    date: string,
  ): Promise<RainRecordData | null>;
  abstract createRecord(
    farmId: string,
    data: CreateRainRecordData,
  ): Promise<RainRecordData>;
  abstract updateRecord(
    id: string,
    farmId: string,
    data: UpdateRainRecordData,
  ): Promise<RainRecordData>;
  abstract deleteRecord(id: string, farmId: string): Promise<void>;
}
