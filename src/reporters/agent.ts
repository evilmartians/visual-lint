import type { Issue, IssueGroup, NodeRef, Reporter } from '../core/types.ts';

/** How many elements of a group, and similar places, are listed in full. */
const LIST_LIMIT = 6;

function describe(node: NodeRef, withLabel = true): string {
  return withLabel && node.label ? `\`${node.selector}\` "${node.label}"` : `\`${node.selector}\``;
}

function summarizeWhere(where: Record<string, string>): string {
  return Object.entries(where)
    .map(([axis, summary]) => `${axis} ${summary}`)
    .join('; ');
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function listed<T>(items: T[], render: (item: T) => string, indent: string): string[] {
  const lines = items.slice(0, LIST_LIMIT).map((item) => `${indent}- ${render(item)}`);
  if (items.length > LIST_LIMIT) lines.push(`${indent}- and ${items.length - LIST_LIMIT} more`);
  return lines;
}

/** One line per kind of element: the worst one, and how many more are like it. */
function collapseAlike(issues: Issue[]): { issue: Issue; alike: number }[] {
  const byPattern = new Map<string, { issue: Issue; alike: number }>();
  issues.forEach((issue, index) => {
    const key = issue.subject?.pattern ?? `single:${index}`;
    const entry = byPattern.get(key);
    if (entry) entry.alike += 1;
    else byPattern.set(key, { issue, alike: 0 });
  });
  return [...byPattern.values()];
}

function renderConsequences(consequences: Issue[]): string {
  const counts = new Map<string, number>();
  for (const issue of consequences) counts.set(issue.ruleId, (counts.get(issue.ruleId) ?? 0) + 1);
  const parts = [...counts].map(([ruleId, count]) => `${ruleId} ×${count}`).join(', ');
  return `   also: ${parts} on the same or nested elements, not listed separately`;
}

function renderGroup(group: IssueGroup, index: number): string {
  const lines = [`${index + 1}. ${group.ruleId} (confidence: ${group.confidence})`];
  const [first] = group.issues;

  if (group.issues.length === 1) {
    lines.push(`   element: ${first.subject ? describe(first.subject) : '(whole page)'}`);
    if (group.container) lines.push(`   container: ${describe(group.container, false)}`);
    for (const [role, node] of Object.entries(first.related ?? {})) {
      lines.push(`   ${role}: ${describe(node)}`);
    }
    lines.push(`   problem: ${first.message}`);
  } else {
    if (group.container) lines.push(`   container: ${describe(group.container, false)}`);
    lines.push(`   elements (${group.issues.length}):`);
    lines.push(
      ...listed(
        collapseAlike(group.issues),
        ({ issue, alike }) =>
          `${issue.subject ? describe(issue.subject) : '(whole page)'}: ${issue.message} ` +
          `(${summarizeWhere(issue.where)})` +
          (alike > 0 ? `; and ${plural(alike, 'similar element')}` : ''),
        '     ',
      ),
    );
  }

  const where = summarizeWhere(group.where);
  if (where) {
    const worst = group.states.length > 1 ? `; worst at ${group.worstState.id}` : '';
    lines.push(`   where: ${where}${worst}`);
  }
  if (group.consequences.length > 0) lines.push(renderConsequences(group.consequences));
  if (group.similar.length > 0) {
    lines.push(`   similar: the same problem in ${plural(group.similar.length, 'more place')}:`);
    lines.push(...listed(group.similar, (node) => describe(node, false), '     '));
  }
  return lines.join('\n');
}

/** Compact text for an AI coding agent: what is wrong, where, and a likely cause. */
export const agentReporter: Reporter = {
  id: 'agent',
  async report(result, output) {
    const groups = result.targets.reduce((sum, target) => sum + target.groups.length, 0);
    const issues = result.targets.reduce((sum, target) => sum + target.issues.length, 0);
    const targets = plural(result.targets.length, 'target');
    const checked = `${result.states.length} states each, minimum confidence: ${result.minConfidence}`;

    const merged = issues > groups ? `, merged from ${issues}` : '';
    output.write(
      groups === 0
        ? `visual-lint: no issues in ${targets} (${checked})\n`
        : `visual-lint: ${plural(groups, 'issue')}${merged} in ${targets} (${checked})\n`,
    );

    const usedRules = new Set<string>();
    for (const target of result.targets) {
      if (target.groups.length === 0 && target.warnings.length === 0) continue;
      output.write(`\n${target.target.id}\n\n`);
      for (const warning of target.warnings) output.write(`warning: ${warning}\n`);
      if (target.groups.length === 0) continue;
      if (target.warnings.length > 0) output.write('\n');
      output.write(target.groups.map(renderGroup).join('\n\n') + '\n');
      for (const group of target.groups) usedRules.add(group.ruleId);
    }

    const hints = result.rules.filter((rule) => usedRules.has(rule.id) && rule.hint);
    if (hints.length > 0) {
      output.write('\nHints\n\n');
      for (const rule of hints) output.write(`- ${rule.id}: ${rule.hint}\n`);
    }
  },
};
