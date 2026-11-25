import type { Rule } from '../core/types.ts';
import { elementProtrusion } from './element-protrusion.ts';
import { viewportProtrusion } from './viewport-protrusion.ts';

export { elementProtrusion, viewportProtrusion };

/** Every built-in rule. Register new rules here. */
export const builtinRules: Rule[] = [elementProtrusion, viewportProtrusion];
