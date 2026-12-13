<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const RETIRED_ADDONS = [
        'file-downloader',
        'world-installer',
        'version-switcher',
        'egg-switcher',
        'server-duplicator',
        'egg-version-variables',
        'world-archive',
        'trusted-file-downloader',
    ];

    private const ACTIVE_ADDONS = [
        'minecraft-version-changer',
        'minecraft-config-editor',
        'minecraft-world-installer',
        'server-splitter',
    ];

    public function up(): void
    {
        Schema::create('petal_server_splits', function (Blueprint $table): void {
            $table->bigIncrements('id');
            $table->unsignedInteger('parent_server_id');
            $table->unsignedInteger('child_server_id')->nullable()->unique();
            $table->unsignedInteger('allocation_id');
            $table->string('state', 16)->default('pending');
            $table->unsignedInteger('memory');
            $table->unsignedInteger('cpu');
            $table->unsignedInteger('disk');
            $table->timestamps();

            $table->foreign('parent_server_id')->references('id')->on('servers')->cascadeOnDelete();
            $table->foreign('child_server_id')->references('id')->on('servers')->nullOnDelete();
            $table->foreign('allocation_id')->references('id')->on('allocations')->restrictOnDelete();
        });

        if (Schema::hasTable('petal_addons')) {
            DB::table('petal_addons')->whereIn('addon', self::RETIRED_ADDONS)->delete();

            foreach (self::ACTIVE_ADDONS as $addon) {
                if (!DB::table('petal_addons')->where('addon', $addon)->exists()) {
                    DB::table('petal_addons')->insert([
                        'addon' => $addon,
                        'enabled' => true,
                        'egg_ids' => null,
                        'nest_ids' => null,
                        'settings' => json_encode([]),
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('petal_server_splits');
        if (Schema::hasTable('petal_addons')) {
            DB::table('petal_addons')->whereIn('addon', self::ACTIVE_ADDONS)->delete();
        }
    }
};
