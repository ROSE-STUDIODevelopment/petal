<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('petal_settings')) {
            Schema::create('petal_settings', function ($table): void {
                $table->increments('id');
                $table->string('key')->unique();
                $table->longText('value')->nullable();
                $table->string('group', 64)->default('general');
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('petal_settings');
    }
};
