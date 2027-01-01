/**
 * The dashboard page: a dashboard's charts, laid out in nested horizontal /
 * vertical splits. Each chart is an iframe of the chart page, which the host
 * loads and connects (`DashboardOptions.connectCell`); the cells are positioned
 * absolutely from the layout, so a layout change moves and resizes the iframes
 * without reloading them (moving an iframe in the DOM would). A maximized chart
 * fills the whole area over the others, which stay loaded and keep their size
 * behind it. A chart dragged by its grip (or its toolbar's empty middle) shows
 * where it would land, and moves there on release.
 */
import type { Host } from '../host';
import type { ChartInMessage, ChartLink, ChartOutMessage } from '../chart/messages';
import { moveInLayout, type DropSide, type LayoutNode, type SplitDirection } from './layout';
import {
  DASHBOARD_PROTOCOL,
  type DashboardInMessage,
  type DashboardOutMessage,
  type DashboardView,
  type DashboardViewChart,
} from './messages';
import { installDashboardStyle } from './style';

/** The host's side of one cell's chart page. */
export interface CellPort {
  /** Sends a message to the chart page. */
  post(message: ChartInMessage): void;
  /** Stops listening to the chart page. */
  dispose(): void;
}

export interface DashboardOptions {
  /**
   * Loads the chart page into a new cell's iframe and connects to it. Only the
   * messages the iframe's own window posts may reach `onMessage`.
   * @param frame - The cell's iframe, already in the page
   * @param key - The cell's chart key
   * @param onMessage - Takes the chart page's messages
   */
  connectCell(frame: HTMLIFrameElement, key: string, onMessage: (message: ChartOutMessage) => void): CellPort;
  /** The empty dashboard's button and the line under it. */
  addLabel?: string;
  addHint?: string;
  /** The heading over a dashboard that cannot be shown, and the button under its error. */
  errorTitle?: string;
  errorAction?: string;
}

export interface DashboardHandle {
  destroy(): void;
}

/** Splitter thickness in pixels. */
const SPLITTER_PX = 4;
/** Within this many pixels of the dashboard's edge a chart lands beside the whole layout. */
const EDGE_DROP_PX = 16;
/** A drop at least this far into a cell (a share of its width / height) from
 * every edge trades places with the cell's chart. */
const SWAP_INSET = 0.3;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SplitterSpec {
  path: number[];
  /** The splitter sits after child `index`. */
  index: number;
  direction: SplitDirection;
  /** The split's own rectangle. */
  rect: Rect;
  sizes: number[];
}

interface Cell {
  root: HTMLDivElement;
  frame: HTMLIFrameElement;
  overlay: HTMLDivElement;
  port: CellPort;
}

interface Drop {
  target: string | undefined;
  side: DropSide;
  /** Where the chart would land. */
  rect: Rect;
}

interface MoveDrag {
  key: string;
  layout: LayoutNode;
  leaves: Map<string, Rect>;
}

function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function geometry(
  node: LayoutNode,
  rect: Rect,
  path: number[],
  leaves: Map<string, Rect>,
  splitters: SplitterSpec[]
): void {
  if (typeof node === 'string') {
    leaves.set(node, rect);
    return;
  }
  let offset = 0;
  node.children.forEach((child, i) => {
    const share = node.sizes[i];
    const childRect = node.split === 'horizontal'
      ? { x: rect.x + offset * rect.w, y: rect.y, w: share * rect.w, h: rect.h }
      : { x: rect.x, y: rect.y + offset * rect.h, w: rect.w, h: share * rect.h };
    geometry(child, childRect, [...path, i], leaves, splitters);
    offset += share;
    if (i < node.children.length - 1) {
      splitters.push({ path, index: i, direction: node.split, rect, sizes: node.sizes });
    }
  });
}

function leavesOf(layout: LayoutNode): Map<string, Rect> {
  const leaves = new Map<string, Rect>();
  geometry(layout, { x: 0, y: 0, w: 1, h: 1 }, [], leaves, []);
  return leaves;
}

function pct(v: number): string {
  return `${(v * 100).toFixed(4)}%`;
}

/** Place a cell in its rectangle, leaving half a splitter on every inner edge. */
function place(node: HTMLElement, r: Rect): void {
  const half = SPLITTER_PX / 2;
  const left = r.x > 0 ? half : 0;
  const top = r.y > 0 ? half : 0;
  const right = r.x + r.w < 0.9999 ? half : 0;
  const bottom = r.y + r.h < 0.9999 ? half : 0;
  node.style.left = `calc(${pct(r.x)} + ${left}px)`;
  node.style.top = `calc(${pct(r.y)} + ${top}px)`;
  node.style.width = `calc(${pct(r.w)} - ${left + right}px)`;
  node.style.height = `calc(${pct(r.h)} - ${top + bottom}px)`;
}

function withSizes(node: LayoutNode, path: number[], sizes: number[]): LayoutNode {
  if (typeof node === 'string') return node;
  if (path.length === 0) return { ...node, sizes };
  const children = [...node.children];
  children[path[0]] = withSizes(children[path[0]], path.slice(1), sizes);
  return { ...node, children };
}

type Side = 'left' | 'right' | 'top' | 'bottom';

function nearestSide(distances: Record<Side, number>): { side: Side; distance: number } {
  let best: { side: Side; distance: number } = { side: 'left', distance: Infinity };
  for (const side of ['left', 'right', 'top', 'bottom'] as const) {
    if (distances[side] < best.distance) best = { side, distance: distances[side] };
  }
  return best;
}

/**
 * Mounts the dashboard page into `container`, which it fills. The page posts
 * `ready` once it listens; the host answers with the `view`.
 * @param container - The element the page fills
 * @param host - The channel to the dashboard's host
 * @param options - How a cell's chart page is loaded, and the page's labels
 */
export function mountDashboard(
  container: HTMLElement,
  host: Host<DashboardOutMessage, DashboardInMessage>,
  options: DashboardOptions
): DashboardHandle {
  const doc = container.ownerDocument;
  const win = doc.defaultView ?? window;
  installDashboardStyle(doc);

  const root = el(doc, 'div', 'pyne-dashboard');
  const areaEl = el(doc, 'div', 'pd-area');
  const emptyEl = el(doc, 'div', 'pd-placeholder');
  const addButton = el(doc, 'button', 'pd-primary', options.addLabel ?? 'Add chart');
  emptyEl.append(addButton, el(doc, 'p', undefined, options.addHint ?? 'Pick a live symbol to start.'));
  emptyEl.hidden = true;
  const errorEl = el(doc, 'div', 'pd-placeholder');
  const errorMessage = el(doc, 'div', 'pd-error-message');
  errorEl.append(el(doc, 'h2', undefined, options.errorTitle ?? 'This dashboard cannot be shown'), errorMessage);
  if (options.errorAction) {
    const action = el(doc, 'button', 'pd-primary', options.errorAction);
    action.addEventListener('click', () => host.post({ type: 'errorAction' }));
    errorEl.append(action);
  }
  errorEl.hidden = true;
  const dropEl = el(doc, 'div', 'pd-drop');
  dropEl.hidden = true;
  areaEl.append(emptyEl, errorEl, dropEl);
  root.append(areaEl);
  container.append(root);
  addButton.addEventListener('click', () => host.post({ type: 'addChart' }));

  const cells = new Map<string, Cell>();
  let view: DashboardView | undefined;
  /** The chart filling the whole area, if one does. */
  let maximized: string | undefined;
  /** Where the linked charts are, for a chart that loads later. */
  let linkedView: ChartLink | undefined;
  let moving: MoveDrag | undefined;
  /** Ends a splitter drag in progress. */
  let stopDrag: (() => void) | undefined;

  // --- Splitter drag ---------------------------------------------------------

  function startDrag(spec: SplitterSpec, event: PointerEvent): void {
    event.preventDefault();
    const area = areaEl.getBoundingClientRect();
    const horizontal = spec.direction === 'horizontal';
    const span = horizontal ? spec.rect.w * area.width : spec.rect.h * area.height;
    const origin = horizontal ? event.clientX : event.clientY;
    const start = [...spec.sizes];
    const pair = start[spec.index] + start[spec.index + 1];
    const min = Math.min(0.1, pair / 2);
    let sizes = start;
    // The page re-renders its splitters on every move, so the drag is followed
    // on the window, not on the handle (the iframes take no pointer meanwhile)
    root.classList.add('dragging', horizontal ? 'drag-x' : 'drag-y');
    const move = (e: PointerEvent): void => {
      const delta = ((horizontal ? e.clientX : e.clientY) - origin) / span;
      const first = Math.min(Math.max(start[spec.index] + delta, min), pair - min);
      sizes = [...start];
      sizes[spec.index] = first;
      sizes[spec.index + 1] = pair - first;
      if (view?.layout) render(withSizes(view.layout, spec.path, sizes));
    };
    const release = (): void => {
      win.removeEventListener('pointermove', move);
      win.removeEventListener('pointerup', up);
      win.removeEventListener('pointercancel', up);
      root.classList.remove('dragging', 'drag-x', 'drag-y');
      stopDrag = undefined;
    };
    const up = (): void => {
      release();
      if (view?.layout) view = { ...view, layout: withSizes(view.layout, spec.path, sizes) };
      host.post({ type: 'resize', path: spec.path, sizes });
    };
    win.addEventListener('pointermove', move);
    win.addEventListener('pointerup', up);
    win.addEventListener('pointercancel', up);
    stopDrag = release;
  }

  // --- Moving a chart --------------------------------------------------------

  /** The drop at a point of the page; none off the area, over the dragged chart,
   * or where the layout would not change. */
  function dropAt(drag: MoveDrag, clientX: number, clientY: number): Drop | undefined {
    const area = areaEl.getBoundingClientRect();
    const ax = clientX - area.left;
    const ay = clientY - area.top;
    if (ax < 0 || ay < 0 || ax > area.width || ay > area.height) return undefined;
    let target: string | undefined;
    let side: DropSide | undefined;
    const outer = nearestSide({ left: ax, right: area.width - ax, top: ay, bottom: area.height - ay });
    if (outer.distance < EDGE_DROP_PX) {
      side = outer.side;
    } else {
      const nx = ax / area.width;
      const ny = ay / area.height;
      for (const [key, r] of drag.leaves) {
        if (nx < r.x || nx > r.x + r.w || ny < r.y || ny > r.y + r.h) continue;
        if (key === drag.key) return undefined;
        const fx = (nx - r.x) / r.w;
        const fy = (ny - r.y) / r.h;
        const inner = nearestSide({ left: fx, right: 1 - fx, top: fy, bottom: 1 - fy });
        target = key;
        side = inner.distance >= SWAP_INSET ? 'swap' : inner.side;
        break;
      }
    }
    if (side === undefined) return undefined;
    const next = moveInLayout(drag.layout, drag.key, target, side);
    if (next === undefined || JSON.stringify(next) === JSON.stringify(drag.layout)) return undefined;
    const rect = leavesOf(next).get(drag.key);
    return rect ? { target, side, rect } : undefined;
  }

  function showDrop(drop: Drop | undefined): void {
    dropEl.hidden = drop === undefined;
    if (drop) place(dropEl, drop.rect);
  }

  function endMove(): void {
    if (moving) cells.get(moving.key)?.root.classList.remove('moving');
    moving = undefined;
    root.classList.remove('moving-chart');
    showDrop(undefined);
  }

  /** A chart's drag began, went on or ended (frame coordinates). */
  function onMoveAction(key: string, phase: 'start' | 'move' | 'end' | 'cancel', x: number, y: number): void {
    const cell = cells.get(key);
    if (phase === 'start') {
      endMove();
      if (!cell || maximized !== undefined || view?.error !== undefined || view?.layout === undefined) return;
      moving = { key, layout: view.layout, leaves: leavesOf(view.layout) };
      cell.root.classList.add('moving');
      root.classList.add('moving-chart');
      return;
    }
    const drag = moving;
    if (!drag || drag.key !== key || !cell) return;
    const frame = cell.frame.getBoundingClientRect();
    const drop = phase === 'cancel' ? undefined : dropAt(drag, frame.left + x, frame.top + y);
    if (phase === 'move') {
      showDrop(drop);
      return;
    }
    endMove();
    if (drop) {
      // Show the move at once; the host's view confirms it
      if (view) view = { ...view, layout: moveInLayout(drag.layout, key, drop.target, drop.side) };
      render(view?.layout);
      host.post({ type: 'moveChart', key, target: drop.target, side: drop.side });
    }
  }

  // --- Cells -----------------------------------------------------------------

  function onFrameMessage(key: string, message: ChartOutMessage): void {
    if (!cells.has(key)) return;
    // Maximizing is the page's own layout: the host never hears of it
    if (message.type === 'cell' && message.action.kind === 'toggleMaximize') {
      setMaximized(maximized === key ? undefined : key);
      return;
    }
    if (message.type === 'cell' && message.action.kind === 'move') {
      const { phase, x, y } = message.action;
      onMoveAction(key, phase, x, y);
      return;
    }
    if (message.type === 'link') {
      passLink(message.link, key);
      if (view?.windows) host.post({ type: 'link', link: message.link });
      return;
    }
    host.post({ type: 'frame', key, message });
    // A reloaded frame starts in its cell
    if (message.type === 'ready' && key === maximized) postToFrame(key, { type: 'maximized', maximized: true });
    if (message.type === 'ready' && linkedView) postToFrame(key, { type: 'link', link: linkedView });
  }

  /** Tell the charts what one of them, or one in another window, tells them. Those behind a
   * maximized chart hear of it when they are in sight again. */
  function passLink(link: ChartLink, from?: string): void {
    if (link.kind === 'view') linkedView = { ...link, reveal: undefined };
    for (const key of cells.keys()) {
      if (key !== from && (maximized === undefined || key === maximized)) postToFrame(key, { type: 'link', link });
    }
  }

  function createCell(key: string): Cell {
    const cellRoot = el(doc, 'div', 'pd-cell');
    const frame = el(doc, 'iframe', 'pd-frame');
    frame.title = key;
    const overlay = el(doc, 'div', 'pd-overlay');
    overlay.hidden = true;
    cellRoot.append(frame, overlay);
    areaEl.insertBefore(cellRoot, dropEl);
    const port = options.connectCell(frame, key, (message) => onFrameMessage(key, message));
    const cell = { root: cellRoot, frame, overlay, port };
    cells.set(key, cell);
    return cell;
  }

  function removeCell(key: string, cell: Cell): void {
    cell.port.dispose();
    cell.root.remove();
    cells.delete(key);
  }

  /** A stopped chart covers its chart (below the toolbar, which can still
   * change the symbol or remove the chart) with the reason and a Retry; a
   * chart whose history downloads shows how far it got over the empty chart, and
   * one that only waits a spinner. */
  function renderOverlay(key: string, cell: Cell, chart: DashboardViewChart): void {
    if (chart.state === 'loading' && chart.progress !== undefined) {
      renderProgress(cell, chart.progress, chart.message ?? 'Loading', chart.detail);
      return;
    }
    if (chart.empty && (chart.state === 'starting' || chart.state === 'loading')) {
      renderSpinner(cell, chart.message ?? (chart.state === 'starting' ? 'Starting' : 'Loading'));
      return;
    }
    cell.overlay.replaceChildren();
    cell.overlay.classList.remove('loading');
    cell.overlay.removeAttribute('role');
    cell.overlay.hidden = chart.state !== 'error';
    if (chart.state !== 'error') return;
    const retry = el(doc, 'button', 'pd-primary', 'Retry');
    retry.addEventListener('click', () => host.post({ type: 'restartChart', key }));
    cell.overlay.append(el(doc, 'div', 'pd-overlay-message', chart.message ?? 'The chart stopped.'), retry);
  }

  /** A spinner over the empty chart, updated in place so it turns evenly. */
  function renderSpinner({ overlay }: Cell, label: string): void {
    let text = overlay.querySelector<HTMLDivElement>('.pd-spinner-label');
    if (!text) {
      const spinner = el(doc, 'div', 'pd-spinner');
      spinner.setAttribute('aria-hidden', 'true');
      text = el(doc, 'div', 'pd-spinner-label');
      overlay.replaceChildren(spinner, text);
      overlay.classList.add('loading');
      overlay.setAttribute('role', 'status');
    }
    if (text.textContent !== label) text.textContent = label;
    overlay.hidden = false;
  }

  /** The download's progress, updated in place so the bar moves smoothly. */
  function renderProgress(cell: Cell, progress: number, label: string, detail: string | undefined): void {
    const { overlay } = cell;
    let box = overlay.querySelector<HTMLDivElement>('.pd-loading');
    if (!box) {
      overlay.replaceChildren();
      box = el(doc, 'div', 'pd-loading');
      const bar = el(doc, 'div', 'pd-progress');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.append(el(doc, 'div', 'pd-progress-fill'));
      box.append(el(doc, 'div', 'pd-loading-label'), bar, el(doc, 'div', 'pd-loading-detail'));
      overlay.append(box);
      overlay.classList.add('loading');
      overlay.setAttribute('role', 'status');
    }
    const percent = Math.round(Math.min(Math.max(progress, 0), 1) * 100);
    const part = (name: string) => box.querySelector<HTMLDivElement>(`.${name}`)!;
    part('pd-loading-label').textContent = label;
    const bar = part('pd-progress');
    bar.setAttribute('aria-valuenow', String(percent));
    bar.setAttribute('aria-label', label);
    part('pd-progress-fill').style.width = `${percent}%`;
    const detailEl = part('pd-loading-detail');
    detailEl.textContent = detail ?? '';
    detailEl.hidden = !detail;
    overlay.hidden = false;
  }

  function postToFrame(key: string, message: ChartInMessage): void {
    cells.get(key)?.port.post(message);
  }

  /** Fill the area with `key`'s chart, or (undefined) go back to the layout. */
  function setMaximized(key: string | undefined): void {
    if (key === maximized) return;
    const previous = maximized;
    maximized = key;
    if (previous !== undefined) postToFrame(previous, { type: 'maximized', maximized: false });
    if (key !== undefined) postToFrame(key, { type: 'maximized', maximized: true });
    render(view?.error === undefined ? view?.layout : undefined);
    if (previous !== undefined && linkedView) {
      for (const other of cells.keys()) {
        if (other !== previous) postToFrame(other, { type: 'link', link: linkedView });
      }
    }
  }

  function render(layout: LayoutNode | undefined): void {
    const leaves = new Map<string, Rect>();
    const splitters: SplitterSpec[] = [];
    if (layout !== undefined) geometry(layout, { x: 0, y: 0, w: 1, h: 1 }, [], leaves, splitters);
    for (const [key, cell] of [...cells]) {
      if (!leaves.has(key)) removeCell(key, cell);
    }
    // The layout changed under a drag (an edit elsewhere, a chart removed): its drops are stale
    if (moving && JSON.stringify(layout) !== JSON.stringify(moving.layout)) endMove();
    if (maximized !== undefined && !leaves.has(maximized)) maximized = undefined;
    root.classList.toggle('has-maximized', maximized !== undefined);
    for (const [key, rect] of leaves) {
      const cell = cells.get(key) ?? createCell(key);
      place(cell.root, key === maximized ? { x: 0, y: 0, w: 1, h: 1 } : rect);
      cell.root.classList.toggle('behind', maximized !== undefined && key !== maximized);
    }
    for (const old of Array.from(areaEl.querySelectorAll(':scope > .pd-splitter'))) old.remove();
    for (const spec of splitters) {
      const handle = el(doc, 'div', `pd-splitter ${spec.direction}`);
      const before = spec.sizes.slice(0, spec.index + 1).reduce((a, b) => a + b, 0);
      const r = spec.rect;
      if (spec.direction === 'horizontal') {
        handle.style.left = `calc(${pct(r.x + before * r.w)} - ${SPLITTER_PX / 2}px)`;
        handle.style.top = pct(r.y);
        handle.style.width = `${SPLITTER_PX}px`;
        handle.style.height = pct(r.h);
      } else {
        handle.style.top = `calc(${pct(r.y + before * r.h)} - ${SPLITTER_PX / 2}px)`;
        handle.style.left = pct(r.x);
        handle.style.height = `${SPLITTER_PX}px`;
        handle.style.width = pct(r.w);
      }
      handle.addEventListener('pointerdown', (event) => startDrag(spec, event));
      areaEl.appendChild(handle);
    }
  }

  function showView(next: DashboardView): void {
    view = next;
    errorEl.hidden = next.error === undefined;
    errorMessage.textContent = next.error ?? '';
    emptyEl.hidden = next.error !== undefined || next.layout !== undefined;
    render(next.error === undefined ? next.layout : undefined);
    for (const [key, chart] of Object.entries(next.charts)) {
      const cell = cells.get(key);
      if (cell) renderOverlay(key, cell, chart);
    }
  }

  const unlisten = host.onMessage((message) => {
    switch (message?.type) {
      case 'view':
        showView(message.view);
        break;
      case 'chart':
        postToFrame(message.key, message.message);
        break;
      case 'link':
        passLink(message.link);
        break;
    }
  });

  host.post({ type: 'ready', protocol: DASHBOARD_PROTOCOL });

  return {
    destroy(): void {
      unlisten();
      stopDrag?.();
      for (const [key, cell] of [...cells]) removeCell(key, cell);
      root.remove();
    },
  };
}
