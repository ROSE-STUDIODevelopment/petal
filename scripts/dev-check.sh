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

if php -r '
$translations = require "petal/v1.0.0/resources/lang/en/petal/account.php";
$required = [
    "update-email.title", "update-email.description", "update-email.change-email",
    "appearance.lightDarkMode-description", "appearance.display-mode",
    "appearance.display-mode-description", "appearance.normal", "appearance.compact",
    "appearance.panel-sounds-description", "appearance.privacy-mode-description",
    "appearance.animations", "appearance.animations-description",
    "sshKey.ssh-keys", "sshKey.create-ssh-key", "sshKey.create-new-ssh-key",
    "sshKey.name", "sshKey.fingerprint", "sshKey.created-at", "sshKey.createForm.upload-key",
];
foreach ($required as $path) {
    $value = $translations;
    foreach (explode(".", $path) as $segment) {
        $value = is_array($value) ? ($value[$segment] ?? null) : null;
    }
    if (!is_string($value) || $value === "") {
        fwrite(STDERR, "Missing English translation: {$path}\n");
        exit(1);
    }
}
'; then
    pass 'Account and appearance translation keys'
else
    fail 'Required account and appearance translations are missing'
fi

if php -r '
$translations = require "petal/v1.0.0/resources/lang/en/petal/navigation.php";
foreach (["account-settings", "general", "security", "ssh-keys", "api-keys", "activity"] as $key) {
    if (!isset($translations[$key]) || !is_string($translations[$key]) || $translations[$key] === "") {
        fwrite(STDERR, "Missing English navigation translation: {$key}\n");
        exit(1);
    }
}
'; then
    pass 'Account navigation translation keys'
else
    fail 'Required account navigation translations are missing'
fi

if php -r '
$resources = "petal/v1.0.0/resources";
$languageRoot = $resources . "/lang/en/petal";
$translations = [];
$files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($languageRoot));
foreach ($files as $file) {
    if (!$file->isFile() || $file->getExtension() !== "php") {
        continue;
    }

    $relative = substr($file->getPathname(), strlen($languageRoot) + 1);
    $namespace = "petal/" . substr($relative, 0, -4);
    $translations[$namespace] = require $file->getPathname();
}

$scripts = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($resources . "/scripts"));
foreach ($scripts as $file) {
    if (!$file->isFile() || !in_array($file->getExtension(), ["ts", "tsx"], true)) {
        continue;
    }

    $source = file_get_contents($file->getPathname());
    if (!preg_match("/useTranslation\\(\\s*[\x27\x22]([^\x27\x22]+)[\x27\x22]/", $source, $namespaceMatch)) {
        continue;
    }
    if (!preg_match_all("/\\bt\\(\\s*[\x27\x22]([^\x27\x22]+)[\x27\x22]/", $source, $keyMatches)) {
        continue;
    }

    foreach ($keyMatches[1] as $path) {
        $value = $translations[$namespaceMatch[1]] ?? null;
        foreach (explode(".", $path) as $segment) {
            $value = is_array($value) ? ($value[$segment] ?? null) : null;
        }
        if (!is_string($value) || $value === "") {
            fwrite(STDERR, "Missing English translation in {$file->getPathname()}: {$namespaceMatch[1]}:{$path}\n");
            exit(1);
        }
    }
}
'; then
    pass 'All static frontend translation calls resolve in English'
else
    fail 'A frontend translation call has no English fallback'
fi

if php -r '
$registry = file_get_contents("petal/v1.0.0/app/Services/Petal/AddonRegistry.php");
$registry = substr($registry, 0, strpos($registry, "public function catalog"));
$links = file_get_contents("petal/v1.0.0/resources/scripts/routers/addonLinks.ts");
$serverRoutes = file_get_contents("petal/v1.0.0/resources/scripts/routers/routes.ts");
preg_match_all("/^\s*\x27([^\x27]+)\x27\s*=>\s*\[/m", $registry, $registryMatches);
preg_match_all("/\{\s*id:\s*\x27([^\x27]+)\x27/", $links, $linkMatches);
preg_match_all("/path:\s*\x27([^\x27]+)\x27/", $serverRoutes, $routeMatches);
$registered = array_values(array_unique($registryMatches[1]));
$sidebar = array_values(array_unique($linkMatches[1]));
$declaredRoutes = array_values(array_unique($routeMatches[1]));
preg_match_all("/path:\s*\x27([^\x27]+)\x27/", $links, $sidebarPathMatches);
$sidebarPaths = array_values(array_unique($sidebarPathMatches[1]));
sort($registered);
sort($sidebar);
sort($declaredRoutes);
sort($sidebarPaths);
if ($registered !== $sidebar || array_diff($sidebarPaths, $declaredRoutes) !== []) {
    fwrite(STDERR, "Every registered addon must have a sidebar link and a matching server route.\n");
    exit(1);
}
$routes = file_get_contents("petal/v1.0.0/routes/api-client.php");
$minecraftRoutes = file_get_contents("petal/v1.0.0/routes/api-mcpack.php");
if (!str_contains($routes, "include __DIR__.\x27/api-mcpack.php\x27;") ||
    !str_contains($minecraftRoutes, "/plugins") ||
    !str_contains($minecraftRoutes, "/mods") ||
    !str_contains($minecraftRoutes, "/modpacks") ||
    !str_contains($minecraftRoutes, "/datapacks")) {
    fwrite(STDERR, "Minecraft Marketplace API routes are not registered.\n");
    exit(1);
}
'; then
    pass 'Addon registry, sidebar routes, and Minecraft Marketplace API routes match'
else
    fail 'Addon routing is incomplete or inconsistent'
fi

if cmp -s config/petalTheme.php petal/v1.0.0/config/petalTheme.php; then
    pass 'Root and release Petal theme configs match'
else
    fail 'Root and release Petal theme configs differ'
fi

if php -r '
function env($key, $default = null) { return $default; }
$config = require "config/petalTheme.php";
$presets = $config["presets"] ?? [];
if (count($presets) < 15) {
    fwrite(STDERR, "Expected at least 15 built-in theme presets.\n");
    exit(1);
}
foreach ($presets as $name => $tokens) {
    foreach (["primary", "surface", "glass", "accent"] as $token) {
        if (!isset($tokens[$token]) || !preg_match("/^#[0-9a-f]{6}$/i", $tokens[$token])) {
            fwrite(STDERR, "Invalid {$token} token in preset {$name}.\n");
            exit(1);
        }
    }
}
'; then
    pass 'Built-in theme preset palettes'
else
    fail 'A built-in theme preset is incomplete or invalid'
fi

if [[ -f LICENSE && -f petal/v1.0.0/LICENSE ]] &&
    cmp -s LICENSE petal/v1.0.0/LICENSE &&
    grep -q 'may advertise, distribute, sublicense, and sell Petal Theme' LICENSE &&
    ! grep -qi 'non-compete restriction' LICENSE; then
    pass 'Petal commercial distribution license'
else
    fail 'Petal root and release licenses are missing, inconsistent, or restrict distribution'
fi

if grep -R -n -E "@yield[[:space:]]*\([[:space:]]*[\"'][^\"']*\.(wrappers|introduction|navigation|sidenav|lib|cache|import)[\"']" \
    petal/v1.0.0/resources/views; then
    fail 'Third-party layout extension hooks remain in Petal views'
else
    pass 'Petal views use stock layout sections'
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
