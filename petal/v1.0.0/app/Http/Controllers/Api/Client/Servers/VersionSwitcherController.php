<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Models\Permission;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Petal\AddonRegistry;
use Pterodactyl\Services\Servers\StartupModificationService;

class VersionSwitcherController extends ClientApiController
{
    public function __construct(
        private readonly AddonRegistry $addons,
        private readonly StartupModificationService $startup,
    ) {
        parent::__construct();
    }

    public function index(Request $request, Server $server): JsonResponse
    {
        $this->authorize($request, $server);

        $variables = $server->egg->variables()
            ->where('user_editable', true)
            ->where('user_viewable', true)
            ->get()
            ->filter(function ($variable): bool {
                $name = mb_strtoupper((string) $variable->env_variable);
                return str_contains($name, 'VERSION') || str_contains($name, 'JARFILE');
            })
            ->map(function ($variable) use ($server): array {
                $serverValue = $server->variables->firstWhere('env_variable', $variable->env_variable);
                return [
                    'name' => (string) $variable->name,
                    'env' => (string) $variable->env_variable,
                    'value' => (string) ($serverValue->server_value ?? $variable->default_value ?? ''),
                    'default' => (string) ($variable->default_value ?? ''),
                ];
            })
            ->values();

        return response()->json(['variables' => $variables]);
    }

    public function update(Request $request, Server $server): JsonResponse
    {
        $this->authorize($request, $server);
        $data = $request->validate([
            'env' => ['required', 'string', 'regex:/^[A-Z0-9_]{1,64}$/'],
            'value' => ['required', 'string', 'max:255'],
        ]);

        $variable = $server->egg->variables()
            ->where('user_editable', true)
            ->where('env_variable', $data['env'])
            ->first();

        if ($variable === null) {
            abort(422, 'That startup variable is not editable for this egg.');
        }

        $environment = [];
        foreach ($server->variables as $serverVariable) {
            $environment[(string) $serverVariable->env_variable] =
                (string) ($serverVariable->server_value ?? $serverVariable->default_value ?? '');
        }
        $environment[$data['env']] = $data['value'];

        $this->startup->setUserLevel(\Pterodactyl\Models\User::USER_LEVEL_ADMIN)->handle($server, [
            'egg_id' => $server->egg_id,
            'startup' => (string) $server->startup,
            'docker_image' => (string) $server->image,
            'environment' => $environment,
            'skip_scripts' => false,
        ]);

        return response()->json([
            'updated' => true,
            'message' => 'The startup version variable was updated. Reinstall or restart the server only if required by the egg.',
        ]);
    }

    private function authorize(Request $request, Server $server): void
    {
        if (!$this->addons->compatible('version-switcher', $server)) {
            abort(404, 'This addon is unavailable for the current server.');
        }
        if (!$request->user()->can(Permission::ACTION_STARTUP_UPDATE, $server)) {
            abort(403, 'Startup update permission is required.');
        }
    }
}
