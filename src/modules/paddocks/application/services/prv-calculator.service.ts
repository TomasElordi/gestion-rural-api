import { Injectable } from '@nestjs/common';

export enum PRVState {
  READY = 'READY',
  RESTING = 'RESTING',
  OCCUPIED = 'OCCUPIED',
  NO_HISTORY = 'NO_HISTORY',
}

export interface PRVMetrics {
  state: PRVState;
  lastGrazedAt: Date | null;
  restDays: number | null;
  currentUgmPerHa: number | null;
  activeEventId: string | null;
}

@Injectable()
export class PRVCalculatorService {
  private readonly REST_THRESHOLD_DAYS = 45;

  /**
   * Calculate PRV metrics for a paddock
   */
  calculatePRVMetrics(
    isOccupied: boolean,
    activeEventId: string | null,
    lastGrazedAt: Date | null,
    currentUgmPerHa: number | null,
  ): PRVMetrics {
    // OCCUPIED: if there's an active event
    if (isOccupied && activeEventId) {
      return {
        state: PRVState.OCCUPIED,
        lastGrazedAt,
        restDays: null,
        currentUgmPerHa,
        activeEventId,
      };
    }

    // NO_HISTORY: if no previous grazing events
    if (!lastGrazedAt) {
      return {
        state: PRVState.NO_HISTORY,
        lastGrazedAt: null,
        restDays: null,
        currentUgmPerHa: null,
        activeEventId: null,
      };
    }

    // Calculate rest days
    const restDays = this.calculateRestDays(lastGrazedAt);

    // READY: if rest days > 45
    if (restDays > this.REST_THRESHOLD_DAYS) {
      return {
        state: PRVState.READY,
        lastGrazedAt,
        restDays,
        currentUgmPerHa: null,
        activeEventId: null,
      };
    }

    // RESTING: if rest days <= 45
    return {
      state: PRVState.RESTING,
      lastGrazedAt,
      restDays,
      currentUgmPerHa: null,
      activeEventId: null,
    };
  }

  /**
   * Calculate rest days since last grazing
   */
  private calculateRestDays(lastGrazedAt: Date): number {
    const now = new Date();
    const diffMs = now.getTime() - lastGrazedAt.getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    return Math.floor(diffDays);
  }

  /**
   * Calculate current UGM per hectare
   */
  calculateCurrentUgmPerHa(ugmSnapshot: number, areaHa: number): number {
    if (areaHa <= 0) {
      throw new Error('Area must be greater than 0');
    }
    return ugmSnapshot / areaHa;
  }

  /**
   * Calculate grazing duration in hours and days
   */
  calculateDuration(
    startAt: Date,
    endAt: Date,
  ): { durationHours: number; durationDays: number } {
    const diffMs = endAt.getTime() - startAt.getTime();
    const durationHours = diffMs / (1000 * 60 * 60);
    const durationDays = durationHours / 24;

    return {
      durationHours: Math.round(durationHours * 100) / 100, // 2 decimals
      durationDays: Math.round(durationDays * 100) / 100, // 2 decimals
    };
  }
}
