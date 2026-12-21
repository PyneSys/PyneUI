import type { ColorDeltaRow, ColorEnc } from './records';

/**
 * The color deltas of a chart that dropped its oldest bars: the deltas of the dropped bars fold
 * into one row at the first bar kept (later values win, and that bar's own
 * delta wins over them all), so every channel still carries its color forward.
 */
export function foldColorRows(rows: readonly ColorDeltaRow[], firstTs: number): ColorDeltaRow[] {
  const folded: Record<string, ColorEnc> = {};
  let dropped = false;
  let rest = 0;
  while (rest < rows.length && rows[rest][0] < firstTs) {
    Object.assign(folded, rows[rest][1]);
    dropped = true;
    rest++;
  }
  if (!dropped) return rows.slice();
  const out: ColorDeltaRow[] = [];
  if (rest < rows.length && rows[rest][0] === firstTs) {
    out.push([firstTs, { ...folded, ...rows[rest][1] }]);
    rest++;
  } else {
    out.push([firstTs, folded]);
  }
  for (; rest < rows.length; rest++) out.push(rows[rest]);
  return out;
}
