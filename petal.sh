#!/usr/bin/env bash

set -Eeuo pipefail

readonly REPOSITORY="https://github.com/Axolqt/petal.git"
PANEL_PATH="/var/www/pterodactyl"
PANEL_PATH_EXPLICIT=0
ACTION=""
FORCE=0
BRANCH="main"

usage() {
    cat <<'EOF'
Usage: bash petal.sh [--path=PATH] [--install|--update|--uninstall|--repair|--doctor] [--force] [--branch=BRANCH]

With no action flag, opens the interactive Petal manager.
EOF
}

for argument in "$@"; do
    case "$argument" in
        --path=*)
            PANEL_PATH="${argument#--path=}"
            PANEL_PATH_EXPLICIT=1
            ;;
        --install|--update|--uninstall|--repair|--doctor)
            if [[ -n "$ACTION" ]]; then
                printf 'Choose only one action flag.\n' >&2
                exit 2
            fi
            ACTION="${argument#--}"
            ;;
        --force)
            FORCE=1
            ;;
        --branch=*)
            BRANCH="${argument#--branch=}"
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

if [[ "$PANEL_PATH_EXPLICIT" -eq 0 && ! -f "$PANEL_PATH/artisan" ]]; then
    if [[ -t 0 ]]; then
        read -r -p 'Pterodactyl panel path: ' PANEL_PATH
    else
        printf 'Panel not found at /var/www/pterodactyl; rerun with --path=/path/to/panel.\n' >&2
        exit 1
    fi
fi

PANEL_PATH="$(cd "$PANEL_PATH" 2>/dev/null && pwd -P)" || {
    printf 'Panel directory does not exist: %s\n' "$PANEL_PATH" >&2
    exit 1
}
if [[ ! -f "$PANEL_PATH/artisan" || ! -d "$PANEL_PATH/app" || ! -d "$PANEL_PATH/config" ]]; then
    printf 'Not a Pterodactyl panel root: %s\n' "$PANEL_PATH" >&2
    exit 1
fi

for required in git php; do
    if ! command -v "$required" >/dev/null 2>&1; then
        printf 'Required command is missing: %s\n' "$required" >&2
        exit 1
    fi
done
if [[ ! "$BRANCH" =~ ^[A-Za-z0-9._/-]+$ || "$BRANCH" == -* ]]; then
    printf 'Invalid Petal branch name: %s\n' "$BRANCH" >&2
    exit 2
fi

TEMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/petal-manager.XXXXXXXX")"
cleanup() {
    rm -rf -- "$TEMP_ROOT"
}
trap cleanup EXIT

git clone --quiet --depth 1 --branch "$BRANCH" "$REPOSITORY" "$TEMP_ROOT/repository"
REPOSITORY_PATH="$TEMP_ROOT/repository"
REMOTE_VERSION="$(git -C "$REPOSITORY_PATH" rev-parse --short HEAD)"
LOCAL_VERSION="not installed"
if [[ -f "$PANEL_PATH/storage/app/petal/install.json" ]]; then
    LOCAL_VERSION="$(php -r '$data = json_decode((string) @file_get_contents($argv[1]), true); echo is_array($data) ? ($data["commit"] ?? "installed") : "installed";' "$PANEL_PATH/storage/app/petal/install.json" 2>/dev/null || printf 'installed')"
fi

cat <<'EOF'
+--------------------------------------+
|          PETAL THEME MANAGER         |
+--------------------------------------+
EOF
printf 'Panel: %s\nLocal Petal: %s\nGitHub %s: %s\n\n' "$PANEL_PATH" "$LOCAL_VERSION" "$BRANCH" "$REMOTE_VERSION"

MANAGER="$PANEL_PATH/app/Console/Commands/PetalManager.php"
MANAGER_ONLY_BOOTSTRAP=0
MANAGER_BOOTSTRAP_BACKUP=""
if [[ ! -f "$MANAGER" ]]; then
    if [[ "$ACTION" == "doctor" && -f "$PANEL_PATH/artisan" ]]; then
        (
            cd "$PANEL_PATH"
            php artisan petal:doctor
        )
        exit $?
    fi
    if [[ "$ACTION" == "update" || "$ACTION" == "uninstall" || "$ACTION" == "repair" ]]; then
        MANAGER_ONLY_BOOTSTRAP=1
        MANAGER_BOOTSTRAP_BACKUP="$PANEL_PATH/storage/app/petal/backups/manager-bootstrap-$(date +%Y%m%d-%H%M%S)-$RANDOM"
        mkdir -p "$MANAGER_BOOTSTRAP_BACKUP"
        for file in PetalManager.php PetalUpdate.php; do
            source="$REPOSITORY_PATH/app/Console/Commands/$file"
            target="$PANEL_PATH/app/Console/Commands/$file"
            if [[ ! -f "$source" ]]; then
                printf 'Petal release is missing command %s.\n' "$file" >&2
                exit 1
            fi
            if [[ -f "$target" ]]; then
                cp -a "$target" "$MANAGER_BOOTSTRAP_BACKUP/$file"
            fi
            cp -a "$source" "$target"
        done
        LEGACY_COMMAND="$PANEL_PATH/app/Console/Commands/Petal.php"
        if [[ -f "$LEGACY_COMMAND" ]]; then
            cp -a "$LEGACY_COMMAND" "$MANAGER_BOOTSTRAP_BACKUP/Petal.php"
            rm -- "$LEGACY_COMMAND"
        fi
    else
    BOOTSTRAP_SCRIPT="$TEMP_ROOT/bootstrap.php"
    cat > "$BOOTSTRAP_SCRIPT" <<'PHP'
<?php

$repository = realpath($argv[1]);
$panel = realpath($argv[2]);
$commit = $argv[3];
if ($repository === false || $panel === false) {
    fwrite(STDERR, "Could not resolve Petal or panel directory.\n");
    exit(1);
}

$backupRoot = $panel . '/storage/app/petal/backups';
$pointer = $panel . '/storage/app/petal/stock-backup-current';
$petalAlreadyPresent = is_file($panel . '/config/petalTheme.php')
    || is_dir($panel . '/app/Http/Controllers/Admin/Petal');
$hasBackup = false;
if (is_file($pointer)) {
    $current = trim((string) file_get_contents($pointer));
    if (str_starts_with($current, 'storage/app/petal/backups/stock-')
        && !str_contains($current, '..') && !str_starts_with($current, '/')) {
        $manifestPath = $panel . '/' . $current . '/manifest.json';
        $manifest = is_file($manifestPath) ? json_decode((string) file_get_contents($manifestPath), true) : null;
        $hasBackup = is_array($manifest) && ($manifest['type'] ?? null) === 'stock';
    }
}

$sources = [
    ['app', 'app'],
    ['config', 'config'],
    ['petal/v1.0.0', ''],
];
$targets = [];
foreach ($sources as [$sourceName, $targetPrefix]) {
    $sourceRoot = $repository . '/' . $sourceName;
    if (!is_dir($sourceRoot)) {
        fwrite(STDERR, "Petal release is missing {$sourceName}.\n");
        exit(1);
    }
    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($sourceRoot, FilesystemIterator::SKIP_DOTS)
    );
    foreach ($iterator as $file) {
        if (!$file->isFile()) {
            continue;
        }
        $relative = substr($file->getPathname(), strlen($sourceRoot) + 1);
        $targetRelative = trim($targetPrefix . '/' . $relative, '/');
        if ($targetRelative === '.env' || str_starts_with($targetRelative, '.env/')
            || $targetRelative === 'storage' || str_starts_with($targetRelative, 'storage/')) {
            continue;
        }
        $targets[$targetRelative] = $file->getPathname();
    }
}
foreach (['package.json', 'yarn.lock', 'package-lock.json'] as $name) {
    if (is_file($panel . '/' . $name)) {
        $targets[$name] = $panel . '/' . $name;
    }
}
$assetsDirectory = $panel . '/public/assets';
if (is_dir($assetsDirectory)) {
    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($assetsDirectory, FilesystemIterator::SKIP_DOTS)
    );
    foreach ($iterator as $file) {
        if ($file->isFile()) {
            $relative = substr($file->getPathname(), strlen($panel) + 1);
            $targets[$relative] = $file->getPathname();
        }
    }
}
$legacyCommand = 'app/Console/Commands/Petal.php';
$targets[$legacyCommand] = $panel . '/' . $legacyCommand;

if (!$hasBackup && !$petalAlreadyPresent) {
    $backup = $backupRoot . '/stock-' . gmdate('Ymd-His') . '-' . bin2hex(random_bytes(3));
    if (!mkdir($backup . '/files', 0755, true) && !is_dir($backup . '/files')) {
        fwrite(STDERR, "Could not create the stock backup directory.\n");
        exit(1);
    }
    $manifest = [];
    foreach ($targets as $relative => $source) {
        if ($relative === $legacyCommand) {
            $manifest[$relative] = false;
            continue;
        }
        $target = $panel . '/' . $relative;
        $exists = is_file($target);
        $manifest[$relative] = $exists;
        if ($exists) {
            $destination = $backup . '/files/' . $relative;
            if (!is_dir(dirname($destination)) && !mkdir(dirname($destination), 0755, true) && !is_dir(dirname($destination))) {
                fwrite(STDERR, "Could not create backup directory for {$relative}.\n");
                exit(1);
            }
            if (!copy($target, $destination)) {
                fwrite(STDERR, "Could not back up {$relative}.\n");
                exit(1);
            }
        }
    }
    $data = ['type' => 'stock', 'created_at' => gmdate(DATE_ATOM), 'commit' => $commit, 'files' => $manifest];
    if (file_put_contents($backup . '/manifest.json', json_encode($data, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR)) === false) {
        fwrite(STDERR, "Could not write stock backup manifest.\n");
        exit(1);
    }
    if (!is_dir(dirname($pointer)) && !mkdir(dirname($pointer), 0755, true) && !is_dir(dirname($pointer))) {
        fwrite(STDERR, "Could not create Petal metadata directory.\n");
        exit(1);
    }
    file_put_contents($pointer, substr($backup, strlen($panel) + 1) . PHP_EOL);
    echo "Stock file backup created at {$backup}\n";
} elseif ($petalAlreadyPresent && !$hasBackup) {
    fwrite(STDERR, "Warning: existing Petal files have no original stock backup; uninstall will require an exact-version official panel archive.\n");
}

foreach (['app', 'config', 'petal/v1.0.0'] as $directory) {
    $source = $repository . '/' . $directory;
    $destination = $panel . '/' . $directory;
    if (!is_dir($destination) && !mkdir($destination, 0755, true) && !is_dir($destination)) {
        fwrite(STDERR, "Could not create {$directory} in panel root.\n");
        exit(1);
    }
    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($source, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::SELF_FIRST
    );
    foreach ($iterator as $entry) {
        $relative = substr($entry->getPathname(), strlen($source) + 1);
        $target = $destination . '/' . $relative;
        if ($entry->isDir()) {
            if (!is_dir($target) && !mkdir($target, 0755, true) && !is_dir($target)) {
                fwrite(STDERR, "Could not create directory {$target}.\n");
                exit(1);
            }
            continue;
        }
        if (!is_dir(dirname($target)) && !mkdir(dirname($target), 0755, true) && !is_dir(dirname($target))) {
            fwrite(STDERR, "Could not create directory for {$target}.\n");
            exit(1);
        }
        if (!copy($entry->getPathname(), $target)) {
            fwrite(STDERR, "Could not stage {$relative}.\n");
            exit(1);
        }
    }
}
if (is_file($panel . '/' . $legacyCommand)) {
    unlink($panel . '/' . $legacyCommand);
}
$metadataDirectory = $panel . '/storage/app/petal';
if (!is_dir($metadataDirectory) && !mkdir($metadataDirectory, 0755, true) && !is_dir($metadataDirectory)) {
    fwrite(STDERR, "Could not create Petal metadata directory.\n");
    exit(1);
}
file_put_contents($metadataDirectory . '/install.json', json_encode([
    'commit' => $commit,
    'staged_at' => gmdate(DATE_ATOM),
], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR));
PHP
    php "$BOOTSTRAP_SCRIPT" "$REPOSITORY_PATH" "$PANEL_PATH" "$REMOTE_VERSION"
    fi
fi

if [[ -n "$ACTION" ]]; then
    ARTISAN_ARGUMENTS=("--$ACTION")
else
    ARTISAN_ARGUMENTS=()
fi
if [[ "$FORCE" -eq 1 ]]; then
    ARTISAN_ARGUMENTS+=("--force")
fi
ARTISAN_ARGUMENTS+=("--branch=$BRANCH")

set +e
(
    cd "$PANEL_PATH"
    PETAL_REPOSITORY_DIR="$REPOSITORY_PATH" php artisan petal "${ARTISAN_ARGUMENTS[@]}"
)
STATUS=$?
set -e

if [[ "$MANAGER_ONLY_BOOTSTRAP" -eq 1 && "$STATUS" -ne 0 ]]; then
    for file in PetalManager.php PetalUpdate.php Petal.php; do
        if [[ -f "$MANAGER_BOOTSTRAP_BACKUP/$file" ]]; then
            cp -a "$MANAGER_BOOTSTRAP_BACKUP/$file" "$PANEL_PATH/app/Console/Commands/$file"
        fi
    done
    if [[ ! -f "$MANAGER_BOOTSTRAP_BACKUP/Petal.php" ]]; then
        rm -f -- "$PANEL_PATH/app/Console/Commands/Petal.php"
    fi
fi

exit "$STATUS"
