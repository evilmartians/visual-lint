import type { Issue, NodeRef, Reporter } from '../core/types.ts';

/** Drops the fields that only grouping needs. */
function ref(node: NodeRef | undefined) {
  if (!node) return undefined;
  const { ancestors, pattern, ...rest } = node;
  return rest;
}

function serializeIssue(issue: Issue) {
  return {
    ruleId: issue.ruleId,
    subject: ref(issue.subject),
    message: issue.message,
    confidence: issue.confidence,
    where: issue.where,
    worstState: issue.worstState.id,
    states: issue.states.map((state) => state.id),
    rect: issue.findings.find((finding) => finding.state.id === issue.worstState.id)?.rect,
  };
}

/** The structured result, without raw observations and per-state findings. */
export const jsonReporter: Reporter = {
  id: 'json',
  async report(result, output) {
    const serializable = {
      rules: result.rules,
      axes: result.axes,
      states: result.states,
      minConfidence: result.minConfidence,
      targets: result.targets.map(({ target, warnings, groups, issues }) => ({
        target,
        warnings,
        issueCount: issues.length,
        groups: groups.map((group) => ({
          ruleId: group.ruleId,
          confidence: group.confidence,
          container: ref(group.container),
          where: group.where,
          worstState: group.worstState.id,
          states: group.states.map((state) => state.id),
          issues: group.issues.map(serializeIssue),
          consequences: group.consequences.map(serializeIssue),
          similar: group.similar.map(ref),
        })),
      })),
    };
    output.write(JSON.stringify(serializable, null, 2) + '\n');
  },
};
