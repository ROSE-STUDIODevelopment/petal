#!/usr/bin/env bash

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"

failures=0

pass() {
    printf '  [PASS] %s\n' "$1"
}

fail() {
    printf '  [FAIL] %s\n' "$1" >&2
    failures=$((failures + 1))
}

printf 'Petal developer checks\n\n'

if ! command -v php >/dev/null 2>&1; then
    fail 'PHP is required for syntax checks'
else
    php_version="$(php -r 'echo PHP_VERSION_ID;')"
    if [[ "$php_version" -ge 80200 ]]; then
        pass "PHP $(php -r 'echo PHP_VERSION;')"
    else
        fail 'PHP 8.2 or newer is required'
    fi

    mapfile -d '' php_files < <(find app config petal/v1.0.0 -type f -name '*.php' -print0)
    if ((${#php_files[@]} == 0)); then
        fail 'No PHP source files found'
    elif output="$(printf '%s\0' "${php_files[@]}" | xargs -0 -n1 php -l 2>&1)"; then
        pass "PHP syntax (${#php_files[@]} files)"
    else
        printf '%s\n' "$output" >&2
        fail 'PHP syntax errors found'
    fi
fi

shell_files=()
for file in petal.sh install.sh scripts/dev-overlay.sh scripts/dev-check.sh; do
    [[ -f "$file" ]] && shell_files+=("$file")
done
if command -v bash >/dev/null 2>&1 && ((${#shell_files[@]})); then
    if bash -n "${shell_files[@]}"; then
        pass "Shell syntax (${shell_files[*]})"
    else
        fail 'Shell syntax errors found'
    fi
else
    fail 'Bash or Petal bootstrap scripts are missing'
fi

if grep -R -n -E 'function[[:space:]]+runCommand[[:space:]]*\(|\$this->runCommand[[:space:]]*\(' app/Console/Commands/Petal*.php; then
    fail 'Petal command helper collides with Laravel Command::runCommand()'
else
    pass 'No Laravel runCommand() helper collisions'
fi

if grep -R -n -E "@blueprint/|@include\('blueprint\.dashboard\.dashboard'\)" \
    petal/v1.0.0/resources/scripts petal/v1.0.0/resources/views; then
    fail 'Hard Blueprint dependencies remain in Petal resources'
else
    pass 'Petal resources do not require Blueprint'
fi

if git diff --check; then
    pass 'Git whitespace check'
else
    fail 'Git whitespace check'
fi

printf '\n'
if ((failures)); then
    printf 'Petal checks failed (%d issue(s)).\n' "$failures" >&2
    exit 1
fi

printf 'All Petal developer checks passed.\n'
