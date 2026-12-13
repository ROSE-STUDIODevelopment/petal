<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('petal_server_splits', function (Blueprint $table): void {
            $table->unsignedInteger('database_limit')->default(0);
            $table->unsignedInteger('allocation_limit')->default(0);
            $table->unsignedInteger('backup_limit')->default(0);
        });
    }

    public function down(): void
    {
        Schema::table('petal_server_splits', function (Blueprint $table): void {
            $table->dropColumn(['database_limit', 'allocation_limit', 'backup_limit']);
        });
    }
};
