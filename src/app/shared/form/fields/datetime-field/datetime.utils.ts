/** Calendar and clock fields, independent of the browser's local time zone. */
export interface WallMinute { year: number; month: number; day: number; hour: number; minute: number; }

function utcMinute(value: WallMinute): number {
  const date = new Date(0);
  date.setUTCFullYear(value.year, value.month - 1, value.day);
  date.setUTCHours(value.hour, value.minute, 0, 0);
  return date.getTime();
}

/** Read an existing instant in an explicit IANA zone. No date-only parsing. */
export function wallMinuteAt(instant: string | Date, timeZone: string): WallMinute {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(instant));
  const part = (type: string): number => Number(parts.find(item => item.type === type)?.value);
  return { year: part('year'), month: part('month'), day: part('day'), hour: part('hour'), minute: part('minute') };
}

/**
 * Resolve a local wall minute to ISO UTC. Reject spring-forward gaps, choose the
 * earlier occurrence in a fall-back overlap, and retain an unchanged existing instant.
 */
export function wallMinuteToIso(value: WallMinute, timeZone: string, previous?: string | null): string {
  const target = utcMinute(value);
  if (!Number.isFinite(target) || !Object.values(value).every(Number.isInteger)) throw new Error('Fecha u hora no válida.');
  const same = (instant: string | Date): boolean => utcMinute(wallMinuteAt(instant, timeZone)) === target &&
    Object.entries(value).every(([key, number]) => wallMinuteAt(instant, timeZone)[key as keyof WallMinute] === number);
  if (previous && Number.isFinite(Date.parse(previous)) && same(previous)) return previous;
  // Sample both sides of a possible offset change, then verify the exact wall time.
  const offsets = new Set<number>();
  for (const hours of [-36, -24, -12, 0, 12, 24, 36]) {
    const sample = target + hours * 3600000;
    offsets.add(utcMinute(wallMinuteAt(new Date(sample), timeZone)) - sample);
  }
  const candidates = [...offsets].map(offset => target - offset)
    .filter(candidate => same(new Date(candidate))).sort((a, b) => a - b);
  const first = candidates[0];
  if (first === undefined) throw new Error('La hora seleccionada no existe en esa zona horaria. Elige otra hora.');
  return new Date(first).toISOString();
}

/** Material's native adapter uses a local Date for the calendar day, not an instant. */
export function calendarDate(value: WallMinute): Date {
  const date = new Date(0);
  date.setFullYear(value.year, value.month - 1, value.day);
  date.setHours(12, 0, 0, 0);
  return date;
}

/** Accept nullable, explicitly offset timestamps; preserve their exact original representation. */
export function nullableIsoInstant(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/i.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new Error('Selecciona una fecha y hora válidas.');
  }
  return value;
}
