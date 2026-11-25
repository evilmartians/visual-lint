import { confidenceRank } from './types.ts';
import type { Axis, Finding, Issue, State } from './types.ts';

/**
 * Merges the findings of one target into issues: one per rule and subject.
 * Page-level findings (no subject) of a rule merge into a single issue.
 */
export function aggregate(findings: Finding[], axes: Axis[], states: State[]): Issue[] {
  const groups = new Map<string, Finding[]>();
  for (const finding of findings) {
    const key = `${finding.ruleId}\u0000${finding.subject?.id ?? 'page'}`;
    const group = groups.get(key);
    if (group) group.push(finding);
    else groups.set(key, [finding]);
  }

  const order = new Map(states.map((state, index) => [state.id, index]));

  return [...groups.values()].map((group) => {
    const worst = group.reduce((a, b) => ((b.magnitude ?? 0) > (a.magnitude ?? 0) ? b : a));
    const confidence = group.reduce((a, b) =>
      confidenceRank(b.confidence) > confidenceRank(a.confidence) ? b : a,
    ).confidence;

    const issueStates = [...new Map(group.map((f) => [f.state.id, f.state])).values()].sort(
      (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
    );

    const where: Record<string, string> = {};
    for (const axis of axes) {
      const present = issueStates.map((state) => state.values[axis.id]);
      const tested = states.map((state) => state.values[axis.id]);
      where[axis.id] = axis.summarize(present, tested);
    }

    return {
      ruleId: worst.ruleId,
      targetId: worst.targetId,
      subject: worst.subject,
      container: worst.container,
      related: worst.related,
      message: worst.message,
      magnitude: worst.magnitude ?? 0,
      confidence,
      where,
      worstState: worst.state,
      states: issueStates,
      findings: group,
    };
  });
}
