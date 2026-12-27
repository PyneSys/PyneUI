/**
 * How the time of a bar is written.
 *
 * A bar of a day or longer is named by its trading day, as on TradingView, not by the moment it
 * opened: a forex day opens at 17:00 New York the evening before, so Monday's bar opens on Sunday.
 */

const HALF_DAY_MS = 12 * 3_600_000;

/** Whether the bars of a timeframe in TradingView's format (`1D`, `W`, `3M`) last a day or longer. */
export function isDayPeriod(period: unknown): boolean {
  return /^\d*[DWM]$/i.test(String(period ?? ''));
}

/**
 * A moment on the calendar date of the trading day that opens at `timestamp`. A session that opens
 * at noon or later belongs to the next day, an earlier one to its own: the rule PyneCore reads
 * session opens by, which holds for every overnight market (17:00 and 18:00 New York, 17:00
 * Chicago) and every daytime one.
 */
export function tradingDayMoment(timestamp: number, format: Intl.DateTimeFormat): number {
  const hour = format.formatToParts(timestamp).find((part) => part.type === 'hour')?.value;
  // A 12-hour clock would need its AM/PM; the chart's formats and the ones here have 24 hours
  return Number(hour) % 24 >= 12 ? timestamp + HALF_DAY_MS : timestamp;
}

/**
 * The time of a bar in the symbol's timezone: `YYYY-MM-DD HH:mm` (seconds only when the bar has
 * them), and the date alone for bars of a day or longer. An unknown zone falls back to UTC.
 */
export function createBarTimeFormatter(timeZone: unknown, period: unknown): (timestamp: number) => string {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  };
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone: typeof timeZone === 'string' && timeZone ? timeZone : 'UTC' });
  } catch {
    formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' });
  }
  const day = isDayPeriod(period);
  return (timestamp) => {
    const parts = formatter.formatToParts(day ? tradingDayMoment(timestamp, formatter) : timestamp);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const date = `${get('year')}-${get('month')}-${get('day')}`;
    if (day) return date;
    const seconds = get('second');
    return `${date} ${get('hour')}:${get('minute')}${seconds && seconds !== '00' ? `:${seconds}` : ''}`;
  };
}
