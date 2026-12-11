<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class PetalInstall extends Command
{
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
            $checks['Yarn is available for frontend build'] = $this->commandExists('yarn');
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
            'Clear view cache' => fn (): bool => $this->runArtisan(['view:clear']),
            'Clear route cache' => fn (): bool => $this->runArtisan(['route:clear']),
            'Clear config cache' => fn (): bool => $this->runArtisan(['config:clear']),
        ];
        if (!$this->option('skip-build') && File::isFile(base_path('package.json'))) {
            $steps['Build production assets'] = fn (): bool => $this->runProcess(['yarn', 'build:production']);
        } elseif (!$this->option('skip-build')) {
            $this->warn('No package.json found; frontend build was skipped.');
        }
        $steps['Warm application caches'] = fn (): bool => $this->runArtisan(['optimize']);
        $stepCount = count($steps);
        foreach (array_values($steps) as $index => $step) {
            $this->line(sprintf('[%d/%d] %s', $index + 1, $stepCount, array_keys($steps)[$index]));
            if (!$step()) {
                $this->error('Installation stopped because a step failed.');
                return self::FAILURE;
            }
        }
        $this->info('Petal installation completed.');
        $this->line('Open /admin/petal to configure the panel.');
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

        $backup = storage_path('app/petal/install-backups/' . now()->format('Ymd-His'));
        File::ensureDirectoryExists($backup);
        foreach (File::allFiles($source) as $file) {
            $relative = $file->getRelativePathname();
            $destination = base_path($relative);
            if (!File::isFile($destination)) {
                continue;
            }
            $backupPath = $backup . DIRECTORY_SEPARATOR . $relative;
            File::ensureDirectoryExists(dirname($backupPath));
            if (!File::copy($destination, $backupPath)) {
                $this->error("Could not back up {$relative}; no Petal files were copied.");
                return false;
            }
        }
        if (!File::copyDirectory($source, $panel)) {
            $this->error('Could not copy the local Petal release.');
            return false;
        }
        $this->info("Existing files were backed up to {$backup}.");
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
}
