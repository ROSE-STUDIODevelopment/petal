<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('petal_addons')) {
            return;
        }

        foreach (['version-switcher', 'egg-switcher', 'server-duplicator'] as $addon) {
            if (!DB::table('petal_addons')->where('addon', $addon)->exists()) {
                DB::table('petal_addons')->insert([
                    'addon' => $addon,
                    'enabled' => true,
                    'egg_ids' => null,
                    'nest_ids' => null,
                    'settings' => null,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        if (!Schema::hasTable('petal_addons')) {
            return;
        }

        DB::table('petal_addons')
            ->whereIn('addon', ['version-switcher', 'egg-switcher', 'server-duplicator'])
            ->delete();
    }
};
