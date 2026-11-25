import type { Axis } from '../core/types.ts';

export interface ViewportWidthOptions {
  /** Widths to test, in CSS pixels. */
  values?: number[];
  /** The reference width. The page is opened at this width. */
  baseline?: number;
  /** Viewport height used for every width. */
  height?: number;
}

export function range(min: number, max: number, step: number): number[] {
  const values: number[] = [];
  for (let value = min; value <= max; value += step) values.push(value);
  return values;
}

/** "320–480px, 640px" for the tested values where something is present. */
export function summarizeNumeric(present: number[], tested: number[], unit: string): string {
  const sorted = [...new Set(tested)].sort((a, b) => a - b);
  const has = new Set(present);
  if (sorted.length > 1 && sorted.every((value) => has.has(value))) {
    return `all tested values (${sorted[0]}–${sorted.at(-1)}${unit})`;
  }

  const runs: [number, number][] = [];
  let start: number | null = null;
  let previous = 0;
  for (const value of sorted) {
    if (has.has(value)) {
      if (start === null) start = value;
      previous = value;
    } else if (start !== null) {
      runs.push([start, previous]);
      start = null;
    }
  }
  if (start !== null) runs.push([start, previous]);

  return runs.map(([a, b]) => (a === b ? `${a}${unit}` : `${a}–${b}${unit}`)).join(', ');
}

export function viewportWidthAxis(options: ViewportWidthOptions = {}): Axis<number> {
  const height = options.height ?? 900;
  return {
    id: 'viewport-width',
    baseline: options.baseline ?? 1440,
    values: options.values ?? range(320, 1440, 40),
    async apply(page, width) {
      const current = page.viewportSize();
      if (current?.width === width && current.height === height) return;
      await page.setViewportSize({ width, height });
    },
    format: (width) => `${width}px`,
    summarize: (present, tested) => summarizeNumeric(present, tested, 'px'),
  };
}

/** The default sweep: 320 to 1440px in steps of 40, baseline 1440. */
export const viewportWidth = viewportWidthAxis();
