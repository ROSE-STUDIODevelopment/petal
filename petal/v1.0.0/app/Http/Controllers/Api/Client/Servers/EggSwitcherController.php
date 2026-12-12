<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Permission;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Petal\AddonRegistry;
use Pterodactyl\Services\Servers\ReinstallServerService;
use Pterodactyl\Services\Servers\StartupModificationService;

class EggSwitcherController extends ClientApiController
{
    public function __construct(
        private readonly AddonRegistry $addons,
        private readonly StartupModificationService $startup,
        private readonly ReinstallServerService $reinstall,
    ) {
        parent::__construct();
    }

    public function index(Request $request, Server $server): JsonResponse
    {
        $this->authorize($request, $server);

        $eggIds = $this->addons->get('egg-switcher')['egg_ids'] ?? [];
        $nestIds = $this->addons->get('egg-switcher')['nest_ids'] ?? [];

        $targets = Egg::query()
            ->with('nest')
            ->when($eggIds !== [], fn ($query) => $query->whereIn('id', $eggIds))
            ->when($eggIds === [] && $nestIds !== [], fn ($query) => $query->whereIn('nest_id', $nestIds))
            ->where('id', '!=', $server->egg_id)
            ->orderBy('name')
            ->get()
            ->map(fn (Egg $egg): array => [
                'id' => $egg->id,
                'uuid' => (string) $egg->uuid,
                'name' => (string) $egg->name,
                'description' => (string) $egg->description,
            ]);

        return response()->json([
            'current' => [
                'id' => $server->egg_id,
                'name' => (string) $server->egg->name,
            ],
            'targets' => $targets,
        ]);
    }

    public function update(Request $request, Server $server): JsonResponse
    {
        $this->authorize($request, $server);
        $data = $request->validate([
            'egg_id' => ['required', 'integer', 'min:1'],
            'reinstall' => ['sometimes', 'boolean'],
        ]);

        $egg = Egg::query()->find((int) $data['egg_id']);
        if ($egg === null) {
            abort(422, 'Unknown egg.');
        }

        $eggIds = $this->addons->get('egg-switcher')['egg_ids'] ?? [];
        $nestIds = $this->addons->get('egg-switcher')['nest_ids'] ?? [];
        if (
            ($eggIds !== [] && !in_array($egg->id, $eggIds, true))
            || ($eggIds === [] && $nestIds !== [] && !in_array($egg->nest_id, $nestIds, true))
        ) {
            abort(403, 'That egg is not allowed by the addon configuration.');
        }

        if (
            $server->isSuspended()
            || $server->transfer !== null
            || in_array(
                (string) $server->status,
                [\Pterodactyl\Models\Server::STATUS_INSTALLING, \Pterodactyl\Models\Server::STATUS_RESTORING_BACKUP],
                true
            )
        ) {
            abort(409, 'The server must be idle before changing eggs.');
        }

        $environment = [];
        foreach ($egg->variables as $variable) {
            $environment[(string) $variable->env_variable] = (string) $variable->default_value;
        }
        $images = array_values((array) $egg->docker_images);

        $this->startup->setUserLevel(\Pterodactyl\Models\User::USER_LEVEL_ADMIN)->handle($server, [
            'egg_id' => $egg->id,
            'startup' => (string) $egg->startup,
            'docker_image' => $images[0] ?? (string) $server->image,
            'environment' => $environment,
            'skip_scripts' => false,
        ]);

        if ((bool) ($data['reinstall'] ?? false)) {
            $this->reinstall->handle($server->refresh());
        }

        return response()->json([
            'updated' => true,
            'message' => $data['reinstall'] ? 'Egg changed and reinstall started.' : 'Egg changed without reinstall.',
        ]);
    }

    private function authorize(Request $request, Server $server): void
    {
        if (!$this->addons->compatible('egg-switcher', $server)) {
            abort(404, 'This addon is unavailable for the current server.');
        }
        if (!$request->user()->can(Permission::ACTION_STARTUP_UPDATE, $server)) {
            abort(403, 'Startup update permission is required.');
        }
    }
}
