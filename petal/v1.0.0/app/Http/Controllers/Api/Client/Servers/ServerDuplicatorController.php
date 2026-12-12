<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Petal\AddonRegistry;
use Pterodactyl\Services\Servers\ServerCreationService;
use Pterodactyl\Services\Deployment\AllocationSelectionService;

class ServerDuplicatorController extends ClientApiController
{
    public function __construct(
        private readonly AddonRegistry $addons,
        private readonly ServerCreationService $creation,
        private readonly AllocationSelectionService $allocations,
    ) {
        parent::__construct();
    }

    public function store(Request $request, Server $server): JsonResponse
    {
        if (!$this->addons->compatible('server-duplicator', $server)) {
            abort(404, 'This addon is unavailable for the current server.');
        }
        if (!$request->user()->root_admin && $request->user()->id !== $server->owner_id) {
            abort(403, 'Server creation permission is required.');
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:40', 'regex:/^[\pL\pN ._-]+$/u'],
        ]);

        $allocation = $this->allocations
            ->setDedicated(false)
            ->setNodes([$server->node_id])
            ->setPorts([])
            ->handle();

        $environment = [];
        foreach ($server->variables as $variable) {
            $environment[(string) $variable->env_variable] =
                (string) ($variable->server_value ?? $variable->default_value ?? '');
        }

        $copy = $this->creation->handle([
            'name' => $data['name'],
            'description' => (string) $server->description,
            'owner_id' => $request->user()->id,
            'egg_id' => $server->egg_id,
            'nest_id' => $server->nest_id,
            'startup' => (string) $server->startup,
            'image' => (string) $server->image,
            'environment' => $environment,
            'memory' => $server->memory,
            'swap' => $server->swap,
            'disk' => $server->disk,
            'io' => $server->io,
            'cpu' => $server->cpu,
            'threads' => $server->threads,
            'oom_disabled' => $server->oom_disabled,
            'database_limit' => $server->database_limit,
            'allocation_limit' => $server->allocation_limit,
            'backup_limit' => $server->backup_limit,
            'allocation_id' => $allocation->id,
            'node_id' => $allocation->node_id,
            'skip_scripts' => false,
            'start_on_completion' => false,
        ]);

        return response()->json([
            'uuid' => (string) $copy->uuid,
            'identifier' => (string) $copy->uuidShort,
            'name' => (string) $copy->name,
        ], 201);
    }
}
