<?php

declare(strict_types=1);

namespace Pterodactyl\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PetalServerSplit extends Model
{
    protected $table = 'petal_server_splits';

    protected $fillable = [
        'parent_server_id',
        'child_server_id',
        'allocation_id',
        'state',
        'memory',
        'cpu',
        'disk',
        'database_limit',
        'allocation_limit',
        'backup_limit',
    ];

    protected $casts = [
        'parent_server_id' => 'integer',
        'child_server_id' => 'integer',
        'allocation_id' => 'integer',
        'memory' => 'integer',
        'cpu' => 'integer',
        'disk' => 'integer',
        'database_limit' => 'integer',
        'allocation_limit' => 'integer',
        'backup_limit' => 'integer',
    ];

    public function parent(): BelongsTo
    {
        return $this->belongsTo(Server::class, 'parent_server_id');
    }

    public function child(): BelongsTo
    {
        return $this->belongsTo(Server::class, 'child_server_id');
    }
}
