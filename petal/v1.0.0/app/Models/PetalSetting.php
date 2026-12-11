<?php

declare(strict_types=1);

namespace Pterodactyl\Models;

use Illuminate\Database\Eloquent\Model;

class PetalSetting extends Model
{
    protected $table = 'petal_settings';

    protected $fillable = ['key', 'value', 'group'];

    protected $casts = [
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];
}
