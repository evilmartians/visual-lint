#!/usr/bin/env bash
# Installs what the linter needs on a GitHub Actions runner and puts a
# `visual-lint` command on PATH for later steps. It does not change the job's
# own Node version: the command calls a suitable Node by absolute path.
set -euo pipefail

NODE_MAJOR=24
PNPM_VERSION=12

action_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
home="$RUNNER_TEMP/visual-lint"
bin="$home/bin"
browsers="$home/browsers"

write_outputs() {
  {
    echo "home=$home"
    echo "node=$(cat "$home/node-path")"
    echo "command=$bin/visual-lint"
    echo "browsers-path=$browsers"
    echo "playwright-version=$(cat "$home/playwright-version")"
    echo "ready=$1"
  } >> "$GITHUB_OUTPUT"
}

# A second use of the action in the same job has nothing left to install.
if [ -f "$home/ready" ]; then
  write_outputs true
  exit 0
fi

mkdir -p "$bin"

node_major() {
  "$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0
}

download_node() {
  local os arch base line file expected actual
  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) echo "::error::visual-lint supports Linux and macOS runners only" >&2; exit 1 ;;
  esac
  case "$(uname -m)" in
    x86_64) arch=x64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) echo "::error::Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
  esac

  base="https://nodejs.org/dist/latest-v$NODE_MAJOR.x"
  line="$(curl -fsSL "$base/SHASUMS256.txt" | grep " node-v.*-$os-$arch\.tar\.gz\$")"
  expected="${line%% *}"
  file="${line##* }"

  echo "Downloading $file" >&2
  curl -fsSL "$base/$file" -o "$home/$file"
  # The checksum comes from the same server, so this catches a broken
  # download, not a compromised one.
  actual="$(shasum -a 256 "$home/$file" | cut -d' ' -f1)"
  if [ "$actual" != "$expected" ]; then
    echo "::error::Checksum mismatch for $file" >&2
    exit 1
  fi
  mkdir -p "$home/node"
  tar -xzf "$home/$file" -C "$home/node" --strip-components=1
  rm "$home/$file"
}

node="$(command -v node || true)"
if [ -z "$node" ] || [ "$(node_major "$node")" -lt "$NODE_MAJOR" ]; then
  download_node
  node="$home/node/bin/node"
fi
echo "Using Node $("$node" --version) at $node"
echo "$node" > "$home/node-path"

# Production dependencies only: Playwright.
(
  cd "$action_dir"
  PATH="$(dirname "$node"):$PATH" npm exec --yes -- "pnpm@$PNPM_VERSION" \
    install --frozen-lockfile --prod --ignore-workspace
)
"$node" -p "require('$action_dir/node_modules/playwright/package.json').version" \
  > "$home/playwright-version"

cat > "$bin/visual-lint" <<EOF
#!/bin/sh
PLAYWRIGHT_BROWSERS_PATH="$browsers" exec "$node" "$action_dir/src/cli.ts" "\$@"
EOF
chmod +x "$bin/visual-lint"
echo "$bin" >> "$GITHUB_PATH"

write_outputs false
