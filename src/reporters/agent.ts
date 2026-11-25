import type { Issue, NodeRef, Reporter, RunResult } from '../core/types.ts';

function describe(node: NodeRef): string {
  return node.label ? `\`${node.selector}\` "${node.label}"` : `\`${node.selector}\``;
}

function renderIssue(issue: Issue, index: number, result: RunResult): string {
  const lines = [`${index + 1}. ${issue.ruleId} (confidence: ${issue.confidence})`];
  lines.push(`   element: ${issue.subject ? describe(issue.subject) : '(whole page)'}`);
  for (const [role, node] of Object.entries(issue.related ?? {})) {
    lines.push(`   ${role}: ${describe(node)}`);
  }
  lines.push(`   problem: ${issue.message}`);

  const where = Object.entries(issue.where)
    .map(([axis, summary]) => `${axis} ${summary}`)
    .join('; ');
  if (where) {
    const worst = issue.states.length > 1 ? `; worst at ${issue.worstState.id}` : '';
    lines.push(`   where: ${where}${worst}`);
  }

  const hint = result.rules.find((rule) => rule.id === issue.ruleId)?.hint;
  if (hint) lines.push(`   hint: ${hint}`);
  return lines.join('\n');
}

/** Compact text for an AI coding agent: what is wrong, where, and a likely cause. */
export const agentReporter: Reporter = {
  id: 'agent',
  async report(result, output) {
    const total = result.targets.reduce((sum, target) => sum + target.issues.length, 0);
    const targets = `${result.targets.length} target${result.targets.length === 1 ? '' : 's'}`;
    const checked = `${result.states.length} states each, minimum confidence: ${result.minConfidence}`;

    if (total === 0) {
      output.write(`visual-lint: no issues in ${targets} (${checked})\n`);
      return;
    }
    output.write(`visual-lint: ${total} issue${total === 1 ? '' : 's'} in ${targets} (${checked})\n`);

    for (const target of result.targets) {
      if (target.issues.length === 0) continue;
      output.write(`\n${target.target.id}\n\n`);
      output.write(
        target.issues.map((issue, index) => renderIssue(issue, index, result)).join('\n\n') + '\n',
      );
    }
  },
};
