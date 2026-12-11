#!/usr/bin/env bash

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
PANEL_PATH=""
APPLY=0

usage() {
    cat <<'EOF'
Usage: bash scripts/dev-overlay.sh --panel=/path/to/pterodactyl [--apply]

By default this only previews the local overlay. --apply copies files from
app/, config/, and petal/v1.0.0/ into the panel, backing up overwritten files
under storage/app/petal/dev-overlays/. It never copies .env or storage files.
EOF
}

for argument in "$@"; do
    case "$argument" in
        --panel=*)
            PANEL_PATH="${argument#--panel=}"
            ;;
        --apply)
            APPLY=1
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            printf 'Unknown option: %s\n' "$argument" >&2
            usage >&2
            exit 2
            ;;
    esac
done

if [[ -z "$PANEL_PATH" ]]; then
    printf 'A panel path is required. No files were changed.\n' >&2
    usage >&2
    exit 2
fi

PANEL_PATH="$(cd "$PANEL_PATH" 2>/dev/null && pwd -P)" || {
    printf 'Panel directory does not exist: %s\n' "$PANEL_PATH" >&2
    exit 1
}
if [[ ! -f "$PANEL_PATH/artisan" || ! -d "$PANEL_PATH/app" || ! -d "$PANEL_PATH/config" ]]; then
    printf 'Not a Pterodactyl panel root: %s\n' "$PANEL_PATH" >&2
    exit 1
fi

declare -a SOURCE_ROOTS=('app' 'config' 'petal/v1.0.0')
file_count=0
for source_root in "${SOURCE_ROOTS[@]}"; do
    if [[ ! -d "$ROOT/$source_root" ]]; then
        printf 'Required overlay directory is missing: %s\n' "$source_root" >&2
        exit 1
    fi
    while IFS= read -r -d '' source_file; do
        relative="${source_file#"$ROOT/$source_root"/}"
        destination_relative="$source_root/$relative"
        case "$destination_relative" in
            .env|.env/*|*/.env|*/.env/*|storage|storage/*|*/storage|*/storage/*)
                continue
                ;;
        esac
        target="$PANEL_PATH/$destination_relative"
        resolved_target="$(realpath -m "$target")"
        case "$resolved_target" in
            "$PANEL_PATH"/*) ;;
            *)
                printf 'Refusing path outside the panel root: %s\n' "$destination_relative" >&2
                exit 1
                ;;
        esac
        if [[ -L "$target" ]]; then
            printf 'Refusing to overwrite a symlink: %s\n' "$destination_relative" >&2
            exit 1
        fi
        file_count=$((file_count + 1))
    done < <(find "$ROOT/$source_root" -type f -print0)
done

printf 'Local Petal overlay: %s\nPanel target: %s\nFiles: %s\n' "$ROOT" "$PANEL_PATH" "$file_count"
if [[ "$APPLY" -eq 0 ]]; then
    printf 'Preview only. Add --apply to copy files; existing files will be backed up first.\n'
    exit 0
fi

BACKUP="$PANEL_PATH/storage/app/petal/dev-overlays/$(date +%Y%m%d-%H%M%S)-$RANDOM"
mkdir -p "$BACKUP"
MANIFEST="$BACKUP/manifest.txt"
: > "$MANIFEST"

for source_root in "${SOURCE_ROOTS[@]}"; do
    while IFS= read -r -d '' source_file; do
        relative="${source_file#"$ROOT/$source_root"/}"
        destination_relative="$source_root/$relative"
        case "$destination_relative" in
            .env|.env/*|*/.env|*/.env/*|storage|storage/*|*/storage|*/storage/*)
                continue
                ;;
        esac
        target="$PANEL_PATH/$destination_relative"
        resolved_target="$(realpath -m "$target")"
        case "$resolved_target" in
            "$PANEL_PATH"/*) ;;
            *)
                printf 'Refusing path outside the panel root: %s\n' "$destination_relative" >&2
                exit 1
                ;;
        esac
        if [[ -L "$target" ]]; then
            printf 'Refusing to overwrite a symlink: %s\n' "$destination_relative" >&2
            exit 1
        fi

        printf '%s\n' "$destination_relative" >> "$MANIFEST"
        if [[ -f "$target" ]]; then
            backup_file="$BACKUP/files/$destination_relative"
            mkdir -p "$(dirname "$backup_file")"
            cp -p -- "$target" "$backup_file"
        fi
        mkdir -p "$(dirname "$target")"
        cp -p -- "$source_file" "$target"
    done < <(find "$ROOT/$source_root" -type f -print0)
done

printf 'Applied local overlay. Replaced files are backed up under:\n%s\n' "$BACKUP"
printf 'From the panel root, run `php artisan list petal`, relevant migrations, and `yarn build:production`.\n'
