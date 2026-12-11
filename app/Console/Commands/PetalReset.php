<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

class PetalReset extends Command
{
    protected $signature = 'petal:reset {--force : Skip confirmation}';
    protected $description = 'Reset Petal settings while retaining a snapshot.';

    public function handle(): int
    {
        if (!$this->option('force') && !$this->confirm('Create a snapshot and reset Petal settings?', false)) {
            return self::SUCCESS;
        }
        $directory = storage_path('app/petal/backups');
        File::ensureDirectoryExists($directory);
        $snapshot = $directory . '/pre-reset-' . now()->format('Y-m-d-His') . '.json';
        if ($this->call('petal:export', ['path' => $snapshot]) !== self::SUCCESS) {
            $this->error('Could not create the pre-reset snapshot; no settings were changed.');
            return self::FAILURE;
        }
        if (Schema::hasTable('petal_settings')) {
            DB::table('petal_settings')->delete();
        }
        $this->call('petal:theme', ['--preset' => 'sakura-bloom']);
        $this->info("Petal reset completed. Snapshot: {$snapshot}");
        return self::SUCCESS;
    }
}
