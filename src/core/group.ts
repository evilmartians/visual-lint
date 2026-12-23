import { confidenceRank } from './types.ts';
import type { Axis, Issue, IssueGroup, NodeRef, State } from './types.ts';

// Why and how issues are grouped: docs/decisions/0011-grouping.md

/** One group per issue. Used when grouping is switched off. */
export function ungrouped(issues: Issue[]): IssueGroup[] {
  return issues.map((issue) => ({
    ruleId: issue.ruleId,
    targetId: issue.targetId,
    container: issue.container,
    issues: [issue],
    consequences: [],
    similar: [],
    confidence: issue.confidence,
    where: issue.where,
    states: issue.states,
    worstState: issue.worstState,
  }));
}

/**
 * Merges issues that share a root cause, in three steps:
 * 1. an issue on an element that another issue already reports, or nested
 *    inside one, becomes a consequence of that issue;
 * 2. issues of one rule in the same container become one group;
 * 3. groups with the same structure, from repeated components, become one.
 */
export function group(
  issues: Issue[],
  axes: Axis[],
  states: State[],
  ruleOrder: string[] = [],
): IssueGroup[] {
  const { roots, consequences } = absorbConsequences(issues, ruleOrder);
  const byContainer = groupByContainer(roots, consequences);
  return collapseSimilar(byContainer)
    .map((draft) => finish(draft, axes, states))
    .sort(
      // Most widespread first, then most severe.
      (a, b) => b.states.length - a.states.length || b.issues[0].magnitude - a.issues[0].magnitude,
    );
}

// ---- Step 1: consequences ------------------------------------------------

function stateIds(issue: Issue): Set<string> {
  return new Set(issue.states.map((state) => state.id));
}

function absorbConsequences(
  issues: Issue[],
  ruleOrder: string[],
): { roots: Issue[]; consequences: Map<Issue, Issue[]> } {
  const bySubject = new Map<number, Issue[]>();
  for (const issue of issues) {
    if (!issue.subject) continue;
    const list = bySubject.get(issue.subject.id);
    if (list) list.push(issue);
    else bySubject.set(issue.subject.id, [issue]);
  }

  const rank = (issue: Issue) => {
    const index = ruleOrder.indexOf(issue.ruleId);
    return index === -1 ? ruleOrder.length : index;
  };
  /** Among issues on one element, the one that says the most is primary. */
  const isPrimaryOver = (a: Issue, b: Issue) =>
    a.container && !b.container ? true : !a.container && b.container ? false : rank(a) < rank(b);

  const states = new Map(issues.map((issue) => [issue, stateIds(issue)]));
  const absorber = new Map<Issue, Issue>();

  for (const issue of issues) {
    if (!issue.subject) continue;
    const own = states.get(issue)!;
    /** Whether the other issue occurs in every state this one occurs in. */
    const covers = (other: Issue) => {
      const theirs = states.get(other)!;
      return [...own].every((id) => theirs.has(id));
    };

    // Another rule's issue on the same element.
    const sameElement = (bySubject.get(issue.subject.id) ?? []).find(
      (other) => other !== issue && isPrimaryOver(other, issue) && covers(other),
    );
    if (sameElement) {
      absorber.set(issue, sameElement);
      continue;
    }

    // An issue on an ancestor.
    for (const ancestorId of [...(issue.subject.ancestors ?? [])].reverse()) {
      const outer = (bySubject.get(ancestorId) ?? []).find(covers);
      if (outer) {
        absorber.set(issue, outer);
        break;
      }
    }
  }

  const rootOf = (issue: Issue): Issue => {
    let current = issue;
    while (absorber.has(current)) current = absorber.get(current)!;
    return current;
  };

  const roots: Issue[] = [];
  const consequences = new Map<Issue, Issue[]>();
  for (const issue of issues) {
    const root = rootOf(issue);
    if (root === issue) roots.push(issue);
    else consequences.set(root, [...(consequences.get(root) ?? []), issue]);
  }
  return { roots, consequences };
}

// ---- Step 2: container ---------------------------------------------------

interface Draft {
  ruleId: string;
  targetId: string;
  container?: NodeRef;
  issues: Issue[];
  consequences: Issue[];
  similar: NodeRef[];
  /** Every issue of every merged instance, for states and confidence. */
  all: Issue[];
}

function groupByContainer(roots: Issue[], consequences: Map<Issue, Issue[]>): Draft[] {
  const drafts = new Map<string, Draft>();
  roots.forEach((issue, index) => {
    const key = issue.container ? `${issue.ruleId}\u0000${issue.container.id}` : `single:${index}`;
    let draft = drafts.get(key);
    if (!draft) {
      draft = {
        ruleId: issue.ruleId,
        targetId: issue.targetId,
        container: issue.container,
        issues: [],
        consequences: [],
        similar: [],
        all: [],
      };
      drafts.set(key, draft);
    }
    draft.issues.push(issue);
    draft.all.push(issue);
    draft.consequences.push(...(consequences.get(issue) ?? []));
  });

  for (const draft of drafts.values()) draft.issues.sort((a, b) => b.magnitude - a.magnitude);
  return [...drafts.values()];
}

// ---- Step 3: repeated components -----------------------------------------

const place = (draft: Draft): NodeRef | undefined => draft.container ?? draft.issues[0].subject;

function collapseSimilar(drafts: Draft[]): Draft[] {
  const byPattern = new Map<string, Draft[]>();
  drafts.forEach((draft, index) => {
    const pattern = place(draft)?.pattern;
    const key = pattern ? `${draft.ruleId}\u0000${pattern}` : `single:${index}`;
    byPattern.set(key, [...(byPattern.get(key) ?? []), draft]);
  });

  return [...byPattern.values()].map((instances) => {
    const worst = instances.reduce((a, b) =>
      b.issues[0].magnitude > a.issues[0].magnitude ? b : a,
    );
    const others = instances.filter((instance) => instance !== worst);
    return {
      ...worst,
      consequences: instances.flatMap((instance) => instance.consequences),
      similar: others.map((instance) => place(instance)!),
      all: instances.flatMap((instance) => instance.all),
    };
  });
}

// ---- Summary -------------------------------------------------------------

function finish(draft: Draft, axes: Axis[], states: State[]): IssueGroup {
  const order = new Map(states.map((state, index) => [state.id, index]));
  const groupStates = [
    ...new Map(draft.all.flatMap((issue) => issue.states).map((s) => [s.id, s])).values(),
  ].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

  const where: Record<string, string> = {};
  for (const axis of axes) {
    where[axis.id] = axis.summarize(
      groupStates.map((state) => state.values[axis.id]),
      states.map((state) => state.values[axis.id]),
    );
  }

  const { all, ...rest } = draft;
  return {
    ...rest,
    confidence: all.reduce((a, b) =>
      confidenceRank(b.confidence) > confidenceRank(a.confidence) ? b : a,
    ).confidence,
    where,
    states: groupStates,
    worstState: draft.issues[0].worstState,
  };
}
