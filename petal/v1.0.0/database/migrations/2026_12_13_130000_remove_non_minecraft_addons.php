<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const ADDONS = [
        'hytale-mod',
        'hytale-prefab',
        'fivem-resource',
        'fivem-artifact',
        'dayz-mod',
        'rust-plugin',
        'palworld-mod',
        'minecraft-icon',
        'server-properties',
    ];

    public function up(): void
    {
        if (Schema::hasTable('petal_addons')) {
            DB::table('petal_addons')->whereIn('addon', self::ADDONS)->delete();
        }
    }

    public function down(): void
    {
        // Removed addon settings are intentionally not recreated.
    }
};
