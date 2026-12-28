#!/usr/bin/env bash
# Runs the linter on the URLs given to the action, writes both report formats
# to files outside the workspace, and sets the action's outputs.
set -euo pipefail

urls=()
while IFS= read -r line; do
  line="$(echo "$line" | xargs)"
  case "$line" in '' | '#'*) continue ;; esac
  urls+=("$line")
done <<< "$INPUT_URLS"

if [ "${#urls[@]}" -eq 0 ]; then
  echo "No URLs given: the visual-lint command is installed, nothing was checked."
  exit 0
fi

# Not in the workspace, so the reports cannot end up in a commit.
out="$(mktemp -d "$RUNNER_TEMP/visual-lint-report-XXXXXX")"
report="$out/report.txt"
json="$out/report.json"

args=(--output "agent=$report" --output "json=$json" --min-confidence "$INPUT_MIN_CONFIDENCE")
if [ -n "$INPUT_WIDTHS" ]; then args+=(--widths "$INPUT_WIDTHS"); fi
if [ -n "$INPUT_WAIT_FOR" ]; then args+=(--wait-for "$INPUT_WAIT_FOR"); fi
if [ "$INPUT_WAIT_IDLE" = "false" ]; then args+=(--no-wait-idle); fi
if [ -n "$INPUT_WAIT_TIMEOUT" ]; then args+=(--wait-timeout "$INPUT_WAIT_TIMEOUT"); fi
if [ "$INPUT_LONG_TEXT" = "true" ]; then args+=(--long-text); fi

set +e
"$VISUAL_LINT" "${args[@]}" "${urls[@]}"
code=$?
set -e

# 0: no issues, 1: issues, anything else: the linter itself failed.
if [ "$code" -gt 1 ]; then
  echo "::error::visual-lint failed with exit code $code"
  exit "$code"
fi

issues="$("$NODE" -e '
  const result = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
  console.log(result.targets.reduce((sum, target) => sum + target.groups.length, 0));
' "$json")"

{
  echo "issues=$issues"
  echo "report=$report"
  echo "json=$json"
} >> "$GITHUB_OUTPUT"

{
  echo '### visual-lint'
  echo
  echo '```'
  cat "$report"
  echo '```'
} >> "$GITHUB_STEP_SUMMARY"

if [ "$issues" -gt 0 ] && [ "$INPUT_FAIL_ON_ISSUES" = "true" ]; then
  echo "::error::visual-lint reported $issues issue(s)"
  exit 1
fi
