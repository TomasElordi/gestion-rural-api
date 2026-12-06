import type {
  ForageSettings,
  HerdInput,
  PaddockForageInput,
} from '../../application/services/forage-balance.calculator';

export type MeasurementMethod = 'height' | 'kg_dm';

export type PastureMeasurementData = {
  id: string;
  farmId: string;
  paddockId: string;
  paddockName: string;
  /** Día de la medición, YYYY-MM-DD. */
  measuredAt: string;
  method: MeasurementMethod;
  heightCm: number | null;
  kgDmPerHa: number;
  photoUrl: string | null;
  notes: string | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Lo que se guarda: kg MS/ha ya resuelto (calculado si vino la altura). */
export type SaveMeasurementData = {
  paddockId: string;
  measuredAt: string;
  method: MeasurementMethod;
  heightCm: number | null;
  kgDmPerHa: number;
  notes?: string | null;
};

export type MeasurementFilter = {
  paddockId?: string;
  from?: string;
  to?: string;
};

export type PaddockRef = {
  id: string;
  name: string;
  areaHa: number | null;
};

export type BalanceInputs = {
  paddocks: PaddockForageInput[];
  herds: HerdInput[];
};

export abstract class ForageRepository {
  abstract farmBelongsToOrganization(
    farmId: string,
    organizationId: string,
  ): Promise<boolean>;

  abstract getSettings(farmId: string): Promise<ForageSettings>;
  abstract updateSettings(
    farmId: string,
    data: Partial<ForageSettings>,
  ): Promise<ForageSettings>;

  abstract findPaddocks(farmId: string, ids: string[]): Promise<PaddockRef[]>;

  abstract listMeasurements(
    farmId: string,
    filter: MeasurementFilter,
  ): Promise<PastureMeasurementData[]>;
  abstract findMeasurement(
    id: string,
    farmId: string,
  ): Promise<PastureMeasurementData | null>;
  abstract findMeasurementByPaddockAndDate(
    paddockId: string,
    measuredAt: string,
  ): Promise<PastureMeasurementData | null>;
  abstract createMeasurement(
    farmId: string,
    createdById: string,
    data: SaveMeasurementData,
  ): Promise<PastureMeasurementData>;
  /**
   * Guarda varias mediciones en una transacción. Si un potrero ya tiene una
   * medición ese día, la reemplaza (así se puede repetir una recorrida).
   */
  abstract upsertMeasurements(
    farmId: string,
    createdById: string,
    data: SaveMeasurementData[],
  ): Promise<PastureMeasurementData[]>;
  abstract updateMeasurement(
    id: string,
    farmId: string,
    data: SaveMeasurementData,
  ): Promise<PastureMeasurementData>;
  abstract deleteMeasurement(id: string, farmId: string): Promise<void>;

  /** Potreros activos, última medición, pastoreos y rodeos del campo. */
  abstract loadBalanceInputs(farmId: string): Promise<BalanceInputs>;
}
