import type { Page } from 'playwright';

// The concepts below are defined in docs/glossary.md.

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// ---- Sources and targets -------------------------------------------------

export interface Target {
  /** Unique within a run and meaningful in a report. */
  id: string;
  /** Brings the page to a ready state. Called once, in the baseline state. */
  open(page: Page, context: OpenContext): Promise<void>;
}

export interface OpenContext {
  /** Records a doubt about the result, e.g. that the page may not be ready. */
  warn(message: string): void;
}

export interface Source {
  id: string;
  targets(): Promise<Target[]>;
}

// ---- Axes and states -----------------------------------------------------

export interface Axis<V = any> {
  id: string;
  baseline: V;
  /** Values to test. The baseline is always tested, listed here or not. */
  values: V[];
  apply(page: Page, value: V): Promise<void>;
  format(value: V): string;
  /** Describes where along this axis something occurs, e.g. "320–480px". */
  summarize(present: V[], tested: V[]): string;
}

export interface State {
  id: string;
  /** Axis id → value. */
  values: Record<string, unknown>;
  isBaseline: boolean;
}

// ---- Collectors and observations -----------------------------------------

export interface Collector<T = unknown> {
  id: string;
  /** Must return serializable data and must not change the page's layout. */
  collect(page: Page): Promise<T>;
}

export interface Observation {
  state: State;
  /** Collector id → collected data. Read it with `read()`. */
  data: Record<string, unknown>;
}

export function read<T>(observation: Observation, collector: Collector<T>): T {
  if (!(collector.id in observation.data)) {
    throw new Error(
      `No "${collector.id}" data in state ${observation.state.id}. ` +
        `Did the rule list the collector in its "collectors"?`,
    );
  }
  return observation.data[collector.id] as T;
}

// ---- Rules and findings --------------------------------------------------

export type Confidence = 'low' | 'medium' | 'high';

const CONFIDENCE_RANK: Record<Confidence, number> = { low: 0, medium: 1, high: 2 };

export function confidenceRank(confidence: Confidence): number {
  return CONFIDENCE_RANK[confidence];
}

export interface NodeRef {
  /** Stable across the states of one target. */
  id: number;
  selector: string;
  /** Short visible text, when the element has some. */
  label?: string;
  /** Ids of the element's ancestors, nearest first. Lets grouping test nesting. */
  ancestors?: number[];
  /** Structural signature shared by repeated components. */
  pattern?: string;
}

/** What a rule returns: one violation in one state. */
export interface RuleFinding {
  state: State;
  /** The element the finding is about. Absent for page-level findings. */
  subject?: NodeRef;
  /**
   * The element within which the problem occurs, e.g. the box the subject
   * overflows. Findings of one rule in the same container are grouped.
   */
  container?: NodeRef;
  /** Other elements involved, by role. */
  related?: Record<string, NodeRef>;
  /** One line stating the problem, without the element or the state. */
  message: string;
  confidence: Confidence;
  /** The problem area in page coordinates. Lets reporters crop evidence. */
  rect?: Rect;
  /** How bad it is, in the rule's own unit. Picks the worst finding of an issue. */
  magnitude?: number;
  data?: Record<string, unknown>;
}

export interface Finding extends RuleFinding {
  ruleId: string;
  targetId: string;
}

export interface RuleContext {
  target: { id: string };
  /** Every state captured for this target, baseline first. */
  observations: Observation[];
  baseline: Observation;
}

export interface Rule {
  id: string;
  description: string;
  /** Likely causes and fixes. Static per rule. */
  hint?: string;
  collectors: Collector<any>[];
  /** Axes the rule wants varied. May be empty for invariant rules. */
  axes: Axis[];
  check(context: RuleContext): RuleFinding[] | Promise<RuleFinding[]>;
}

// ---- Issues and results --------------------------------------------------

/** All findings for one rule and one subject in one target, merged. */
export interface Issue {
  ruleId: string;
  targetId: string;
  subject?: NodeRef;
  container?: NodeRef;
  related?: Record<string, NodeRef>;
  /** Message of the worst finding. */
  message: string;
  /** Magnitude of the worst finding. */
  magnitude: number;
  /** Highest confidence among the findings. */
  confidence: Confidence;
  /** Axis id → summary of where the issue occurs along that axis. */
  where: Record<string, string>;
  /** The state of the worst finding. */
  worstState: State;
  states: State[];
  findings: Finding[];
}

/**
 * Issues that share a root cause, reported as one item.
 * See docs/decisions/0011-grouping.md.
 */
export interface IssueGroup {
  ruleId: string;
  targetId: string;
  /** Set when the issues were grouped by their common container. */
  container?: NodeRef;
  /** The issues of the worst instance, worst first. Never empty. */
  issues: Issue[];
  /** Issues explained by this group: on the same element or nested inside one. */
  consequences: Issue[];
  /** Other places with the same structure and the same problem. */
  similar: NodeRef[];
  confidence: Confidence;
  /** Over every issue of every instance. */
  where: Record<string, string>;
  states: State[];
  worstState: State;
}

export interface TargetResult {
  target: { id: string };
  /** Reasons to doubt this target's result. Shown by reporters. */
  warnings: string[];
  /** What to report. */
  groups: IssueGroup[];
  /** Every issue at or above the confidence threshold, ungrouped. */
  issues: Issue[];
  /** Raw data, kept for reporters that need evidence. Not serialized by default. */
  observations: Observation[];
}

export interface RunResult {
  rules: Pick<Rule, 'id' | 'description' | 'hint'>[];
  axes: { id: string }[];
  states: State[];
  minConfidence: Confidence;
  targets: TargetResult[];
}

// ---- Reporters -----------------------------------------------------------

export interface ReportOutput {
  write(text: string): void;
}

export interface Reporter {
  id: string;
  /** Extra data this reporter needs captured, e.g. screenshots. */
  collectors?: Collector<any>[];
  report(result: RunResult, output: ReportOutput): Promise<void>;
}
