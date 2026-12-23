import type { Rule } from '../core/types.ts';
import { elementProtrusion } from './element-protrusion.ts';
import { textOverflow } from './text-overflow.ts';
import { viewportProtrusion } from './viewport-protrusion.ts';

export { elementProtrusion, textOverflow, viewportProtrusion };

/** Every built-in rule. Register new rules here. */
export const builtinRules: Rule[] = [elementProtrusion, textOverflow, viewportProtrusion];
