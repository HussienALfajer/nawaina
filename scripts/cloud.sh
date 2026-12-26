#!/usr/bin/env bash
# Prepares a cloud session of Claude Code, which runs as root on a fresh Ubuntu 24.04. Not for a
# person's computer: that is `pnpm bootstrap`.
#   bash scripts/cloud.sh          before code is built or tested, and again whenever Docker is gone,
#                                  for example after a pause. Running it again takes seconds
#   bash scripts/cloud.sh setup    in the setup script of the environment, whose files are kept for
#                                  the next sessions. Never fails: a session has to start anyway
# The settings of the environment are in docs/process/claude-code.md.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [ "$(uname -s)" != Linux ] || [ "$(id -u)" != 0 ]; then
  echo '✗ This is only for a cloud session. On your own computer run `pnpm bootstrap`.' >&2
  exit 1
fi

missing=0
problem() {
  echo "✗ $1" >&2
  missing=1
}

# The machine starts with Node 22. This folder comes first in its PATH.
mkdir -p "$HOME/.local/bin"
for program in node npm npx; do
  [ -x "/opt/node24/bin/$program" ] && ln -sf "/opt/node24/bin/$program" "$HOME/.local/bin/$program"
done
export PATH="$HOME/.local/bin:$PATH"
hash -r
node -e 'process.exit(process.versions.node.split(".")[0] >= 24 ? 0 : 1)' ||
  problem "Node 24 is needed and this is $(node --version)."

# Enough of the Android SDK for `pnpm check`, in the folder where the project looks for it. There is
# no emulator: the machine cannot run one.
if [ ! -x "$HOME/Android/Sdk/platform-tools/adb" ]; then
  (apt-get update && apt-get install -y adb) >/tmp/apt.log 2>&1 ||
    problem 'adb could not be installed (/tmp/apt.log), so the mobile part of the check fails.'
  mkdir -p "$HOME/Android"
  ln -sfn /usr/lib/android-sdk "$HOME/Android/Sdk"
fi

if ! docker info >/dev/null 2>&1; then
  nohup dockerd >/tmp/dockerd.log 2>&1 </dev/null &
  for _ in $(seq 30); do
    docker info >/dev/null 2>&1 && break
    sleep 1
  done
  docker info >/dev/null 2>&1 || problem 'Docker did not start (/tmp/dockerd.log).'
fi

# One after the other, so that a refused browser does not leave out Flutter as well.
for part in web mobile; do
  pnpm bootstrap --only "$part" ||
    problem "\`pnpm bootstrap --only $part\` failed; the reason is above. A refused download means that its address is missing under «Allowed domains» of the environment."
done

if [ "${1:-}" = setup ]; then
  # Ended properly, so that the images are complete when the files are kept.
  pkill -x dockerd
  for _ in $(seq 30); do
    pgrep -x dockerd >/dev/null || break
    sleep 1
  done
  echo "The setup took $SECONDS seconds. Above about 300 its files are not kept."
  exit 0
fi
[ "$missing" = 0 ] && echo '✓ This cloud session is ready.'
exit "$missing"
