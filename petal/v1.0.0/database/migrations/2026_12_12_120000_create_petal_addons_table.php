<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('petal_addons')) {
            Schema::create('petal_addons', function (Blueprint $table): void {
                $table->increments('id');
                $table->string('addon', 64)->unique();
                $table->boolean('enabled')->default(true);
                $table->json('egg_ids')->nullable();
                $table->json('nest_ids')->nullable();
                $table->json('settings')->nullable();
                $table->timestamps();
            });
        }

        $addons = [
            'plugin-installer',
            'mod-installer',
            'modpack-installer',
            'datapack-installer',
            'file-downloader',
            'world-installer',
            'minecraft-icon',
            'hytale-mod',
            'hytale-prefab',
            'fivem-resource',
            'fivem-artifact',
            'dayz-mod',
            'rust-plugin',
            'palworld-mod',
            'version-switcher',
            'egg-switcher',
            'server-duplicator',
        ];

        foreach ($addons as $addon) {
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
        Schema::dropIfExists('petal_addons');
    }
};
