import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { aggregate } from './aggregate.ts';
import { group, ungrouped } from './group.ts';
import { planStates, resolveAxes, resolveCollectors } from './plan.ts';
import { confidenceRank } from './types.ts';
import type {
  Axis,
  Collector,
  Confidence,
  Finding,
  Observation,
  Rule,
  RunResult,
  Source,
  State,
  Target,
  TargetResult,
} from './types.ts';

export interface RunOptions {
  source: Source;
  rules: Rule[];
  /** Replace an axis the rules use, matched by id, e.g. to test other widths. */
  axes?: Axis[];
  /** Extra collectors, typically those a reporter needs. */
  collectors?: Collector<any>[];
  /** Issues below this level are dropped. Default: "high". */
  minConfidence?: Confidence;
  /** Merge issues that share a root cause. Default: true. */
  group?: boolean;
  /** Reuse a browser. Otherwise one is launched and closed. */
  browser?: Browser;
}

export async function run(options: RunOptions): Promise<RunResult> {
  const { source, rules } = options;
  const minConfidence = options.minConfidence ?? 'high';
  const axes = resolveAxes(rules, options.axes);
  const collectors = resolveCollectors(rules, options.collectors);
  const states = planStates(axes);

  const browser = options.browser ?? (await chromium.launch());
  try {
    const targets: TargetResult[] = [];
    for (const target of await source.targets()) {
      const result = await runTarget(browser, target, rules, axes, collectors, states);
      result.issues = result.issues.filter(
        (issue) => confidenceRank(issue.confidence) >= confidenceRank(minConfidence),
      );
      result.groups =
        options.group === false
          ? ungrouped(result.issues)
          : group(result.issues, axes, states, rules.map((rule) => rule.id));
      targets.push(result);
    }
    return {
      rules: rules.map(({ id, description, hint }) => ({ id, description, hint })),
      axes: axes.map(({ id }) => ({ id })),
      states,
      minConfidence,
      targets,
    };
  } finally {
    if (!options.browser) await browser.close();
  }
}

async function runTarget(
  browser: Browser,
  target: Target,
  rules: Rule[],
  axes: Axis[],
  collectors: Collector<any>[],
  states: State[],
): Promise<TargetResult> {
  const context = await browser.newContext({ deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();

    // Open in the baseline state, then move the same page through the others.
    await applyState(page, axes, states[0]);
    const warnings: string[] = [];
    await target.open(page, { warn: (message) => warnings.push(message) });

    const observations: Observation[] = [];
    for (const state of states) {
      await applyState(page, axes, state);
      await settle(page);
      const data: Record<string, unknown> = {};
      for (const collector of collectors) data[collector.id] = await collector.collect(page);
      observations.push({ state, data });
    }

    const findings: Finding[] = [];
    for (const rule of rules) {
      const found = await rule.check({
        target: { id: target.id },
        observations,
        baseline: observations[0],
      });
      for (const finding of found) {
        findings.push({ ...finding, ruleId: rule.id, targetId: target.id });
      }
    }

    return {
      target: { id: target.id },
      warnings,
      groups: [],
      issues: aggregate(findings, axes, states),
      observations,
    };
  } finally {
    await context.close();
  }
}

async function applyState(page: Page, axes: Axis[], state: State): Promise<void> {
  for (const axis of axes) await axis.apply(page, state.values[axis.id]);
}

/** Waits for fonts and for two frames, so layout reflects the new state. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}
