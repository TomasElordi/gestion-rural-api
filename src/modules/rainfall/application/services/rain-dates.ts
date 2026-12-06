/**
 * Fechas de calendario como "YYYY-MM-DD". Las lluvias se registran por día,
 * sin hora, así que todo el cálculo se hace sobre fechas de calendario.
 */
export const APP_TIMEZONE = 'America/Argentina/Buenos_Aires';

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Día de hoy en la zona horaria dada (por defecto, Argentina). */
export function todayIn(timeZone: string = APP_TIMEZONE, now = new Date()) {
  // en-CA formatea como YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

const toUtc = (date: string) => new Date(`${date}T00:00:00.000Z`);
const fromUtc = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

/** Días entre dos fechas (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86_400_000);
}

/** Primer día del mes que está `monthsBack` meses antes del de `date`. */
export function startOfMonth(date: string, monthsBack = 0): string {
  const d = toUtc(date);
  const first = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - monthsBack, 1),
  );
  return fromUtc(first);
}

export function startOfYear(date: string): string {
  return `${date.slice(0, 4)}-01-01`;
}

/** La campaña ganadera va del 1 de julio al 30 de junio. */
export function startOfCampaign(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return `${month >= 7 ? year : year - 1}-07-01`;
}

export function isValidDate(date: string): boolean {
  if (!DATE_REGEX.test(date)) return false;
  const d = toUtc(date);
  return !Number.isNaN(d.getTime()) && fromUtc(d) === date;
}
