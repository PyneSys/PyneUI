import type { ChartCellScript } from '../messages';
import type { StartEvent } from '../records';

export interface PendingScripts {
  /** Scripts that need a legend row of their own for the spinner. */
  added: string[];
  /** Scripts whose own legend rows show the spinner in place of their values. */
  reloading: string[];
}

/**
 * The scripts a spinner in the legend stands for: those the chart does not draw
 * yet, and those that calculate again while the chart shows what they drew
 * before. One that already runs but is not drawn waits for the others: the
 * merged history goes out once every script is in.
 * @param scripts - The cell's scripts
 * @param start - The start of the stream the chart draws
 * @param withRow - The scripts that have a row in the legend
 */
export function pendingScripts(
  scripts: ChartCellScript[],
  start: Pick<StartEvent, 'scripts'>,
  withRow: ReadonlySet<string>
): PendingScripts {
  const pending: PendingScripts = { added: [], reloading: [] };
  for (const { id, state } of scripts) {
    const drawn = start.scripts?.includes(id) === true;
    if (state === 'error' || (drawn && state !== 'loading')) continue;
    pending[drawn && withRow.has(id) ? 'reloading' : 'added'].push(id);
  }
  return pending;
}
