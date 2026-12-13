<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\Permission;
use Pterodactyl\Services\Petal\AddonRegistry;

class AddonController extends ClientApiController
{
    public function __construct(private readonly AddonRegistry $registry)
    {
        parent::__construct();
    }

    public function index(Request $request, Server $server): JsonResponse
    {
        if (!$request->user()->can(Permission::ACTION_FILE_CREATE, $server)) {
            abort(403, 'File creation permission is required to use addons.');
        }

        return response()->json([
            'addons' => $this->registry->forServer($server),
        ]);
    }

    public function show(Request $request, Server $server, string $addon): JsonResponse
    {
        if (!$request->user()->can(Permission::ACTION_FILE_CREATE, $server)) {
            abort(403, 'File creation permission is required to use addons.');
        }

        if (!$this->registry->compatible($addon, $server)) {
            abort(404, 'This addon is unavailable for the current server.');
        }

        return response()->json([
            'addon' => $this->registry->get($addon),
        ]);
    }
}
