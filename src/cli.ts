#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { textLength } from './axes/text-length.ts';
import { range, viewportWidthAxis } from './axes/viewport-width.ts';
import { run } from './core/run.ts';
import type { Confidence, Reporter } from './core/types.ts';
import { builtinReporters } from './reporters/index.ts';
import { builtinRules } from './rules/index.ts';
import { DEFAULT_WAIT_TIMEOUT, urls } from './sources/urls.ts';

const USAGE = `Usage: visual-lint [options] <url or file>...

Options:
  --format <id>            Output format: ${builtinReporters.map((r) => r.id).join(', ')} (default: agent)
  --output <id>=<file>     Also write a report in this format to a file. Repeatable.
  --min-confidence <level> Report issues at or above: high, medium, low (default: high)
  --widths <spec>          Viewport widths: min:max:step or a comma list (default: 320:1440:40)
  --baseline-width <px>    Reference width (default: the largest tested width)
  --long-text              Also test every width with long file paths and URLs (experimental)
  --rules <ids>            Comma list of rules to run (default: all)
  --wait-for <selector>    Also wait until this CSS selector matches, on every page
  --no-wait-idle           Do not wait for the network to go idle; for pages that keep a request open
  --wait-timeout <ms>      Limit for each wait on a page (default: ${DEFAULT_WAIT_TIMEOUT})
  --no-group               Report every issue separately, without grouping by root cause
  -h, --help               Show this help

Rules: ${builtinRules.map((rule) => rule.id).join(', ')}

Exit code: 0 when no issues are reported, 1 when there are issues, 2 on a usage or runtime error.`;

class UsageError extends Error {}

function parseWidths(spec: string): number[] {
  const numbers = spec.split(/[:,]/).map(Number);
  if (numbers.length === 0 || numbers.some((n) => !Number.isInteger(n) || n <= 0)) {
    throw new UsageError(`Invalid --widths "${spec}"`);
  }
  if (spec.includes(':')) {
    if (numbers.length !== 3 || numbers[0] > numbers[1]) {
      throw new UsageError(`Invalid --widths "${spec}": expected min:max:step`);
    }
    return range(numbers[0], numbers[1], numbers[2]);
  }
  return numbers;
}

function toUrl(input: string): string {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : pathToFileURL(resolve(input)).href;
}

function findReporter(id: string, option: string): Reporter {
  const reporter = builtinReporters.find((candidate) => candidate.id === id);
  if (!reporter) throw new UsageError(`Unknown ${option} format "${id}"`);
  return reporter;
}

function parseOutput(spec: string): { reporter: Reporter; file: string } {
  const separator = spec.indexOf('=');
  if (separator <= 0 || separator === spec.length - 1) {
    throw new UsageError(`Invalid --output "${spec}": expected <format>=<file>`);
  }
  return {
    reporter: findReporter(spec.slice(0, separator), '--output'),
    file: resolve(spec.slice(separator + 1)),
  };
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      format: { type: 'string', default: 'agent' },
      output: { type: 'string', multiple: true, default: [] },
      'min-confidence': { type: 'string', default: 'high' },
      widths: { type: 'string', default: '320:1440:40' },
      'baseline-width': { type: 'string' },
      'long-text': { type: 'boolean', default: false },
      rules: { type: 'string' },
      'wait-for': { type: 'string' },
      'wait-timeout': { type: 'string' },
      'no-wait-idle': { type: 'boolean', default: false },
      'no-group': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (positionals.length === 0) throw new UsageError('No URL or file given.');

  const reporter = findReporter(values.format, '--format');
  const outputs = values.output.map(parseOutput);

  const minConfidence = values['min-confidence'] as Confidence;
  if (!['high', 'medium', 'low'].includes(minConfidence)) {
    throw new UsageError(`Unknown --min-confidence "${minConfidence}"`);
  }

  let rules = builtinRules;
  if (values.rules) {
    const ids = values.rules.split(',');
    const unknown = ids.filter((id) => !builtinRules.some((rule) => rule.id === id));
    if (unknown.length > 0) throw new UsageError(`Unknown rule: ${unknown.join(', ')}`);
    rules = builtinRules.filter((rule) => ids.includes(rule.id));
  }

  const widths = parseWidths(values.widths);
  const baseline = values['baseline-width'] ? Number(values['baseline-width']) : Math.max(...widths);
  if (!Number.isInteger(baseline) || baseline <= 0) {
    throw new UsageError(`Invalid --baseline-width "${values['baseline-width']}"`);
  }

  const timeout = values['wait-timeout'] ? Number(values['wait-timeout']) : undefined;
  if (timeout !== undefined && (!Number.isInteger(timeout) || timeout <= 0)) {
    throw new UsageError(`Invalid --wait-timeout "${values['wait-timeout']}"`);
  }

  const result = await run({
    source: urls(positionals.map(toUrl), {
      waitFor: values['wait-for'],
      networkIdle: !values['no-wait-idle'],
      timeout,
    }),
    rules,
    axes: [viewportWidthAxis({ values: widths, baseline })],
    combinedAxes: values['long-text'] ? [textLength] : [],
    collectors: [reporter, ...outputs.map((output) => output.reporter)].flatMap(
      (candidate) => candidate.collectors ?? [],
    ),
    minConfidence,
    group: !values['no-group'],
  });

  await reporter.report(result, { write: (text) => process.stdout.write(text) });
  for (const output of outputs) {
    const chunks: string[] = [];
    await output.reporter.report(result, { write: (text) => chunks.push(text) });
    await mkdir(dirname(output.file), { recursive: true });
    await writeFile(output.file, chunks.join(''));
  }
  return result.targets.some((target) => target.groups.length > 0) ? 1 : 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  if (error instanceof UsageError || (error as { code?: string }).code?.startsWith('ERR_PARSE_ARGS')) {
    console.error(`${(error as Error).message}\n\n${USAGE}`);
  } else {
    console.error(error);
  }
  process.exitCode = 2;
}
