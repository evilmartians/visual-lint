import type { Axis, Collector, Rule, State } from './types.ts';

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of items) if (!byId.has(item.id)) byId.set(item.id, item);
  return [...byId.values()];
}

/** The axes the rules ask for, with per-run overrides applied by id. */
export function resolveAxes(rules: Rule[], overrides: Axis[] = []): Axis[] {
  const overrideById = new Map(overrides.map((axis) => [axis.id, axis]));
  return uniqueById(rules.flatMap((rule) => rule.axes)).map(
    (axis) => overrideById.get(axis.id) ?? axis,
  );
}

export function resolveCollectors(rules: Rule[], extra: Collector<any>[] = []): Collector<any>[] {
  return uniqueById([...rules.flatMap((rule) => rule.collectors), ...extra]);
}

function stateId(axes: Axis[], values: Record<string, unknown>): string {
  if (axes.length === 0) return 'default';
  return axes.map((axis) => `${axis.id}=${axis.format(values[axis.id])}`).join(',');
}

/**
 * The baseline state first, then one state per non-baseline value of each
 * axis with the other axes held at baseline. Not a cross product: see
 * docs/decisions/0005-axes-and-states.md. The exception is `combined`: all
 * those states are repeated for every non-baseline value of each of these axes.
 */
export function planStates(varied: Axis[], combined: Axis[] = []): State[] {
  const axes = [...varied, ...combined];
  const baseline = Object.fromEntries(axes.map((axis) => [axis.id, axis.baseline]));
  const states: State[] = [{ id: stateId(axes, baseline), values: baseline, isBaseline: true }];
  const seen = new Set([states[0].id]);

  for (const axis of varied) {
    for (const value of axis.values) {
      const values = { ...baseline, [axis.id]: value };
      const id = stateId(axes, values);
      if (seen.has(id)) continue;
      seen.add(id);
      states.push({ id, values, isBaseline: false });
    }
  }

  const single = [...states];
  for (const axis of combined) {
    for (const value of axis.values) {
      for (const state of single) {
        const values = { ...state.values, [axis.id]: value };
        const id = stateId(axes, values);
        if (seen.has(id)) continue;
        seen.add(id);
        states.push({ id, values, isBaseline: false });
      }
    }
  }
  return states;
}
