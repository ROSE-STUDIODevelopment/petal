<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\Process\Process;

class PetalUpdate extends Command
{
    protected $signature = 'petal:update';
    protected $description = 'Back up Petal settings, migrate, rebuild assets, and warm caches.';

    public function handle(): int
    {
        $directory = storage_path('app/petal/backups');
        File::ensureDirectoryExists($directory);
        $file = $directory . '/petal-' . now()->format('Y-m-d-His') . '.json';
        $snapshot = [
            'exported_at' => now()->toIso8601String(),
            'config' => config('petalTheme'),
            'settings' => $this->settings(),
        ];
        if (File::put($file, json_encode($snapshot, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL) === false) {
            $this->error("Could not write Petal settings snapshot: {$file}");
            return self::FAILURE;
        }
        $this->info("Backup created: {$file}");
        $commands = [
            ['artisan', 'migrate', '--force'],
            ['artisan', 'view:clear'],
            ['artisan', 'route:clear'],
            ['artisan', 'config:clear'],
        ];
        foreach ($commands as $arguments) {
            $exitCode = $this->call($arguments[0], array_slice($arguments, 1));
            if ($exitCode !== self::SUCCESS) {
                $this->error('Petal update stopped after a failed command.');
                return self::FAILURE;
            }
        }
        if (File::isFile(base_path('package.json'))) {
            $process = new Process(['yarn', 'build:production'], base_path());
            $process->setTimeout(1800);
            $process->run(fn (string $type, string $buffer) => $this->output->write($buffer));
            if (!$process->isSuccessful()) {
                $this->error('Frontend asset build failed: ' . $process->getErrorOutput());
                return self::FAILURE;
            }
        }
        foreach (['optimize', 'queue:restart'] as $command) {
            if ($this->call($command) !== self::SUCCESS) {
                $this->error("Petal update failed while running {$command}.");
                return self::FAILURE;
            }
        }
        $this->info('Petal update completed.');
        return self::SUCCESS;
    }

    private function settings(): array
    {
        if (!Schema::hasTable('petal_settings')) {
            return [];
        }
        return DB::table('petal_settings')->orderBy('key')->get()->map(
            fn ($row): array => (array) $row
        )->all();
    }
}
