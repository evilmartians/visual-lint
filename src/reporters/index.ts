import type { Reporter } from '../core/types.ts';
import { agentReporter } from './agent.ts';
import { jsonReporter } from './json.ts';

export { agentReporter, jsonReporter };

/** Reporters selectable by id. Register new reporters here. */
export const builtinReporters: Reporter[] = [agentReporter, jsonReporter];
