#!/usr/bin/env bash
# Lint the shell and Python in curriculum/, scripts/ and skills/. The PR Check "lint" job runs this.
# Needs shellcheck and ruff on PATH, or point at them: SHELLCHECK=/path/to/shellcheck RUFF="pipx run ruff==0.17.5"
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1
read -r -a shellcheck <<< "${SHELLCHECK:-shellcheck}"
read -r -a ruff <<< "${RUFF:-ruff}"
status=0

echo "▸ shellcheck --severity=warning"
# fixtures/bad holds the broken scripts the robust-bash lesson teaches with.
git ls-files -z -- 'curriculum/*.sh' 'scripts/*.sh' 'skills/*.sh' \
  ':!:curriculum/phases/04-scripting/01-robust-bash/code/fixtures/bad/' \
  | xargs -0 "${shellcheck[@]}" --severity=warning || status=1

echo "▸ ruff check --select F,E9 (excludes are in ruff.toml)"
"${ruff[@]}" check --select F,E9 curriculum scripts skills || status=1

exit "$status"
