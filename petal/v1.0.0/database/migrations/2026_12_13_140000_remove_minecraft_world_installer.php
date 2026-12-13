<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('petal_addons')) {
            DB::table('petal_addons')->where('addon', 'minecraft-world-installer')->delete();
        }
    }

    public function down(): void
    {
    }
};
