import { Injectable } from '@nestjs/common';

import {
  addDays,
  daysBetween,
  startOfCampaign,
  startOfMonth,
  startOfYear,
} from './rain-dates';

export type RainSummaryInput = {
  date: string;
  mm: number;
  rainGaugeId: string;
};

export type RainSummary = {
  today: string;
  last7DaysMm: number;
  last30DaysMm: number;
  monthToDateMm: number;
  yearToDateMm: number;
  campaignStart: string;
  campaignToDateMm: number;
  lastRain: { date: string; mm: number } | null;
  daysSinceLastRain: number | null;
  /** Últimos 12 meses (incluye el actual), del más viejo al más nuevo. */
  monthly: { month: string; mm: number }[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;

@Injectable()
export class RainSummaryService {
  /** Desde qué día hacen falta registros para armar el resumen. */
  rangeStart(today: string): string {
    return [
      startOfCampaign(today),
      startOfYear(today),
      startOfMonth(today, 11),
    ].sort()[0];
  }

  /**
   * Arma los totales del campo. Si el mismo día hay registros en varios
   * pluviómetros, ese día cuenta el promedio entre ellos (no la suma).
   */
  summarize(records: RainSummaryInput[], today: string): RainSummary {
    const byDay = new Map<string, number[]>();
    for (const r of records) {
      if (r.date > today) continue;
      const list = byDay.get(r.date) ?? [];
      list.push(r.mm);
      byDay.set(r.date, list);
    }

    const daily = new Map<string, number>();
    for (const [date, values] of byDay) {
      daily.set(date, values.reduce((a, b) => a + b, 0) / values.length);
    }

    const sumFrom = (from: string) => {
      let total = 0;
      for (const [date, mm] of daily) {
        if (date >= from && date <= today) total += mm;
      }
      return round1(total);
    };

    const rainyDays = [...daily.entries()]
      .filter(([, mm]) => mm > 0)
      .sort(([a], [b]) => (a < b ? 1 : -1));
    const last = rainyDays[0];

    const monthly: { month: string; mm: number }[] = [];
    for (let back = 11; back >= 0; back--) {
      const month = startOfMonth(today, back).slice(0, 7);
      let total = 0;
      for (const [date, mm] of daily) {
        if (date.startsWith(month)) total += mm;
      }
      monthly.push({ month, mm: round1(total) });
    }

    const campaignStart = startOfCampaign(today);

    return {
      today,
      last7DaysMm: sumFrom(addDays(today, -6)),
      last30DaysMm: sumFrom(addDays(today, -29)),
      monthToDateMm: sumFrom(startOfMonth(today)),
      yearToDateMm: sumFrom(startOfYear(today)),
      campaignStart,
      campaignToDateMm: sumFrom(campaignStart),
      lastRain: last ? { date: last[0], mm: round1(last[1]) } : null,
      daysSinceLastRain: last ? daysBetween(last[0], today) : null,
      monthly,
    };
  }
}
