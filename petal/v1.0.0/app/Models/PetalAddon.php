<?php

declare(strict_types=1);

namespace Pterodactyl\Models;

use Illuminate\Database\Eloquent\Model;

class PetalAddon extends Model
{
    protected $table = 'petal_addons';

    protected $fillable = [
        'addon',
        'enabled',
        'egg_ids',
        'nest_ids',
        'settings',
    ];

    protected $casts = [
        'enabled' => 'boolean',
        'egg_ids' => 'array',
        'nest_ids' => 'array',
        'settings' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];
}
