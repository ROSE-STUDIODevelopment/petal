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

class MinecraftWorldInstallerController extends ClientApiController
{
    private const API_URL = 'https://api.curseforge.com/v1';
    private const GAME_ID = 432;
    private const WORLDS_CLASS_ID = 17;
    private const PAGE_SIZE = 20;
    private const DOWNLOAD_HOSTS = [
        'www.curseforge.com',
        'edge.forgecdn.net',
        'mediafilez.forgecdn.net',
        'media.forgecdn.net',
    ];

    public function __construct(private readonly AddonRegistry $addons)
    {
        parent::__construct();
    }

    public function search(Request $request, Server $server): JsonResponse
    {
        $this->authorizeAddon($request, $server);
        $data = $request->validate([
            'query' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1', 'max:500'],
        ]);
        $page = (int) ($data['page'] ?? 1);
        $parameters = [
            'gameId' => self::GAME_ID,
            'classId' => self::WORLDS_CLASS_ID,
            'index' => ($page - 1) * self::PAGE_SIZE,
            'pageSize' => self::PAGE_SIZE,
            'sortField' => 6,
            'sortOrder' => 'desc',
        ];
        if (trim((string) ($data['query'] ?? '')) !== '') {
            $parameters['searchFilter'] = trim($data['query']);
        }

        $payload = $this->requestCurseForge('mods/search', $parameters, 'world search');
        if ($payload instanceof JsonResponse) {
            return $payload;
        }

        $projects = [];
        foreach ($payload['data'] as $project) {
            if (!is_array($project) || (int) ($project['classId'] ?? 0) !== self::WORLDS_CLASS_ID) {
                continue;
            }
            if (!is_numeric($project['id'] ?? null) || !is_string($project['name'] ?? null)) {
                continue;
            }

            $logo = is_array($project['logo'] ?? null) ? ($project['logo']['thumbnailUrl'] ?? null) : null;
            $projects[] = [
                'id' => (int) $project['id'],
                'name' => mb_substr($project['name'], 0, 160),
                'summary' => is_string($project['summary'] ?? null)
                    ? mb_substr($project['summary'], 0, 2000)
                    : '',
                'slug' => is_string($project['slug'] ?? null) ? mb_substr($project['slug'], 0, 120) : '',
                'downloads' => is_numeric($project['downloadCount'] ?? null) ? (int) $project['downloadCount'] : 0,
                'icon_url' => $this->safeAssetUrl($logo),
            ];
        }

        $pagination = is_array($payload['pagination'] ?? null) ? $payload['pagination'] : [];
        $total = $pagination['totalCount'] ?? 0;
        return response()->json([
            'projects' => $projects,
            'pagination' => [
                'page' => $page,
                'page_size' => self::PAGE_SIZE,
                'total' => is_numeric($total) ? (int) $total : 0,
            ],
        ]);
    }

    public function versions(Request $request, Server $server, string $project): JsonResponse
    {
        $this->authorizeAddon($request, $server);
        if (preg_match('/^[1-9][0-9]{0,11}$/', $project) !== 1) {
            abort(422, 'Invalid CurseForge project.');
        }

        $projectPayload = $this->requestCurseForge('mods/' . $project, [], 'world project lookup');
        if ($projectPayload instanceof JsonResponse) {
            return $projectPayload;
        }
        $projectInfo = is_array($projectPayload['data'] ?? null) ? $projectPayload['data'] : [];
        if ((int) ($projectInfo['classId'] ?? 0) !== self::WORLDS_CLASS_ID) {
            abort(422, 'The selected CurseForge project is not a Minecraft world.');
        }

        $payload = $this->requestCurseForge(
            'mods/' . $project . '/files',
            ['pageSize' => 50, 'index' => 0, 'sortField' => 2, 'sortOrder' => 'desc'],
            'world release lookup'
        );
        if ($payload instanceof JsonResponse) {
            return $payload;
        }

        $files = [];
        foreach ($payload['data'] as $file) {
            if (!is_array($file) || !is_numeric($file['id'] ?? null)) {
                continue;
            }
            $filename = $file['fileName'] ?? null;
            if (
                !is_string($filename)
                || preg_match('/^[A-Za-z0-9][A-Za-z0-9._ ()+\[\]-]{0,180}\.zip$/i', $filename) !== 1
            ) {
                continue;
            }
            $size = $file['fileLength'] ?? null;
            if (!is_numeric($size) || (int) $size < 1024) {
                continue;
            }

            $fileId = (int) $file['id'];
            $downloadUrl = $this->safeDownloadUrl($file['downloadUrl'] ?? null)
                ?? 'https://www.curseforge.com/api/v1/mods/' . $project . '/files/' . $fileId . '/download';
            $files[] = [
                'id' => $fileId,
                'name' => is_string($file['displayName'] ?? null)
                    ? mb_substr($file['displayName'], 0, 180)
                    : $filename,
                'filename' => $filename,
                'size' => (int) $size,
                'game_versions' => is_array($file['gameVersions'] ?? null)
                    ? array_values(array_filter(
                        $file['gameVersions'],
                        static fn ($version): bool => is_string($version) && strlen($version) <= 64
                    ))
                    : [],
                'download_url' => $downloadUrl,
            ];
        }

        return response()->json(['files' => $files]);
    }

    private function requestCurseForge(string $path, array $parameters, string $resource): array|JsonResponse
    {
        $apiKey = (string) (config('services.curseforge.api_key') ?: config('petalTheme.curseforge_api_key', ''));
        if (trim($apiKey) === '') {
            return response()->json([
                'error' => 'World search requires a CurseForge API key. Configure CURSEFORGE_API_KEY in the panel environment.',
            ], 503);
        }

        try {
            $response = Http::acceptJson()
                ->withHeaders(['x-api-key' => $apiKey])
                ->withUserAgent('Petal Theme/1.0 (+https://github.com/ROSE-STUDIODevelopment/petal)')
                ->connectTimeout(5)
                ->timeout(20)
                ->get(self::API_URL . '/' . $path, $parameters);
        } catch (ConnectionException $exception) {
            Log::warning('CurseForge could not be reached for the Minecraft world installer.', [
                'resource' => $resource,
                'error' => $exception->getMessage(),
            ]);

            return response()->json(['error' => 'CurseForge is temporarily unavailable.'], 502);
        }

        if (!$response->successful()) {
            Log::warning('CurseForge request failed for the Minecraft world installer.', [
                'resource' => $resource,
                'status' => $response->status(),
            ]);

            return response()->json(['error' => 'CurseForge could not complete the request.'], 502);
        }

        $payload = $response->json();
        if (!is_array($payload) || !is_array($payload['data'] ?? null)) {
            Log::warning('CurseForge returned invalid data for the Minecraft world installer.', [
                'resource' => $resource,
            ]);

            return response()->json(['error' => 'CurseForge returned invalid data.'], 502);
        }

        return $payload;
    }

    private function authorizeAddon(Request $request, Server $server): void
    {
        if (!$this->addons->compatible('minecraft-world-installer', $server)) {
            abort(404, 'This addon is unavailable for the current server.');
        }
        if (!$request->user()->can(Permission::ACTION_FILE_CREATE, $server)) {
            abort(403, 'File creation permission is required to install worlds.');
        }
    }

    private function safeAssetUrl(mixed $value): ?string
    {
        if (!is_string($value)) {
            return null;
        }

        $parts = parse_url($value);
        if (
            !is_array($parts)
            || ($parts['scheme'] ?? null) !== 'https'
            || !in_array(strtolower($parts['host'] ?? ''), self::DOWNLOAD_HOSTS, true)
        ) {
            return null;
        }

        return $value;
    }

    private function safeDownloadUrl(mixed $value): ?string
    {
        if (!is_string($value)) {
            return null;
        }

        $parts = parse_url($value);
        if (
            !is_array($parts)
            || ($parts['scheme'] ?? null) !== 'https'
            || !in_array(strtolower($parts['host'] ?? ''), self::DOWNLOAD_HOSTS, true)
        ) {
            return null;
        }

        return $value;
    }
}
