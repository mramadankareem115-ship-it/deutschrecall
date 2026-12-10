/** Day boundaries: a "study day" runs from rolloverHour (default 4:00) to the next day's rolloverHour, in a given time zone. */

function partsIn(ts: number, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p: Record<string, number> = {};
  for (const x of fmt.formatToParts(new Date(ts))) if (x.type !== 'literal') p[x.type] = Number(x.value);
  return p as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** Offset of timeZone from UTC at instant ts, in ms. */
function tzOffset(ts: number, timeZone: string): number {
  const p = partsIn(ts, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ts / 1000) * 1000;
}

/** The UTC instant of a wall-clock time in timeZone. */
export function zonedTime(y: number, m: number, d: number, h: number, timeZone: string): number {
  const guess = Date.UTC(y, m - 1, d, h);
  let ts = guess - tzOffset(guess, timeZone);
  ts = guess - tzOffset(ts, timeZone);
  return ts;
}

export function validTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export interface DayInfo {
  /** "YYYY-MM-DD" label of the study day */
  key: string;
  /** Instant the study day started */
  start: number;
  /** Instant the next study day starts */
  end: number;
}

export function studyDay(ts: number, timeZone: string, rolloverHour = 4): DayInfo {
  const tz = validTimeZone(timeZone) ? timeZone : 'UTC';
  const p = partsIn(ts, tz);
  // Calendar date of the study day: before the rollover hour we're still on "yesterday".
  const cal = new Date(Date.UTC(p.year, p.month - 1, p.day));
  if (p.hour < rolloverHour) cal.setUTCDate(cal.getUTCDate() - 1);
  const y = cal.getUTCFullYear(), m = cal.getUTCMonth() + 1, d = cal.getUTCDate();
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return {
    key: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    start: zonedTime(y, m, d, rolloverHour, tz),
    end: zonedTime(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), rolloverHour, tz),
  };
}

/** Day key n days before the given key. */
export function shiftDayKey(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
