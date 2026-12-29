import type { ChartCellScript } from '../messages';
import type { StartEvent } from '../records';

/**
 * The scripts the chart does not draw yet. One that already runs waits for the
 * others: the merged history goes out once every script is in.
 * @param scripts - The cell's scripts
 * @param start - The start of the stream the chart draws
 */
export function pendingScripts(scripts: ChartCellScript[], start: Pick<StartEvent, 'scripts'>): string[] {
  return scripts
    .filter((script) => script.state !== 'error' && !start.scripts?.includes(script.id))
    .map((script) => script.id);
}
