<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const LEGACY_ADDONS = [
        'plugin-installer',
        'mod-installer',
        'modpack-installer',
        'datapack-installer',
    ];

    public function up(): void
    {
        if (!Schema::hasTable('petal_addons')) {
            return;
        }

        $rows = DB::table('petal_addons')
            ->whereIn('addon', self::LEGACY_ADDONS)
            ->get()
            ->keyBy('addon');
        $settings = [];
        $target = DB::table('petal_addons')->where('addon', 'marketplace')->first();
        if ($target !== null && is_string($target->settings)) {
            $settings = json_decode($target->settings, true) ?: [];
        }

        if (Schema::hasTable('eggs')) {
            foreach (DB::table('eggs')->get(['id', 'nest_id']) as $egg) {
                $enabledForEgg = false;
                foreach (self::LEGACY_ADDONS as $addon) {
                    $row = $rows->get($addon);
                    if ($row === null) {
                        $enabledForEgg = true;
                        break;
                    }

                    $rowSettings = is_string($row->settings) ? json_decode($row->settings, true) ?: [] : [];
                    $override = $rowSettings['egg_overrides'][(string) $egg->id] ?? null;
                    if (is_bool($override)) {
                        if ($override && (bool) $row->enabled) {
                            $enabledForEgg = true;
                            break;
                        }
                        continue;
                    }

                    $eggIds = is_string($row->egg_ids) ? json_decode($row->egg_ids, true) ?: [] : [];
                    $nestIds = is_string($row->nest_ids) ? json_decode($row->nest_ids, true) ?: [] : [];
                    if (
                        (bool) $row->enabled
                        && ($eggIds === [] || in_array((int) $egg->id, array_map('intval', $eggIds), true))
                        && ($nestIds === [] || in_array((int) $egg->nest_id, array_map('intval', $nestIds), true))
                    ) {
                        $enabledForEgg = true;
                        break;
                    }
                }

                if (!$enabledForEgg) {
                    $settings['egg_overrides'][(string) $egg->id] = false;
                }
            }
        }

        DB::table('petal_addons')->updateOrInsert(
            ['addon' => 'marketplace'],
            [
                'enabled' => $target === null ? true : (bool) $target->enabled,
                'egg_ids' => $target->egg_ids ?? json_encode([]),
                'nest_ids' => $target->nest_ids ?? json_encode([]),
                'settings' => json_encode($settings),
                'created_at' => $target->created_at ?? now(),
                'updated_at' => now(),
            ]
        );

        DB::table('petal_addons')->whereIn('addon', self::LEGACY_ADDONS)->delete();
    }

    public function down(): void
    {
    }
};
