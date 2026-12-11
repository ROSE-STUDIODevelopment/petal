<?php

namespace Pterodactyl\Console\Commands\Maintenance;

use Illuminate\Console\Command;
use Pterodactyl\Models\Setting;

class PrunePetalSettingsCommand extends Command
{
    protected $signature = 'p:maintenance:prune-petal-settings';

    protected $description = 'Deletes all Petal configuration settings stored under the settings::petal prefix.';

    public function handle(): void
    {
        $query = Setting::query()->where('key', 'like', 'settings::petal:%');
        $count = $query->count();

        if ($count === 0) {
            $this->info('There are no Petal settings to prune.');

            return;
        }

        $this->warn("Deleting $count Petal settings entries.");
        if (!$this->confirm('Are you sure you want to permanently delete these settings?', false)) {
            $this->info('Command aborted. No settings were deleted.');

            return;
        }

        $query->delete();
        $this->info("Successfully deleted $count Petal settings entries.");
    }
}
