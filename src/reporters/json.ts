import type { Reporter } from '../core/types.ts';

/** The structured result, without raw observations and per-state findings. */
export const jsonReporter: Reporter = {
  id: 'json',
  async report(result, output) {
    const serializable = {
      rules: result.rules,
      axes: result.axes,
      states: result.states,
      minConfidence: result.minConfidence,
      targets: result.targets.map(({ target, issues }) => ({
        target,
        issues: issues.map(({ findings, states, worstState, ...issue }) => ({
          ...issue,
          worstState: worstState.id,
          states: states.map((state) => state.id),
          rect: findings.find((finding) => finding.state.id === worstState.id)?.rect,
        })),
      })),
    };
    output.write(JSON.stringify(serializable, null, 2) + '\n');
  },
};
