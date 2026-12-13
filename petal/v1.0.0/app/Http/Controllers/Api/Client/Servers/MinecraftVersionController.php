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
    private const MCJARS_API_URL = 'https://mcjars.app/api/v2';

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
        $warning = null;
        $mcjars = $this->fetchMcJars('/types', 'software list');
        if ($mcjars instanceof JsonResponse) {
            $warning = 'Additional server software could not be loaded from MCJars.';
        } elseif (is_array($mcjars['types'] ?? null)) {
            $types = [];
            foreach (['recommended', 'established', 'experimental', 'miscellaneous', 'limbos'] as $category) {
                if (!is_array($mcjars['types'][$category] ?? null)) {
                    continue;
                }
                foreach ($mcjars['types'][$category] as $id => $details) {
                    if (
                        !is_string($id)
                        || preg_match('/^[A-Za-z0-9_-]{1,40}$/', $id) !== 1
                        || !is_array($details)
                        || !is_string($details['name'] ?? null)
                    ) {
                        continue;
                    }
                    $types[$id] = [
                        'id' => 'mcjars-' . $id,
                        'name' => 'MCJars · ' . mb_substr($details['name'], 0, 80),
                    ];
                }
            }
            $software = array_merge($software, array_values($types));
        } else {
            $warning = 'MCJars returned an invalid software list.';
        }

        return response()->json([
            'software' => $software,
            'jar_filename' => $this->jarFilename($server),
            'warning' => $warning,
        ]);
    }

    public function versions(Request $request, Server $server, string $software): JsonResponse
    {
        $this->authorize($request, $server);
        $this->validateSoftware($software);
        if (str_starts_with($software, 'mcjars-')) {
            $type = substr($software, strlen('mcjars-'));
            $payload = $this->fetchMcJars('/builds/' . rawurlencode($type), 'version list');
            if ($payload instanceof JsonResponse) {
                return $payload;
            }
            if (!is_array($payload['builds'] ?? null)) {
                return response()->json(['error' => 'MCJars returned an invalid version list.'], 502);
            }

            return response()->json([
                'versions' => array_values(array_filter(
                    array_keys($payload['builds']),
                    static fn ($version): bool => is_string($version)
                        && preg_match('/^[A-Za-z0-9._+-]{1,64}$/', $version) === 1
                )),
            ]);
        }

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

        if (str_starts_with($software, 'mcjars-')) {
            $type = substr($software, strlen('mcjars-'));
            $payload = $this->fetchMcJars(
                '/builds/' . rawurlencode($type) . '/' . rawurlencode($version),
                'build list'
            );
            if ($payload instanceof JsonResponse) {
                return $payload;
            }
            if (!is_array($payload['builds'] ?? null)) {
                return response()->json(['error' => 'MCJars returned an invalid build list.'], 502);
            }

            $builds = [];
            foreach ($payload['builds'] as $build) {
                if (!is_array($build)) {
                    continue;
                }
                $downloadUrl = $this->safeMcJarsDownloadUrl($build['jarUrl'] ?? null);
                $buildNumber = $build['buildNumber'] ?? $build['name'] ?? null;
                if ($downloadUrl === null || (!is_string($buildNumber) && !is_numeric($buildNumber))) {
                    continue;
                }
                $buildLabel = (string) $buildNumber;
                if (preg_match('/^[A-Za-z0-9._+-]{1,100}$/', $buildLabel) !== 1) {
                    continue;
                }
                $buildId = ctype_digit($buildLabel) && strlen($buildLabel) < 19
                    ? (int) $buildLabel
                    : $buildLabel;

                $path = parse_url($downloadUrl, PHP_URL_PATH);
                $filename = is_string($path) ? basename($path) : '';
                if (preg_match('/^[A-Za-z0-9._-]{1,128}\.jar$/i', $filename) !== 1) {
                    $filename = $this->jarFilename($server);
                }
                $builds[] = [
                    'build' => $buildId,
                    'channel' => !empty($build['experimental']) ? 'experimental' : 'stable',
                    'time' => is_string($build['created'] ?? null) ? $build['created'] : '',
                    'promoted' => false,
                    'filename' => $filename,
                    'sha256' => '',
                    'download_url' => $downloadUrl,
                ];
            }

            return response()->json(['builds' => $builds]);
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

    private function fetchMcJars(string $path, string $resource): array|JsonResponse
    {
        try {
            $response = Http::acceptJson()
                ->withUserAgent('Petal Theme/1.0 (+https://github.com/ROSE-STUDIODevelopment/petal)')
                ->connectTimeout(5)
                ->timeout(20)
                ->get(self::MCJARS_API_URL . $path);
        } catch (ConnectionException $exception) {
            Log::warning('MCJars could not be reached for the Minecraft version changer.', [
                'resource' => $resource,
                'error' => $exception->getMessage(),
            ]);

            return response()->json(['error' => 'MCJars is temporarily unavailable.'], 502);
        }

        if (!$response->successful()) {
            Log::warning('MCJars request failed for the Minecraft version changer.', [
                'resource' => $resource,
                'status' => $response->status(),
            ]);

            return response()->json(['error' => 'MCJars could not complete the request.'], 502);
        }

        $payload = $response->json();
        if (!is_array($payload) || ($payload['success'] ?? false) !== true) {
            Log::warning('MCJars returned invalid data for the Minecraft version changer.', [
                'resource' => $resource,
            ]);

            return response()->json(['error' => 'MCJars returned invalid data.'], 502);
        }

        return $payload;
    }

    private function validateSoftware(string $software): void
    {
        if (
            preg_match('/^[a-z0-9_-]{1,40}$/', $software) !== 1
            && preg_match('/^mcjars-[A-Za-z0-9_-]{1,40}$/', $software) !== 1
        ) {
            abort(422, 'Invalid server software.');
        }
    }

    private function safeMcJarsDownloadUrl(mixed $value): ?string
    {
        if (!is_string($value)) {
            return null;
        }

        $parts = parse_url($value);
        if (
            !is_array($parts)
            || ($parts['scheme'] ?? null) !== 'https'
            || ($parts['user'] ?? '') !== ''
            || ($parts['pass'] ?? '') !== ''
            || isset($parts['port'])
        ) {
            return null;
        }

        $host = strtolower($parts['host'] ?? '');
        $path = $parts['path'] ?? '';
        if (
            ($host !== 'mcjars.app' && !str_ends_with($host, '.mcjars.app'))
            || !is_string($path)
            || !preg_match('/\.jar$/i', $path)
        ) {
            return null;
        }

        return $value;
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
