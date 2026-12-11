#!/usr/bin/env bash

set -Eeuo pipefail

REPOSITORY="https://raw.githubusercontent.com/Axolqt/petal/main/petal.sh"
ARGUMENTS=("$@")
HAS_ACTION=0
for argument in "${ARGUMENTS[@]}"; do
    case "$argument" in
        --install|--update|--uninstall|--repair|--doctor)
            HAS_ACTION=1
            ;;
    esac
done
if [[ "$HAS_ACTION" -eq 0 ]]; then
    ARGUMENTS+=(--install)
fi

if [[ -f "$(dirname "$0")/petal.sh" ]]; then
    exec bash "$(dirname "$0")/petal.sh" "${ARGUMENTS[@]}"
fi

if ! command -v curl >/dev/null 2>&1; then
    printf 'curl is required to fetch the Petal manager.\n' >&2
    exit 1
fi
TEMP_SCRIPT="$(mktemp "${TMPDIR:-/tmp}/petal-bootstrap.XXXXXXXX")"
cleanup() {
    rm -f -- "$TEMP_SCRIPT"
}
trap cleanup EXIT
curl --fail --location --silent --show-error "$REPOSITORY" --output "$TEMP_SCRIPT"
bash "$TEMP_SCRIPT" "${ARGUMENTS[@]}"
