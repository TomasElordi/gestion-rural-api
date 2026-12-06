import { FarmLocation } from './weather.types';

export abstract class FarmLocationRepository {
  /**
   * undefined: el campo no existe o no es de la organización.
   * null: existe pero no tiene centro ni potreros dibujados.
   */
  abstract getFarmLocation(
    farmId: string,
    organizationId: string,
  ): Promise<FarmLocation | null | undefined>;
}
