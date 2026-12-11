<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\Process\Process;
use Throwable;

class PetalManager extends Command
{
    protected $signature = 'petal
        {--install : Install Petal}
        {--update : Update Petal}
        {--uninstall : Restore stock panel files and remove Petal}
        {--repair : Rebuild assets and repair permissions}
        {--doctor : Run Petal diagnostics}
        {--preset= : Switch to a Petal preset}
        {--branch=main : Branch used for Petal updates}
        {--force : Skip confirmation prompts}';
    protected $description = 'Interactive Petal theme manager.';

    public function handle(): int
    {
        $actionOptions = ['install', 'update', 'uninstall', 'repair', 'doctor'];
        $selected = array_values(array_filter(
            $actionOptions,
            fn (string $option): bool => (bool) $this->option($option)
        ));
        if (count($selected) > 1 || ($this->option('preset') && $selected !== [])) {
            $this->error('Choose only one Petal action at a time.');
            return self::INVALID;
        }
        if ($this->option('preset')) {
            return $this->call('petal:theme', ['--preset' => $this->option('preset')]);
        }
        if ($selected !== []) {
            return $this->runAction($selected[0]);
        }
        if (!$this->input->isInteractive()) {
            $this->error('Run `php artisan petal --install`, `--update`, `--uninstall`, `--repair`, or `--doctor` in non-interactive mode.');
            return self::INVALID;
        }

        $this->showBanner();
        while (true) {
            $choice = $this->choice('Choose an action:', [
                '1' => 'Install Petal',
                '2' => 'Update Petal',
                '3' => 'Repair / Rebuild',
                '4' => 'Theme Presets & Doctor',
                '5' => 'Uninstall',
                '0' => 'Exit',
            ], '0');

            $result = match ($choice) {
                'Install Petal' => $this->runAction('install'),
                'Update Petal' => $this->runAction('update'),
                'Repair / Rebuild' => $this->runAction('repair'),
                'Theme Presets & Doctor' => $this->themeAndDiagnostics(),
                'Uninstall' => $this->runAction('uninstall'),
                'Exit' => self::SUCCESS,
                default => self::INVALID,
            };
            if ($choice === 'Exit') {
                return self::SUCCESS;
            }
            if ($result !== self::SUCCESS) {
                $this->warn('Action failed.');
            }
            $this->newLine();
        }
    }

    private function runAction(string $action): int
    {
        return match ($action) {
            'install' => $this->installPetal(),
            'update' => $this->updatePetal(),
            'uninstall' => $this->uninstallPetal(),
            'repair' => $this->repairPetal(),
            'doctor' => $this->call('petal:doctor'),
            default => self::INVALID,
        };
    }

    private function installPetal(): int
    {
        $checks = $this->preflightChecks();
        $failed = false;
        foreach ($checks as $name => $passed) {
            $this->line(sprintf('  %s %s', $passed ? '<info>PASS</info>' : '<error>FAIL</error>', $name));
            $failed = $failed || !$passed;
        }
        if ($failed) {
            $this->error('Resolve the failed pre-flight checks before installing Petal.');
            return self::FAILURE;
        }

        if (!$this->confirmAction('Install Petal and back up the panel files it replaces?')) {
            return self::SUCCESS;
        }

        $repository = $this->repositoryPath();
        if ($repository === null) {
            $this->error('Petal release files are unavailable. Run petal.sh or provide petal/v1.0.0 in the panel root.');
            return self::FAILURE;
        }
        if (!$this->hasValidStockBackup() && !$this->isPetalInstalled()) {
            $backup = $this->createStockBackup($repository);
            if ($backup === null) {
                return self::FAILURE;
            }
            $this->info("Stock panel backup created: {$backup}");
        } elseif (!$this->hasValidStockBackup()) {
            $this->warn('No original stock backup is available. Uninstall will require a matching official panel release archive.');
        }

        $backup = $this->currentStockBackup();
        if (!$this->stageRepository($repository)) {
            $this->rollbackInstall($backup);
            return self::FAILURE;
        }

        $arguments = ['--force' => true];
        $status = $this->call('petal:install', $arguments);
        if ($status === self::SUCCESS) {
            $this->writeInstallMetadata($repository);
            $this->info('Petal installation completed.');
        } else {
            $this->rollbackInstall($backup);
        }

        return $status;
    }

    private function rollbackInstall(?string $backup): void
    {
        if ($backup === null) {
            $this->warn('No trusted stock snapshot was available for automatic install rollback.');
            return;
        }
        if (!$this->restoreStockBackup($backup)) {
            $this->error("Install rollback failed; review the snapshot at {$backup}.");
            return;
        }
        foreach (['view:clear', 'route:clear', 'config:clear', 'optimize:clear', 'up'] as $command) {
            if ($this->call($command) !== self::SUCCESS) {
                $this->error("Rollback could not complete {$command}.");
            }
        }
        $this->warn('Petal installation failed; panel files were restored from the stock snapshot.');
    }

    private function updatePetal(): int
    {
        return $this->call('petal:update', [
            '--branch' => (string) $this->option('branch'),
            '--force' => (bool) $this->option('force'),
        ]);
    }

    private function repairPetal(): int
    {
        $backup = $this->currentStockBackup();
        $repository = $this->repositoryPath();
        if ($repository !== null && !$this->stageRepository($repository)) {
            $this->rollbackInstall($backup);
            return self::FAILURE;
        }
        $status = $this->call('petal:install', ['--force' => true]);
        if ($status !== self::SUCCESS) {
            $this->rollbackInstall($backup);
            return $status;
        }
        if ($this->call('optimize:clear') !== self::SUCCESS || $this->call('up') !== self::SUCCESS) {
            return self::FAILURE;
        }

        return $this->call('petal:doctor');
    }

    private function uninstallPetal(): int
    {
        if (!$this->confirmAction('Restore stock panel files and remove Petal? Database tables and server data will be left untouched.')) {
            return self::SUCCESS;
        }

        $backup = $this->currentStockBackup();
        if ($backup !== null) {
            if (!$this->restoreStockBackup($backup)) {
                return self::FAILURE;
            }
            $this->info("Restored stock files from {$backup}.");
        } else {
            $this->warn('No stock file backup was found. Attempting an exact-version official Pterodactyl release restore.');
            if (!$this->restoreMatchingRelease()) {
                return self::FAILURE;
            }
        }

        $releaseDirectory = base_path('petal/v1.0.0');
        if (File::isDirectory($releaseDirectory)) {
            File::deleteDirectory($releaseDirectory);
        }
        $this->removeInstallMetadata();

        foreach (['view:clear', 'route:clear', 'config:clear', 'optimize:clear'] as $command) {
            if ($this->call($command) !== self::SUCCESS) {
                $this->error("Could not run {$command} after restoring stock files.");
                return self::FAILURE;
            }
        }
        if (File::isFile(base_path('package.json'))) {
            if (!$this->executeShellCommand(['yarn', 'install'], 1800) ||
                !$this->executeShellCommand(['yarn', 'build:production'], 1800)) {
                $this->error('Stock frontend assets could not be rebuilt.');
                return self::FAILURE;
            }
        }
        if ($this->call('up') !== self::SUCCESS || $this->call('queue:restart') !== self::SUCCESS) {
            return self::FAILURE;
        }
        if (!$this->fixPermissions()) {
            return self::FAILURE;
        }

        $this->info('Petal was removed. Database and server data were not modified.');
        return self::SUCCESS;
    }

    private function themeAndDiagnostics(): int
    {
        $status = $this->call('petal:doctor');
        if (!$this->confirm('Switch the active Petal preset now?', false)) {
            return $status;
        }
        $presets = array_keys(config('petalTheme.presets', []));
        if (Schema::hasTable('petal_settings')) {
            $saved = DB::table('petal_settings')->where('key', 'theme')->value('value');
            $saved = is_string($saved) ? json_decode($saved, true) : [];
            $customPresets = is_array($saved) && is_array($saved['custom_presets'] ?? null)
                ? array_keys($saved['custom_presets'])
                : [];
            $presets = array_values(array_unique(array_merge($presets, $customPresets)));
        }
        if ($presets === []) {
            $this->error('No Petal presets are configured.');
            return self::FAILURE;
        }

        $preset = $this->choice('Select a preset:', $presets, config('petalTheme.preset', $presets[0]));
        $switchStatus = $this->call('petal:theme', ['--preset' => $preset]);

        return $status === self::SUCCESS ? $switchStatus : $status;
    }

    /**
     * @return array<string, bool>
     */
    private function preflightChecks(): array
    {
        $database = false;
        try {
            DB::connection()->getPdo();
            $database = true;
        } catch (Throwable) {
            $database = false;
        }

        $checks = [
            'PHP 8.2 or newer' => PHP_VERSION_ID >= 80200,
            'Panel artisan entry point' => File::isFile(base_path('artisan')),
            'Node.js available' => $this->commandExists('node'),
            'Yarn available' => $this->commandExists('yarn'),
            'Storage writable' => is_writable(storage_path()),
            'Bootstrap cache writable' => is_writable(base_path('bootstrap/cache')),
            'Database connection available' => $database,
        ];
        if (File::isDirectory(base_path('petal/v1.0.0'))) {
            $checks['Petal release staged'] = true;
        } else {
            $checks['Petal release staged'] = $this->repositoryPath() !== null;
        }

        return $checks;
    }

    private function repositoryPath(): ?string
    {
        $provided = getenv('PETAL_REPOSITORY_DIR');
        if (is_string($provided) && $provided !== '' && File::isDirectory($provided)) {
            return realpath($provided) ?: null;
        }

        $local = realpath(base_path());
        if ($local !== false && File::isDirectory($local . '/petal/v1.0.0')) {
            return $local;
        }

        return null;
    }

    private function stageRepository(string $repository): bool
    {
        foreach (['app', 'config', 'petal/v1.0.0'] as $path) {
            if (!File::isDirectory($repository . DIRECTORY_SEPARATOR . $path)) {
                $this->error("Petal release is missing {$path}.");
                return false;
            }
        }

        foreach (['app', 'config', 'petal/v1.0.0'] as $path) {
            $source = $repository . DIRECTORY_SEPARATOR . $path;
            $destination = base_path($path);
            if (!$this->copyDirectorySafely($source, $destination)) {
                $this->error("Could not stage Petal {$path} files.");
                return false;
            }
        }
        $legacyCommand = app_path('Console/Commands/Petal.php');
        if (File::isFile($legacyCommand) && !File::delete($legacyCommand)) {
            $this->error('Could not replace the legacy Petal command with the interactive manager.');
            return false;
        }

        return true;
    }

    private function createStockBackup(string $repository): ?string
    {
        $files = $this->collectManagedFiles($repository);
        if ($files === []) {
            $this->error('No Petal-managed files were found to back up.');
            return null;
        }
        foreach (['package.json', 'yarn.lock', 'package-lock.json'] as $manifest) {
            $path = base_path($manifest);
            if (File::isFile($path)) {
                $files[$path] = $path;
            }
        }
        $assets = base_path('public/assets');
        if (File::isDirectory($assets)) {
            foreach (File::allFiles($assets) as $file) {
                $files[$file->getPathname()] = $file->getPathname();
            }
        }
        $timestamp = now()->format('Ymd-His') . '-' . bin2hex(random_bytes(3));
        $directory = storage_path('app/petal/backups/stock-' . $timestamp);
        File::ensureDirectoryExists($directory);
        $manifest = [];
        $legacyRelative = $this->safeRelativePath(app_path('Console/Commands/Petal.php'));
        if ($legacyRelative !== null) {
            $manifest[$legacyRelative] = false;
        }
        foreach (array_keys($files) as $target) {
            $relative = $this->safeRelativePath($target);
            if ($relative === null) {
                $this->error("Refusing to back up a protected or external path: {$target}");
                return null;
            }
            $existed = File::isFile($target);
            $manifest[$relative] = $existed;
            if (!$existed) {
                continue;
            }
            $destination = $directory . DIRECTORY_SEPARATOR . 'files' . DIRECTORY_SEPARATOR . $relative;
            File::ensureDirectoryExists(dirname($destination));
            if (!File::copy($target, $destination)) {
                $this->error("Could not back up {$relative}.");
                return null;
            }
        }

        $data = [
            'type' => 'stock',
            'created_at' => now()->toIso8601String(),
            'files' => $manifest,
        ];
        if (File::put($directory . '/manifest.json', json_encode($data, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR)) === false) {
            $this->error('Could not write the stock backup manifest.');
            return null;
        }
        $relativeDirectory = substr($directory, strlen(rtrim(base_path(), DIRECTORY_SEPARATOR)) + 1);
        if (File::put(storage_path('app/petal/stock-backup-current'), $relativeDirectory . PHP_EOL) === false) {
            $this->error('Could not record the current stock backup.');
            return null;
        }

        return $directory;
    }

    private function copyDirectorySafely(string $source, string $destination): bool
    {
        foreach (File::allFiles($source) as $file) {
            $relative = str_replace(DIRECTORY_SEPARATOR, '/', $file->getRelativePathname());
            if ($relative === '.env' || str_starts_with($relative, '.env/') ||
                $relative === 'storage' || str_starts_with($relative, 'storage/')) {
                continue;
            }
            $target = $destination . DIRECTORY_SEPARATOR . $file->getRelativePathname();
            File::ensureDirectoryExists(dirname($target));
            if (!File::copy($file->getPathname(), $target)) {
                return false;
            }
        }

        return true;
    }

    /**
     * @return array<string, string>
     */
    /**
     * @return array<string, string>
     */
    private function collectManagedFiles(string $repository): array
    {
        $mappings = [
            [$repository . '/app', base_path('app')],
            [$repository . '/config', base_path('config')],
            [$repository . '/petal/v1.0.0', base_path()],
        ];
        $files = [];
        foreach ($mappings as [$source, $destination]) {
            if (!File::isDirectory($source)) {
                continue;
            }
            foreach (File::allFiles($source) as $file) {
                $relative = $file->getRelativePathname();
                $target = rtrim($destination, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $relative;
                if ($this->safeRelativePath($target) === null) {
                    continue;
                }
                $files[$target] = $file->getPathname();
            }
        }

        return $files;
    }

    private function currentStockBackup(): ?string
    {
        $pointer = storage_path('app/petal/stock-backup-current');
        if (!File::isFile($pointer)) {
            return null;
        }
        $relative = trim((string) File::get($pointer));
        if (!str_starts_with($relative, 'storage/app/petal/backups/stock-') ||
            str_contains($relative, '..') || str_starts_with($relative, '/')) {
            return null;
        }
        $directory = base_path($relative);
        $backupRoot = realpath(storage_path('app/petal/backups'));
        $resolvedDirectory = realpath($directory);
        if ($backupRoot === false || $resolvedDirectory === false ||
            !str_starts_with($resolvedDirectory . DIRECTORY_SEPARATOR, $backupRoot . DIRECTORY_SEPARATOR)) {
            return null;
        }
        $manifest = $directory . '/manifest.json';
        if (!File::isFile($manifest)) {
            return null;
        }
        $data = json_decode((string) File::get($manifest), true);

        return is_array($data) && ($data['type'] ?? null) === 'stock' && is_array($data['files'] ?? null)
            ? $directory
            : null;
    }

    private function hasValidStockBackup(): bool
    {
        return $this->currentStockBackup() !== null;
    }

    private function restoreStockBackup(string $directory): bool
    {
        $data = json_decode((string) File::get($directory . '/manifest.json'), true);
        if (!is_array($data) || !is_array($data['files'] ?? null)) {
            $this->error('The stock backup manifest is invalid.');
            return false;
        }
        foreach ($data['files'] as $relative => $existed) {
            if (!is_string($relative) || $this->safeRelativePath(base_path($relative)) === null) {
                $this->error('The stock backup contains an unsafe path.');
                return false;
            }
            $backup = $directory . '/files/' . $relative;
            if ($existed && !File::isFile($backup)) {
                $this->error("A required stock backup file is missing: {$relative}");
                return false;
            }
        }
        foreach ($data['files'] as $relative => $existed) {
            $target = base_path($relative);
            if ($existed) {
                File::ensureDirectoryExists(dirname($target));
                if (!File::copy($directory . '/files/' . $relative, $target)) {
                    $this->error("Could not restore {$relative}.");
                    return false;
                }
            } elseif (File::isFile($target) && !File::delete($target)) {
                $this->error("Could not remove Petal-added file {$relative}.");
                return false;
            }
        }

        return true;
    }

    private function restoreMatchingRelease(): bool
    {
        $repository = $this->repositoryPath();
        if ($repository === null) {
            $this->error('Petal release files are unavailable; run petal.sh so it can fetch the release safely.');
            return false;
        }
        $version = $this->panelVersion();
        if ($version === null) {
            $this->error('Could not determine an exact Pterodactyl version. No release was downloaded or modified.');
            return false;
        }
        $url = "https://github.com/pterodactyl/panel/archive/refs/tags/v{$version}.tar.gz";
        $temporary = sys_get_temp_dir() . '/petal-stock-' . bin2hex(random_bytes(8));
        $extract = $temporary . '/extract';
        File::ensureDirectoryExists($extract);

        try {
            $archive = $temporary . '/panel.tar.gz';
            if (!$this->executeShellCommand([
                'curl',
                '--fail',
                '--location',
                '--silent',
                '--show-error',
                '--output',
                $archive,
                $url,
            ], 600)) {
                return false;
            }
            $listing = new Process(['tar', '-tzf', $archive], base_path());
            $listing->setTimeout(300);
            $listing->run();
            if (!$listing->isSuccessful()) {
                $this->error('Could not inspect the official panel archive.');
                return false;
            }
            foreach (preg_split('/\R/', trim($listing->getOutput())) ?: [] as $entry) {
                if ($entry === '' || str_starts_with($entry, '/') ||
                    in_array('..', explode('/', trim($entry, '/')), true)) {
                    $this->error('The official archive contains an unsafe path; refusing to extract it.');
                    return false;
                }
            }
            if (!$this->executeShellCommand([
                'tar',
                '-xzf',
                $archive,
                '-C',
                $extract,
                '--no-same-owner',
                '--no-same-permissions',
            ], 600)) {
                return false;
            }

            $roots = File::directories($extract);
            if (count($roots) !== 1) {
                $this->error('The official archive layout was not recognized.');
                return false;
            }
            $stockRoot = realpath($roots[0]);
            if ($stockRoot === false || !$this->restoreManagedFromRelease($repository, $stockRoot)) {
                return false;
            }
        } catch (Throwable $exception) {
            $this->error('Could not restore the matching official panel release: ' . $exception->getMessage());
            return false;
        } finally {
            File::deleteDirectory($temporary);
        }

        return true;
    }

    private function restoreManagedFromRelease(string $repository, string $stockRoot): bool
    {
        $targets = array_keys($this->collectManagedFiles($repository));
        foreach (['package.json', 'yarn.lock', 'package-lock.json', 'app/Console/Commands/Petal.php'] as $relative) {
            $targets[] = base_path($relative);
        }
        foreach (array_unique($targets) as $target) {
            $relative = $this->safeRelativePath($target);
            if ($relative === null) {
                continue;
            }
            $source = $stockRoot . DIRECTORY_SEPARATOR . $relative;
            $resolved = realpath($source);
            if ($resolved !== false && str_starts_with($resolved, $stockRoot . DIRECTORY_SEPARATOR) && File::isFile($resolved)) {
                File::ensureDirectoryExists(dirname($target));
                if (!File::copy($resolved, $target)) {
                    $this->error("Could not restore stock file {$relative}.");
                    return false;
                }
            } elseif (File::isFile($target) && !File::delete($target)) {
                $this->error("Could not remove Petal file {$relative}.");
                return false;
            }
        }

        return true;
    }

    private function panelVersion(): ?string
    {
        $version = config('app.version');
        if (!is_string($version) || !preg_match('/^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/', $version)) {
            $composer = base_path('composer.json');
            $data = File::isFile($composer) ? json_decode((string) File::get($composer), true) : null;
            $version = is_array($data) ? ($data['version'] ?? null) : null;
        }
        if (is_string($version) && preg_match('/^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/', $version)) {
            return $version;
        }

        $process = new Process(['git', 'describe', '--tags', '--exact-match'], base_path());
        try {
            $process->run();
        } catch (Throwable) {
            return null;
        }
        if ($process->isSuccessful() && preg_match('/^v?(\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?)$/', trim($process->getOutput()), $matches)) {
            return $matches[1];
        }

        return null;
    }

    private function safeRelativePath(string $path): ?string
    {
        $base = rtrim(base_path(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
        if (!str_starts_with($path, $base)) {
            return null;
        }
        $relative = str_replace(DIRECTORY_SEPARATOR, '/', substr($path, strlen($base)));
        if ($relative === '' || str_starts_with($relative, '/') ||
            in_array('..', explode('/', $relative), true) ||
            $relative === '.env' || str_starts_with($relative, '.env/') ||
            $relative === 'storage' || str_starts_with($relative, 'storage/')) {
            return null;
        }

        return $relative;
    }

    private function writeInstallMetadata(string $repository): void
    {
        $commit = $this->repositoryCommit($repository);
        $directory = storage_path('app/petal');
        File::ensureDirectoryExists($directory);
        File::put($directory . '/install.json', json_encode([
            'installed_at' => now()->toIso8601String(),
            'commit' => $commit,
        ], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR));
    }

    private function removeInstallMetadata(): void
    {
        foreach (['install.json', 'stock-backup-current'] as $file) {
            $path = storage_path('app/petal/' . $file);
            if (File::isFile($path)) {
                File::delete($path);
            }
        }
    }

    private function repositoryCommit(string $repository): ?string
    {
        $process = new Process(['git', '-C', $repository, 'rev-parse', '--short', 'HEAD'], base_path());
        try {
            $process->run();
        } catch (Throwable) {
            return null;
        }

        return $process->isSuccessful() ? trim($process->getOutput()) : null;
    }

    private function isPetalInstalled(): bool
    {
        return File::isFile(config_path('petalTheme.php')) ||
            File::isDirectory(app_path('Http/Controllers/Admin/Petal')) ||
            Schema::hasTable('petal_settings');
    }

    /**
     * @return array<string, bool>
     */
    private function preflightChecksForDoctor(): array
    {
        $database = false;
        try {
            DB::connection()->getPdo();
            $database = Schema::hasTable('petal_settings');
        } catch (Throwable) {
            $database = false;
        }

        $preset = config('petalTheme.preset');
        return [
            'Petal settings database table' => $database,
            'Storage writable' => is_writable(storage_path()),
            'Bootstrap cache writable' => is_writable(base_path('bootstrap/cache')),
            'Compiled panel assets present' => File::isDirectory(base_path('public/assets')) &&
                count(File::files(base_path('public/assets'))) > 0,
            'Active preset configured' => is_string($preset) &&
                array_key_exists($preset, config('petalTheme.presets', [])),
        ];
    }

    private function showBanner(): void
    {
        $this->line('<fg=magenta;options=bold>+----------------------------------+');
        $this->line('|       PETAL THEME MANAGER        |');
        $this->line('+----------------------------------+</>');
        foreach ($this->preflightChecksForDoctor() as $name => $passed) {
            $this->line(sprintf('  %s %s', $passed ? '<info>PASS</info>' : '<comment>CHECK</comment>', $name));
        }
    }

    private function confirmAction(string $question): bool
    {
        if ($this->option('force')) {
            return true;
        }
        if (!$this->input->isInteractive()) {
            $this->error('This action requires an interactive confirmation or --force.');
            return false;
        }

        return $this->confirm($question, false);
    }

    private function commandExists(string $command): bool
    {
        $process = new Process(['sh', '-lc', 'command -v ' . escapeshellarg($command)], base_path());
        try {
            $process->run();
        } catch (Throwable) {
            return false;
        }

        return $process->isSuccessful();
    }

    private function executeShellCommand(array $command, int $timeout): bool
    {
        $process = new Process($command, base_path());
        $process->setTimeout($timeout);
        try {
            $process->run(fn (string $type, string $buffer) => $this->output->write($buffer));
        } catch (Throwable $exception) {
            $this->error($exception->getMessage());
            return false;
        }
        if (!$process->isSuccessful()) {
            $this->output->write($process->getErrorOutput());
            return false;
        }

        return true;
    }

    private function fixPermissions(): bool
    {
        $directories = array_values(array_filter(
            ['storage', 'bootstrap/cache', 'public/assets'],
            static fn (string $path): bool => File::isDirectory(base_path($path))
        ));
        if ($directories === []) {
            return true;
        }
        foreach (['www-data', 'nginx', 'apache', 'http'] as $user) {
            if (!$this->commandExists('getent')) {
                break;
            }
            $lookup = new Process(['getent', 'passwd', $user], base_path());
            try {
                $lookup->run();
            } catch (Throwable) {
                continue;
            }
            if ($lookup->isSuccessful() && $this->executeShellCommand(array_merge(['chown', '-R', $user . ':' . $user], $directories), 300)) {
                return true;
            }
        }

        return $this->executeShellCommand(array_merge(['chmod', '-R', 'ug+rwX'], $directories), 300);
    }
}
