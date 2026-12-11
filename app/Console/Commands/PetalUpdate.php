<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\Process\Process;
use Throwable;

class PetalUpdate extends Command
{
    private const REPOSITORY = 'https://github.com/Axolqt/petal.git';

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

    protected $signature = 'petal:update
        {--force : Run without an update confirmation prompt}
        {--branch=main : Git branch to fetch}';
    protected $description = 'Back up and update the Petal release, rebuild assets, and refresh the panel.';

    /** @var array<string, bool> */
    private array $fileManifest = [];

    /** @var array<int, array<string, mixed>> */
    private array $settingsSnapshot = [];

    private string $backupDirectory;

    public function handle(): int
    {
        $branch = (string) $this->option('branch');
        if ($branch === '' || str_starts_with($branch, '-') || !preg_match('/^[A-Za-z0-9._\/-]+$/', $branch)) {
            $this->error('Invalid Git branch name.');
            return self::FAILURE;
        }

        $backupDirectory = storage_path('app/petal/backups');
        File::ensureDirectoryExists($backupDirectory);
        $timestamp = now()->format('Ymd-His') . '-' . bin2hex(random_bytes(3));
        $this->backupDirectory = $backupDirectory . DIRECTORY_SEPARATOR . 'update-' . $timestamp;
        File::ensureDirectoryExists($this->backupDirectory);
        $settingsFile = $backupDirectory . DIRECTORY_SEPARATOR . 'petal-settings-' . $timestamp . '.json';
        $temporaryDirectory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'petal-update-' . bin2hex(random_bytes(8));

        try {
            $this->settingsSnapshot = $this->settings();
            $snapshot = [
                'exported_at' => now()->toIso8601String(),
                'branch' => $branch,
                'config' => config('petalTheme'),
                'settings' => $this->settingsSnapshot,
            ];
            if (File::put($settingsFile, json_encode($snapshot, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . PHP_EOL) === false) {
                throw new \RuntimeException("Could not write the Petal settings backup: {$settingsFile}");
            }
            $this->info("Settings backup created: {$settingsFile}");

            if (!$this->executeShellCommand(['git', 'clone', '--quiet', '--depth', '1', '--branch', $branch, self::REPOSITORY, $temporaryDirectory], 600)) {
                throw new \RuntimeException('Could not fetch the Petal repository.');
            }

            $repository = $temporaryDirectory;
            $files = array_merge(
                $this->collectFiles($repository . '/petal/v1.0.0', base_path()),
                $this->collectFiles($repository . '/petal/v1.0.0', base_path('petal/v1.0.0')),
                $this->collectFiles($repository . '/app/Console/Commands', base_path('app/Console/Commands')),
                $this->collectFiles([$repository . '/config/petalTheme.php'], base_path('config'))
            );
            $backupOnly = $this->existingFiles([
                base_path('package.json'),
                base_path('yarn.lock'),
                base_path('package-lock.json'),
                base_path('public/assets'),
                ...array_map(
                    static fn (string $directory): string => $directory . DIRECTORY_SEPARATOR . 'dist',
                    File::directories(base_path('resources/lang'))
                ),
            ]);
            $this->backupFiles($files, $backupOnly);
            $this->deployFiles($files);

            if (File::isFile(base_path('package.json'))) {
                if (!$this->ensureFrontendDependencies()) {
                    throw new \RuntimeException('Petal frontend dependency installation failed.');
                }
            } else {
                $this->warn('No panel package.json found; frontend dependency installation and build were skipped.');
            }

            if (!$this->runArtisan(['migrate', '--force'])) {
                throw new \RuntimeException('Database migrations failed.');
            }
            if (!$this->runArtisan(['language:compile'])) {
                throw new \RuntimeException('Translation compilation failed.');
            }

            if (File::isFile(base_path('package.json'))) {
                if (!$this->executeShellCommand(['yarn', 'build:production'], 1800)) {
                    throw new \RuntimeException('The production frontend build failed.');
                }
            }
            foreach (['optimize:clear', 'optimize', 'queue:restart'] as $command) {
                if (!$this->runArtisan([$command])) {
                    throw new \RuntimeException("The artisan command {$command} failed.");
                }
            }
            if (!$this->runArtisan(['up'])) {
                throw new \RuntimeException('Could not bring the panel out of maintenance mode.');
            }
            if (!$this->fixPermissions()) {
                throw new \RuntimeException('Could not update panel storage and asset permissions.');
            }
            $this->writeInstallMetadata($temporaryDirectory);

            $this->info("Petal update completed. File rollback data: {$this->backupDirectory}");
            return self::SUCCESS;
        } catch (Throwable $exception) {
            $this->error('Petal update failed: ' . $exception->getMessage());
            try {
                $this->restoreFiles();
                $this->restoreSettings();
                $this->error('The pre-update files and saved Petal settings were restored.');
            } catch (Throwable $rollbackException) {
                $this->error('Automatic rollback was incomplete: ' . $rollbackException->getMessage());
                $this->error("Review rollback data at {$this->backupDirectory}.");
            }
            if (!$this->runArtisan(['optimize:clear'])) {
                $this->error('Could not clear panel caches after rollback.');
            }
            if (!$this->runArtisan(['up'])) {
                $this->error('Could not bring the panel out of maintenance mode after rollback.');
            }
            $this->fixPermissions();
            return self::FAILURE;
        } finally {
            if (File::isDirectory($temporaryDirectory)) {
                File::deleteDirectory($temporaryDirectory);
            }
        }
    }

    /**
     * @param string|array<int, string> $source
     * @return array<string, string>
     */
    private function collectFiles(string|array $source, string $destination): array
    {
        $files = [];
        $sources = is_array($source) ? $source : [$source];
        foreach ($sources as $path) {
            if (File::isFile($path)) {
                $files[rtrim($destination, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . basename($path)] = $path;
                continue;
            }
            if (!File::isDirectory($path)) {
                throw new \RuntimeException("The Petal release is missing {$path}.");
            }
            foreach (File::allFiles($path) as $file) {
                $target = rtrim($destination, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $file->getRelativePathname();
                $files[$target] = $file->getPathname();
            }
        }

        return $files;
    }

    /**
     * @param array<string, string> $files
     */
    private function backupFiles(array $files, array $backupOnly): void
    {
        $manifest = [];
        foreach (array_unique(array_merge(array_keys($files), $backupOnly)) as $target) {
            $relative = $this->relativePanelPath($target);
            $exists = File::isFile($target);
            $manifest[$relative] = $exists;
            if (!$exists) {
                continue;
            }
            $backup = $this->backupDirectory . DIRECTORY_SEPARATOR . 'files' . DIRECTORY_SEPARATOR . $relative;
            File::ensureDirectoryExists(dirname($backup));
            if (!File::copy($target, $backup)) {
                throw new \RuntimeException("Could not back up {$relative}.");
            }
        }
        $this->fileManifest = $manifest;
        if (File::put(
            $this->backupDirectory . DIRECTORY_SEPARATOR . 'files.json',
            json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . PHP_EOL
        ) === false) {
            throw new \RuntimeException('Could not write the file backup manifest.');
        }
    }

    /**
     * @param array<string, string> $files
     */
    private function deployFiles(array $files): void
    {
        foreach ($files as $target => $source) {
            File::ensureDirectoryExists(dirname($target));
            if (!File::copy($source, $target)) {
                throw new \RuntimeException('Could not install file: ' . $this->relativePanelPath($target));
            }
        }
    }

    private function restoreFiles(): void
    {
        foreach ($this->fileManifest as $relative => $existed) {
            $target = base_path($relative);
            if ($existed) {
                $backup = $this->backupDirectory . DIRECTORY_SEPARATOR . 'files' . DIRECTORY_SEPARATOR . $relative;
                File::ensureDirectoryExists(dirname($target));
                if (!File::copy($backup, $target)) {
                    throw new \RuntimeException("Could not restore {$relative}.");
                }
                continue;
            }
            if (File::isFile($target) && !File::delete($target)) {
                throw new \RuntimeException("Could not remove newly installed file {$relative}.");
            }
        }

        $assets = base_path('public/assets');
        if (File::isDirectory($assets)) {
            foreach (File::allFiles($assets) as $file) {
                $relative = $this->relativePanelPath($file->getPathname());
                if (!array_key_exists($relative, $this->fileManifest) && !File::delete($file->getPathname())) {
                    throw new \RuntimeException("Could not remove generated asset {$relative}.");
                }
            }
        }
        foreach (File::directories(base_path('resources/lang')) as $localeDirectory) {
            $compiledTranslations = $localeDirectory . DIRECTORY_SEPARATOR . 'dist';
            if (!File::isDirectory($compiledTranslations)) {
                continue;
            }
            foreach (File::allFiles($compiledTranslations) as $file) {
                $relative = $this->relativePanelPath($file->getPathname());
                if (!array_key_exists($relative, $this->fileManifest) && !File::delete($file->getPathname())) {
                    throw new \RuntimeException("Could not remove newly compiled translation {$relative}.");
                }
            }
        }
    }

    /**
     * @param array<int, string> $paths
     * @return array<int, string>
     */
    private function existingFiles(array $paths): array
    {
        $files = [];
        foreach ($paths as $path) {
            if (File::isFile($path)) {
                $files[] = $path;
                continue;
            }
            if (File::isDirectory($path)) {
                foreach (File::allFiles($path) as $file) {
                    $files[] = $file->getPathname();
                }
            }
        }

        return $files;
    }

    private function relativePanelPath(string $path): string
    {
        $panel = rtrim(base_path(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
        if (!str_starts_with($path, $panel)) {
            throw new \RuntimeException('Refusing to modify a file outside the panel directory.');
        }

        return substr($path, strlen($panel));
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function settings(): array
    {
        if (!Schema::hasTable('petal_settings')) {
            return [];
        }

        return DB::table('petal_settings')->orderBy('key')->get()->map(
            static fn ($row): array => (array) $row
        )->all();
    }

    private function restoreSettings(): void
    {
        if (!Schema::hasTable('petal_settings')) {
            return;
        }

        DB::transaction(function (): void {
            DB::table('petal_settings')->delete();
            if ($this->settingsSnapshot !== []) {
                DB::table('petal_settings')->insert($this->settingsSnapshot);
            }
        });
    }

    private function runArtisan(array $arguments): bool
    {
        return $this->executeShellCommand(array_merge([PHP_BINARY, 'artisan'], $arguments), 1800);
    }

    private function ensureFrontendDependencies(): bool
    {
        $manifest = json_decode((string) File::get(base_path('package.json')), true);
        if (!is_array($manifest)) {
            $this->error('The panel package.json is invalid.');
            return false;
        }
        $installed = array_merge(
            array_keys($manifest['dependencies'] ?? []),
            array_keys($manifest['devDependencies'] ?? [])
        );
        $missing = array_values(array_diff(self::FRONTEND_PACKAGES, $installed));
        if ($missing !== [] && !$this->executeShellCommand(array_merge(['yarn', 'add'], $missing), 1800)) {
            return false;
        }

        return $this->executeShellCommand(['yarn', 'install'], 1800);
    }

    /**
     * @param array<int, string> $command
     */
    private function executeShellCommand(array $command, int $timeout): bool
    {
        $process = new Process($command, base_path());
        $process->setTimeout($timeout);
        try {
            $process->run(fn (string $type, string $buffer) => $this->output->write($buffer));
        } catch (Throwable $exception) {
            $this->error('Command failed: ' . implode(' ', $command));
            $this->error($exception->getMessage());
            return false;
        }
        if (!$process->isSuccessful()) {
            $this->error('Command failed: ' . implode(' ', $command));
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
            $lookup = new Process(['getent', 'passwd', $user], base_path());
            try {
                $lookup->run();
            } catch (Throwable) {
                continue;
            }
            if (!$lookup->isSuccessful()) {
                continue;
            }

            if ($this->executeShellCommand(array_merge(['chown', '-R', $user . ':' . $user], $directories), 300)) {
                return true;
            }
            $this->warn("Could not assign ownership to {$user}; trying group-writable permissions.");
            break;
        }

        return $this->executeShellCommand(array_merge(['chmod', '-R', 'ug+rwX'], $directories), 300);
    }

    private function writeInstallMetadata(string $repository): void
    {
        $process = new Process(['git', '-C', $repository, 'rev-parse', '--short', 'HEAD'], base_path());
        $process->run();
        if (!$process->isSuccessful()) {
            $this->warn('Could not record the updated Petal commit version.');
            return;
        }
        $directory = storage_path('app/petal');
        File::ensureDirectoryExists($directory);
        File::put($directory . '/install.json', json_encode([
            'installed_at' => now()->toIso8601String(),
            'commit' => trim($process->getOutput()),
        ], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR));
    }
}
