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
  /** Axes no rule asks for, each combined with every state of the other axes. */
  combinedAxes?: Axis[];
  /** Extra collectors, typically those a reporter needs. */
  collectors?: Collector<any>[];
  /** Issues below this level are dropped. Default: "high". */
  minConfidence?: Confidence;
  /** Merge issues that share a root cause. Default: true. */
  group?: boolean;
  /** Limit for measuring one state, in milliseconds. Default: 30000. */
  stateTimeout?: number;
  /** Reuse a browser. Otherwise one is launched and closed. */
  browser?: Browser;
}

const DEFAULT_STATE_TIMEOUT = 30_000;

/** How long to wait for fonts, in milliseconds, before measuring without them. */
const FONT_TIMEOUT = 5_000;

export async function run(options: RunOptions): Promise<RunResult> {
  const { source, rules } = options;
  const minConfidence = options.minConfidence ?? 'high';
  const varied = resolveAxes(rules, options.axes);
  const combined = options.combinedAxes ?? [];
  const axes = [...varied, ...combined];
  const collectors = resolveCollectors(rules, options.collectors);
  const states = planStates(varied, combined);
  const stateTimeout = options.stateTimeout ?? DEFAULT_STATE_TIMEOUT;

  const browser = options.browser ?? (await chromium.launch());
  try {
    const targets: TargetResult[] = [];
    for (const target of await source.targets()) {
      const result = await runTarget(browser, target, rules, axes, combined, collectors, states, stateTimeout);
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
  combined: Axis[],
  collectors: Collector<any>[],
  states: State[],
  stateTimeout: number,
): Promise<TargetResult> {
  const context = await browser.newContext({ deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();

    // Open in the baseline state, then move the same page through the others.
    await applyState(page, axes, states[0]);
    const warnings: string[] = [];
    await target.open(page, { warn: (message) => warnings.push(message) });

    const observations: Observation[] = [];
    let waitForFonts = true;
    const observe = async (state: State): Promise<Observation> => {
      await applyState(page, axes, state);
      const fontsReady = await settle(page, waitForFonts ? FONT_TIMEOUT : 0);
      if (waitForFonts && !fontsReady) {
        // Wait only once, not again in every state.
        waitForFonts = false;
        warnings.push(
          `fonts were still loading after ${FONT_TIMEOUT}ms, so text may have been measured ` +
            `in a fallback font`,
        );
      }
      if (combined.length > 0) {
        // The page may have rendered again in response to the other axes, and
        // undone what these did to its content.
        await applyState(page, combined, state);
        await settle(page, 0);
      }
      const data: Record<string, unknown> = {};
      for (const collector of collectors) data[collector.id] = await collector.collect(page);
      return { state, data };
    };
    for (const state of states) {
      observations.push(
        // Calls into a page whose script never yields would otherwise wait forever.
        await withTimeout(
          observe(state),
          stateTimeout,
          `${target.id}: the page did not respond within ${stateTimeout}ms at ${state.id}`,
        ),
      );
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

async function withTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Waits for fonts, up to a limit, and for two frames, so layout reflects the
 * new state. Returns whether the fonts had loaded.
 */
async function settle(page: Page, fontTimeout: number): Promise<boolean> {
  return page.evaluate(async (limit) => {
    const fontsReady = await Promise.race([
      document.fonts.ready.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), limit)),
    ]);
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    return fontsReady;
  }, fontTimeout);
}
