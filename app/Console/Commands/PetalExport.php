<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;

class PetalExport extends Command
{
    protected $signature = 'petal:export {path=petal-export.json : Destination path}';
    protected $description = 'Export Petal settings to JSON.';

    public function handle(): int
    {
        $path = (string) $this->argument('path');
        $absolute = str_starts_with($path, '/') ? $path : base_path($path);
        $settings = Schema::hasTable('petal_settings')
            ? DB::table('petal_settings')->orderBy('key')->get()->map(fn ($row): array => (array) $row)->all()
            : [];
        $payload = [
            'format' => 'petal-theme-export',
            'version' => '1.0.0',
            'exported_at' => now()->toIso8601String(),
            'config' => config('petalTheme'),
            'settings' => $settings,
        ];
        File::ensureDirectoryExists(dirname($absolute));
        if (File::put($absolute, json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL) === false) {
            $this->error("Could not write export: {$absolute}");
            return self::FAILURE;
        }
        $this->info("Exported Petal configuration to {$absolute}");
        return self::SUCCESS;
    }
}
