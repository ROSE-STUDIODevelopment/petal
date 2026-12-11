<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class PetalInstall extends Command
{
    private const FRONTEND_PACKAGES = [
        'md5',
        '@types/md5',
        'react-icons',
        '@dnd-kit/core',
        '@dnd-kit/sortable',
        '@dnd-kit/utilities',
        'react-colorful',
        'react-email-editor',
        'react-turnstile',
        'markdown-to-jsx',
        'ua-parser-js',
        '@types/ua-parser-js',
        'react-day-picker',
        'recharts',
        'jszip',
        'cronstrue',
        'i18next-browser-languagedetector',
    ];

    /** @var array<string, bool> */
    private array $installManifest = [];

    private string $installBackup = '';

    protected $signature = 'petal:install
        {--skip-build : Do not build the panel frontend}
        {--dry-run : Validate and print actions without changing files}
        {--force : Skip the confirmation prompt}';
    protected $description = 'Interactively install the Petal theme.';

    public function handle(): int
    {
        $this->showBanner();
        $checks = $this->checks();
        if (!$this->option('skip-build') && File::isFile(base_path('package.json'))) {
            $checks['Yarn is available for frontend dependencies'] = $this->commandExists('yarn');
        }
        $this->table(['Check', 'Status'], array_map(
            fn (string $name, bool $ok): array => [$name, $ok ? '<info>PASS</info>' : '<error>FAIL</error>'],
            array_keys($checks),
            array_values($checks)
        ));
        if (in_array(false, $checks, true)) {
            $this->error('Resolve the failed checks before installing.');
            return self::FAILURE;
        }
        $actions = [
            'Back up replaced files and install the local Petal release',
            'Run Petal database migrations',
            'Clear stale caches',
            'Warm application caches',
        ];
        if (!$this->option('skip-build')) {
            $actions[] = 'Install missing frontend dependencies';
            $actions[] = 'Build production frontend assets';
        }
        $this->table(['Step', 'Action'], array_map(
            fn (int $index, string $action): array => [$index + 1, $action],
            array_keys($actions),
            $actions
        ));
        if ($this->option('dry-run')) {
            $this->info('Validation succeeded. No files or settings were changed.');
            return self::SUCCESS;
        }
        if (!$this->option('force') && !$this->confirm('Continue with Petal installation?', true)) {
            $this->warn('Installation stopped before migrations or asset changes.');
            return self::SUCCESS;
        }
        $steps = [
            'Install local Petal release' => fn (): bool => $this->installLocalRelease(),
            'Run Petal migrations' => fn (): bool => $this->runArtisan(['migrate', '--force']),
            'Compile translation files' => fn (): bool => $this->runArtisan(['language:compile']),
            'Clear view cache' => fn (): bool => $this->runArtisan(['view:clear']),
            'Clear route cache' => fn (): bool => $this->runArtisan(['route:clear']),
            'Clear config cache' => fn (): bool => $this->runArtisan(['config:clear']),
        ];
        if (!$this->option('skip-build') && File::isFile(base_path('package.json'))) {
            $steps['Install missing frontend dependencies'] = fn (): bool => $this->installFrontendDependencies();
            $steps['Build production assets'] = fn (): bool => $this->runProcess(['yarn', 'build:production']);
        } elseif (!$this->option('skip-build')) {
            $this->warn('No package.json found; frontend build was skipped.');
        }
        $steps['Warm application caches'] = fn (): bool => $this->runArtisan(['optimize']);
        $stepCount = count($steps);
        $result = self::SUCCESS;
        try {
            foreach (array_values($steps) as $index => $step) {
                $this->line(sprintf('[%d/%d] %s', $index + 1, $stepCount, array_keys($steps)[$index]));
                if (!$step()) {
                    $this->error('Installation stopped because a step failed.');
                    $result = self::FAILURE;
                    break;
                }
            }
        } catch (\Throwable $exception) {
            $this->error('Installation failed: ' . $exception->getMessage());
            $result = self::FAILURE;
        } finally {
            if ($result !== self::SUCCESS && $this->installManifest !== []) {
                if (!$this->rollbackLocalRelease()) {
                    $this->error('Automatic installation rollback was incomplete.');
                }
                if (!$this->runArtisan(['optimize:clear'])) {
                    $this->error('Could not clear panel caches after installation rollback.');
                }
            }
            if (!$this->runArtisan(['up'])) {
                $this->error('Could not bring the panel out of maintenance mode.');
                $result = self::FAILURE;
            }
            if (!$this->fixPermissions()) {
                $this->error('Could not update panel storage and asset permissions.');
                $result = self::FAILURE;
            }
        }
        if ($result !== self::SUCCESS) {
            return $result;
        }
        $this->info('Petal installation completed.');
        $this->line('Open /admin/petal/theme to configure Petal.');
        return self::SUCCESS;
    }

    private function checks(): array
    {
        return [
            'PHP 8.2 or newer' => PHP_VERSION_ID >= 80200,
            'Pterodactyl artisan entry point' => File::isFile(base_path('artisan')),
            'Panel application directory' => File::isDirectory(app_path()),
            'Panel configuration directory' => File::isDirectory(config_path()),
            'Local Petal v1.0.0 package' => File::isDirectory(base_path('petal/v1.0.0')),
            'Petal theme configuration' => File::isFile(base_path('petal/v1.0.0/config/petalTheme.php')),
            'Petal logo asset' => File::isFile(base_path('petal/v1.0.0/public/petal/Petal.svg')),
            'Storage is writable' => is_writable(storage_path()),
            'Bootstrap cache is writable' => is_writable(base_path('bootstrap/cache')),
        ];
    }

    private function installLocalRelease(): bool
    {
        $source = realpath(base_path('petal/v1.0.0'));
        $panel = realpath(base_path());
        if ($source === false || $panel === false || !str_starts_with($source . DIRECTORY_SEPARATOR, $panel . DIRECTORY_SEPARATOR)) {
            $this->error('The local Petal release path is invalid.');
            return false;
        }

        $backup = storage_path('app/petal/install-backups/' . now()->format('Ymd-His') . '-' . bin2hex(random_bytes(3)));
        File::ensureDirectoryExists($backup);
        $manifest = [];
        foreach (File::allFiles($source) as $file) {
            $relative = $file->getRelativePathname();
            $normalized = str_replace(DIRECTORY_SEPARATOR, '/', $relative);
            if ($normalized === '.env' || str_starts_with($normalized, '.env/') ||
                $normalized === 'storage' || str_starts_with($normalized, 'storage/')) {
                continue;
            }
            $destination = base_path($relative);
            $manifest[$relative] = File::isFile($destination);
            if (!$manifest[$relative]) {
                continue;
            }
            $backupPath = $backup . DIRECTORY_SEPARATOR . $relative;
            File::ensureDirectoryExists(dirname($backupPath));
            if (!File::copy($destination, $backupPath)) {
                $this->error("Could not back up {$relative}; no Petal files were copied.");
                return false;
            }
        }
        foreach (['package.json', 'yarn.lock', 'package-lock.json'] as $relative) {
            $path = base_path($relative);
            if (!File::isFile($path)) {
                continue;
            }
            $manifest[$relative] = true;
            $backupPath = $backup . DIRECTORY_SEPARATOR . $relative;
            File::ensureDirectoryExists(dirname($backupPath));
            if (!File::copy($path, $backupPath)) {
                $this->error("Could not back up {$relative}; no Petal files were copied.");
                return false;
            }
        }
        $assets = base_path('public/assets');
        if (File::isDirectory($assets)) {
            foreach (File::allFiles($assets) as $file) {
                $relative = 'public/assets/' . $file->getRelativePathname();
                $manifest[$relative] = true;
                $backupPath = $backup . DIRECTORY_SEPARATOR . $relative;
                File::ensureDirectoryExists(dirname($backupPath));
                if (!File::copy($file->getPathname(), $backupPath)) {
                    $this->error("Could not back up {$relative}; no Petal files were copied.");
                    return false;
                }
            }
        }
        foreach (File::directories(resource_path('lang')) as $localeDirectory) {
            $compiledTranslations = $localeDirectory . DIRECTORY_SEPARATOR . 'dist';
            if (!File::isDirectory($compiledTranslations)) {
                continue;
            }
            foreach (File::allFiles($compiledTranslations) as $file) {
                $relative = 'resources/lang/' . basename($localeDirectory) . '/dist/' . $file->getRelativePathname();
                $manifest[$relative] = true;
                $backupPath = $backup . DIRECTORY_SEPARATOR . $relative;
                File::ensureDirectoryExists(dirname($backupPath));
                if (!File::copy($file->getPathname(), $backupPath)) {
                    $this->error("Could not back up {$relative}; no Petal files were copied.");
                    return false;
                }
            }
        }
        if (File::put(
            $backup . DIRECTORY_SEPARATOR . 'manifest.json',
            json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . PHP_EOL
        ) === false) {
            $this->error('Could not write the Petal install backup manifest.');
            return false;
        }
        $this->installManifest = $manifest;
        $this->installBackup = $backup;

        foreach (File::allFiles($source) as $file) {
            $relative = $file->getRelativePathname();
            $normalized = str_replace(DIRECTORY_SEPARATOR, '/', $relative);
            if ($normalized === '.env' || str_starts_with($normalized, '.env/') ||
                $normalized === 'storage' || str_starts_with($normalized, 'storage/')) {
                continue;
            }
            $destination = base_path($relative);
            File::ensureDirectoryExists(dirname($destination));
            if (!File::copy($file->getPathname(), $destination)) {
                $this->error("Could not install {$relative}.");
                return false;
            }
        }
        $this->info("Existing files were backed up to {$backup}.");
        return true;
    }

    private function rollbackLocalRelease(): bool
    {
        foreach ($this->installManifest as $relative => $existed) {
            $target = base_path($relative);
            if ($existed) {
                $backup = $this->installBackup . DIRECTORY_SEPARATOR . $relative;
                File::ensureDirectoryExists(dirname($target));
                if (!File::copy($backup, $target)) {
                    $this->error("Could not restore {$relative} from {$this->installBackup}.");
                    return false;
                }
            } elseif (File::isFile($target) && !File::delete($target)) {
                $this->error("Could not remove newly installed file {$relative}.");
                return false;
            }
        }
        $assets = base_path('public/assets');
        if (File::isDirectory($assets)) {
            foreach (File::allFiles($assets) as $file) {
                $relative = 'public/assets/' . $file->getRelativePathname();
                if (!array_key_exists($relative, $this->installManifest) && !File::delete($file->getPathname())) {
                    $this->error("Could not remove newly generated asset {$relative}.");
                    return false;
                }
            }
        }
        foreach (File::directories(resource_path('lang')) as $localeDirectory) {
            $compiledTranslations = $localeDirectory . DIRECTORY_SEPARATOR . 'dist';
            if (!File::isDirectory($compiledTranslations)) {
                continue;
            }
            $prefix = 'resources/lang/' . basename($localeDirectory) . '/dist/';
            foreach (File::allFiles($compiledTranslations) as $file) {
                $relative = $prefix . $file->getRelativePathname();
                if (!array_key_exists($relative, $this->installManifest) && !File::delete($file->getPathname())) {
                    $this->error("Could not remove newly compiled translation {$relative}.");
                    return false;
                }
            }
        }
        if (File::isFile(base_path('package.json')) && !$this->runProcess(['yarn', 'install'])) {
            $this->error('Could not restore the pre-install frontend dependency set.');
            return false;
        }

        $this->warn("The pre-install files were restored from {$this->installBackup}.");
        return true;
    }

    private function showBanner(): void
    {
        $this->line('<fg=magenta;options=bold>+----------------------------------+');
        $this->line('|       PETAL PANEL INSTALLER      |');
        $this->line('+----------------------------------+</>');
    }

    private function runArtisan(array $arguments): bool
    {
        return $this->runProcess(array_merge([PHP_BINARY, 'artisan'], $arguments));
    }

    private function runProcess(array $command): bool
    {
        $process = new Process($command, base_path());
        $process->setTimeout(1800);
        $process->run(function (string $type, string $buffer): void {
            $this->output->write($buffer);
        });
        if (!$process->isSuccessful()) {
            $this->error('Command failed: ' . implode(' ', $command));
            $this->output->write($process->getErrorOutput());
            return false;
        }
        return true;
    }

    private function commandExists(string $command): bool
    {
        $process = new Process([$command, '--version'], base_path());
        $process->setTimeout(10);
        try {
            $process->run();
        } catch (\Throwable) {
            return false;
        }
        return $process->isSuccessful();
    }

    private function installFrontendDependencies(): bool
    {
        $manifest = json_decode(File::get(base_path('package.json')), true);
        if (!is_array($manifest)) {
            $this->error('The panel package.json is invalid; frontend dependencies cannot be checked.');
            return false;
        }

        $installed = array_merge(
            array_keys($manifest['dependencies'] ?? []),
            array_keys($manifest['devDependencies'] ?? [])
        );
        $missing = array_values(array_diff(self::FRONTEND_PACKAGES, $installed));
        if ($missing !== []) {
            $this->line('Adding missing frontend packages: ' . implode(', ', $missing));
            if (!$this->runProcess(array_merge(['yarn', 'add'], $missing))) {
                return false;
            }
        } else {
            $this->info('All required Petal frontend packages are already declared.');
        }

        return $this->runProcess(['yarn', 'install']);
    }

    private function fixPermissions(): bool
    {
        $paths = ['storage', 'bootstrap/cache', 'public/assets'];
        $directories = array_values(array_filter(
            array_map(static fn (string $path): string => base_path($path), $paths),
            static fn (string $path): bool => File::isDirectory($path)
        ));
        if ($directories === []) {
            return true;
        }

        foreach (['www-data', 'nginx', 'apache', 'http'] as $user) {
            $lookup = new Process(['getent', 'passwd', $user], base_path());
            try {
                $lookup->run();
            } catch (\Throwable) {
                continue;
            }
            if (!$lookup->isSuccessful()) {
                continue;
            }

            $process = new Process(array_merge(['chown', '-R', $user . ':' . $user], $directories), base_path());
            $process->setTimeout(300);
            try {
                $process->run();
            } catch (\Throwable $exception) {
                $this->warn('Ownership update failed: ' . $exception->getMessage());
                break;
            }
            if ($process->isSuccessful()) {
                return true;
            }
            $this->warn("Could not assign ownership to {$user}; trying group-writable permissions.");
            break;
        }

        $process = new Process(array_merge(['chmod', '-R', 'ug+rwX'], $directories), base_path());
        $process->setTimeout(300);
        try {
            $process->run();
        } catch (\Throwable $exception) {
            $this->error('Permission command failed: ' . $exception->getMessage());
            return false;
        }
        if (!$process->isSuccessful()) {
            $this->output->write($process->getErrorOutput());
            return false;
        }

        return true;
    }
}
