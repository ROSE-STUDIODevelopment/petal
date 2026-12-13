<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Models\Permission;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Petal\AddonRegistry;

class MinecraftVersionController extends ClientApiController
{
    private const API_URL = 'https://api.papermc.io/v2';

    public function __construct(private readonly AddonRegistry $addons)
    {
        parent::__construct();
    }

    public function software(Request $request, Server $server): JsonResponse
    {
        $this->authorize($request, $server);

        $payload = $this->fetch('/projects', 'software list');
        if ($payload instanceof JsonResponse) {
            return $payload;
        }
        $projects = $payload['projects'] ?? null;
        if (!is_array($projects)) {
            return response()->json(['error' => 'The software source returned an invalid project list.'], 502);
        }

        $software = array_values(array_map(
            static fn (string $project): array => [
                'id' => $project,
                'name' => match ($project) {
                    'paper' => 'Paper',
                    'folia' => 'Folia',
                    'velocity' => 'Velocity',
                    'waterfall' => 'Waterfall',
                    default => ucwords(str_replace(['-', '_'], ' ', $project)),
                },
            ],
            array_filter($projects, static fn ($project): bool => is_string($project)
                && preg_match('/^[a-z0-9_-]{1,40}$/', $project) === 1)
        ));

        return response()->json([
            'software' => $software,
            'jar_filename' => $this->jarFilename($server),
        ]);
    }

    public function versions(Request $request, Server $server, string $software): JsonResponse
    {
        $this->authorize($request, $server);
        $this->validateSoftware($software);

        $payload = $this->fetch('/projects/' . rawurlencode($software), 'software lookup');
        if ($payload instanceof JsonResponse) {
            return $payload;
        }
        if (!is_array($payload) || !is_array($payload['versions'] ?? null)) {
            return response()->json(['error' => 'The software source returned an invalid version list.'], 502);
        }

        return response()->json([
            'versions' => array_values(array_filter(
                $payload['versions'],
                static fn ($version): bool => is_string($version)
                    && preg_match('/^[A-Za-z0-9._+-]{1,64}$/', $version) === 1
            )),
        ]);
    }

    public function builds(Request $request, Server $server, string $software, string $version): JsonResponse
    {
        $this->authorize($request, $server);
        $this->validateSoftware($software);
        if (preg_match('/^[A-Za-z0-9._+-]{1,64}$/', $version) !== 1) {
            abort(422, 'Invalid Minecraft version.');
        }

        $payload = $this->fetch(
            '/projects/' . rawurlencode($software) . '/versions/' . rawurlencode($version) . '/builds',
            'build list'
        );
        if ($payload instanceof JsonResponse) {
            return $payload;
        }
        if (!is_array($payload) || !is_array($payload['builds'] ?? null)) {
            return response()->json(['error' => 'The software source returned an invalid build list.'], 502);
        }

        $builds = array_values(array_filter(array_map(static function ($build): ?array {
            if (!is_array($build) || !is_numeric($build['build'] ?? null)) {
                return null;
            }

            $application = $build['downloads']['application'] ?? null;
            if (!is_array($application) || !is_string($application['name'] ?? null)) {
                return null;
            }
            if (preg_match('/^[A-Za-z0-9._-]{1,128}\.jar$/i', $application['name']) !== 1) {
                return null;
            }

            return [
                'build' => (int) $build['build'],
                'channel' => is_string($build['channel'] ?? null) ? $build['channel'] : 'unknown',
                'time' => is_string($build['time'] ?? null) ? $build['time'] : '',
                'promoted' => (bool) ($build['promoted'] ?? false),
                'filename' => $application['name'],
                'sha256' => is_string($application['sha256'] ?? null) ? $application['sha256'] : '',
            ];
        }, $payload['builds']), static fn ($build): bool => $build !== null));

        return response()->json(['builds' => $builds]);
    }

    private function fetch(string $path, string $resource): array|JsonResponse
    {
        try {
            $response = Http::acceptJson()
                ->withUserAgent('Petal Theme/1.0 (+https://github.com/ROSE-STUDIODevelopment/petal)')
                ->connectTimeout(5)
                ->timeout(20)
                ->get(self::API_URL . $path);
        } catch (ConnectionException $exception) {
            Log::warning('Minecraft version source could not be reached.', [
                'resource' => $resource,
                'error' => $exception->getMessage(),
            ]);

            return response()->json(['error' => 'The Minecraft software source is temporarily unavailable.'], 502);
        }

        if (!$response->successful()) {
            Log::warning('Minecraft version source request failed.', [
                'resource' => $resource,
                'status' => $response->status(),
            ]);

            return response()->json(['error' => 'The Minecraft software source is temporarily unavailable.'], 502);
        }

        $payload = $response->json();
        if (!is_array($payload)) {
            Log::warning('Minecraft version source returned invalid JSON.', ['resource' => $resource]);

            return response()->json(['error' => 'The Minecraft software source returned invalid data.'], 502);
        }

        return $payload;
    }

    private function validateSoftware(string $software): void
    {
        if (preg_match('/^[a-z0-9_-]{1,40}$/', $software) !== 1) {
            abort(422, 'Invalid server software.');
        }
    }

    private function jarFilename(Server $server): string
    {
        $egg = $server->egg;
        if ($egg === null) {
            return 'server.jar';
        }

        $variable = $egg->variables()
            ->whereIn('env_variable', ['SERVER_JARFILE', 'JARFILE'])
            ->orderByRaw("CASE WHEN env_variable = 'SERVER_JARFILE' THEN 0 ELSE 1 END")
            ->first();

        if ($variable !== null) {
            $configured = $server->variables->firstWhere('env_variable', $variable->env_variable);
            $filename = (string) ($configured->server_value ?? $variable->default_value ?? '');
            if (preg_match('/^[A-Za-z0-9._-]{1,128}\.jar$/i', $filename) === 1) {
                return $filename;
            }
        }

        return 'server.jar';
    }

    private function authorize(Request $request, Server $server): void
    {
        if (!$this->addons->compatible('minecraft-version-changer', $server)) {
            abort(404, 'This addon is unavailable for the current server.');
        }
        if (!$request->user()->can(Permission::ACTION_FILE_CREATE, $server)) {
            abort(403, 'File creation permission is required to install a server build.');
        }
    }
}
