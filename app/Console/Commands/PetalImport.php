<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;

class PetalImport extends Command
{
    protected $signature = 'petal:import {path : JSON export path} {--force : Skip confirmation}';
    protected $description = 'Import and validate Petal settings.';

    public function handle(): int
    {
        $path = (string) $this->argument('path');
        $absolute = str_starts_with($path, '/') ? $path : base_path($path);
        if (!File::isFile($absolute)) {
            $this->error("Import file not found: {$absolute}");
            return self::FAILURE;
        }
        $payload = json_decode((string) File::get($absolute), true, 512, JSON_THROW_ON_ERROR);
        if (($payload['format'] ?? null) !== 'petal-theme-export') {
            $this->error('This is not a Petal theme export.');
            return self::INVALID;
        }
        if (!$this->option('force') && !$this->confirm('Replace existing Petal settings?', false)) {
            return self::SUCCESS;
        }
        $backupDirectory = storage_path('app/petal/backups');
        File::ensureDirectoryExists($backupDirectory);
        $backupPath = $backupDirectory . '/pre-import-' . now()->format('Y-m-d-His') . '.json';
        if ($this->call('petal:export', ['path' => $backupPath]) !== self::SUCCESS) {
            $this->error('Could not create the pre-import snapshot; existing settings were not changed.');
            return self::FAILURE;
        }
        $this->info("Existing settings snapshot: {$backupPath}");
        if (!Schema::hasTable('petal_settings')) {
            $this->call('migrate', ['--force' => true]);
        }
        if (!Schema::hasTable('petal_settings')) {
            $this->error('The petal_settings table is unavailable.');
            return self::FAILURE;
        }
        DB::transaction(function () use ($payload): void {
            DB::table('petal_settings')->delete();
            foreach ($payload['settings'] ?? [] as $setting) {
                if (!isset($setting['key'])) {
                    continue;
                }
                DB::table('petal_settings')->insert([
                    'key' => (string) $setting['key'],
                    'value' => isset($setting['value']) ? (string) $setting['value'] : null,
                    'group' => (string) ($setting['group'] ?? 'general'),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        });
        $this->call('config:clear');
        $this->call('view:clear');
        $this->info('Petal settings imported successfully.');
        return self::SUCCESS;
    }
}
