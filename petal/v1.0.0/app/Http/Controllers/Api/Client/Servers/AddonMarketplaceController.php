<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Models\Permission;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Petal\AddonRegistry;

class AddonMarketplaceController extends ClientApiController
{
    private const ADDON_TYPES = [
        'plugin-installer' => 'plugin',
        'mod-installer' => 'mod',
        'modpack-installer' => 'modpack',
        'datapack-installer' => 'datapack',
    ];

    private const CATEGORIES = [
        'adventure',
        'challenging',
        'combat',
        'decoration',
        'economy',
        'equipment',
        'exploration',
        'extra-large',
        'food',
        'game-mechanics',
        'library',
        'lightweight',
        'magic',
        'management',
        'medium',
        'minigame',
        'misc',
        'mobs',
        'multiplayer',
        'optimization',
        'quests',
        'social',
        'storage',
        'technology',
        'transportation',
        'utility',
        'vanilla+',
        'worldgen',
    ];

    public function __construct(private readonly AddonRegistry $registry)
    {
        parent::__construct();
    }

    public function search(Request $request, Server $server, string $addon): JsonResponse
    {
        $type = $this->authorizeMarketplace($request, $server, $addon);
        $data = $request->validate([
            'query' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'in:' . implode(',', self::CATEGORIES)],
        ]);

        $query = trim((string) ($data['query'] ?? ''));
        $facets = [["all_project_types:{$type}"]];
        if (!empty($data['category'])) {
            $facets[] = ["categories:{$data['category']}"];
        }

        $params = [
            'limit' => 30,
            'index' => $query === '' ? 'downloads' : 'relevance',
            'facets' => json_encode($facets, JSON_THROW_ON_ERROR),
        ];
        if ($query !== '') {
            $params['query'] = $query;
        }

        try {
            $response = Http::acceptJson()
                ->withUserAgent('Petal Theme/1.0 (+https://github.com/ROSE-STUDIODevelopment/petal)')
                ->connectTimeout(5)
                ->timeout(15)
                ->get('https://api.modrinth.com/v2/search', $params);
        } catch (ConnectionException $exception) {
            Log::warning('Could not connect to Modrinth for marketplace search.', [
                'addon' => $addon,
                'error' => $exception->getMessage(),
            ]);

            return response()->json(['error' => 'The Modrinth marketplace is temporarily unavailable.'], 502);
        }

        if (!$response->successful()) {
            Log::warning('Modrinth marketplace search failed.', [
                'addon' => $addon,
                'status' => $response->status(),
            ]);

            return response()->json(['error' => 'The Modrinth marketplace is temporarily unavailable.'], 502);
        }

        $payload = $response->json();
        if (!is_array($payload) || !is_array($payload['hits'] ?? null)) {
            Log::warning('Modrinth returned an invalid marketplace search response.', ['addon' => $addon]);

            return response()->json(['error' => 'The Modrinth marketplace returned invalid data.'], 502);
        }

        $hits = array_values(array_map(
            fn (array $hit): array => [
                'project_id' => $hit['project_id'],
                'title' => $hit['title'],
                'description' => $hit['description'],
                'slug' => $hit['slug'],
                'icon_url' => $this->safeHttpsUrl($hit['icon_url'] ?? null),
                'downloads' => (int) $hit['downloads'],
                'categories' => $this->categories($hit['categories'] ?? []),
                'project_type' => $type,
            ],
            array_filter(
                $payload['hits'],
                fn ($hit): bool => is_array($hit)
                && $this->supportsProjectType($hit, $type)
                && is_string($hit['project_id'] ?? null)
                && is_string($hit['title'] ?? null)
                && is_string($hit['description'] ?? null)
                && is_string($hit['slug'] ?? null)
                && is_numeric($hit['downloads'] ?? null)
            )
        ));

        return response()->json(['hits' => $hits]);
    }

    public function releases(Request $request, Server $server, string $addon): JsonResponse
    {
        $type = $this->authorizeMarketplace($request, $server, $addon);
        $data = $request->validate([
            'project' => ['required', 'string', 'max:100', 'regex:/^[A-Za-z0-9_-]+$/'],
        ]);

        try {
            $projectResponse = Http::acceptJson()
                ->withUserAgent('Petal Theme/1.0 (+https://github.com/ROSE-STUDIODevelopment/petal)')
                ->connectTimeout(5)
                ->timeout(15)
                ->get('https://api.modrinth.com/v3/project/' . rawurlencode($data['project']));
        } catch (ConnectionException $exception) {
            Log::warning('Could not connect to Modrinth for marketplace project verification.', [
                'addon' => $addon,
                'error' => $exception->getMessage(),
            ]);

            return response()->json(['error' => 'The Modrinth marketplace is temporarily unavailable.'], 502);
        }

        if (!$projectResponse->successful()) {
            Log::warning('Modrinth marketplace project verification failed.', [
                'addon' => $addon,
                'status' => $projectResponse->status(),
            ]);

            return response()->json(['error' => 'The requested Modrinth project is unavailable.'], 502);
        }

        $projectInfo = $projectResponse->json();
        if (
            !is_array($projectInfo)
            || !is_array($projectInfo['project_types'] ?? null)
            || !in_array($type, $projectInfo['project_types'], true)
        ) {
            abort(422, 'The selected project is not compatible with this marketplace.');
        }

        try {
            $response = Http::acceptJson()
                ->withUserAgent('Petal Theme/1.0 (+https://github.com/ROSE-STUDIODevelopment/petal)')
                ->connectTimeout(5)
                ->timeout(15)
                ->get('https://api.modrinth.com/v2/project/' . rawurlencode($data['project']) . '/version');
        } catch (ConnectionException $exception) {
            Log::warning('Could not connect to Modrinth for marketplace releases.', [
                'addon' => $addon,
                'error' => $exception->getMessage(),
            ]);

            return response()->json(['error' => 'Releases for this project are temporarily unavailable.'], 502);
        }

        if (!$response->successful()) {
            Log::warning('Modrinth marketplace release lookup failed.', [
                'addon' => $addon,
                'status' => $response->status(),
            ]);

            return response()->json(['error' => 'Releases for this project are temporarily unavailable.'], 502);
        }

        $releases = $response->json();
        if (!is_array($releases)) {
            Log::warning('Modrinth returned an invalid release list.', ['addon' => $addon]);

            return response()->json(['error' => 'Modrinth returned invalid release data.'], 502);
        }

        $validReleases = array_values(array_map(
            fn (array $release): array => [
                'id' => $release['id'],
                'name' => $release['name'],
                'version_number' => $release['version_number'],
                'files' => array_values(array_filter(array_map(function ($file): ?array {
                    if (!is_array($file) || !is_string($file['filename'] ?? null)) {
                        return null;
                    }
                    $url = $this->safeCdnUrl($file['url'] ?? null);
                    if ($url === null) {
                        return null;
                    }

                    return [
                        'filename' => $file['filename'],
                        'url' => $url,
                        'primary' => (bool) ($file['primary'] ?? false),
                    ];
                }, $release['files']), static fn ($file): bool => $file !== null)),
            ],
            array_filter(
                $releases,
                fn ($release): bool => is_array($release)
                && is_string($release['id'] ?? null)
                && (!isset($release['project_id']) || $release['project_id'] === $data['project'])
                && is_string($release['name'] ?? null)
                && is_string($release['version_number'] ?? null)
                && is_array($release['files'] ?? null)
                && array_filter($release['files'], fn ($file): bool => is_array($file)
                    && is_string($file['filename'] ?? null)
                    && $this->safeCdnUrl($file['url'] ?? null) !== null) !== []
            )
        ));

        return response()->json(['releases' => $validReleases]);
    }

    private function authorizeMarketplace(Request $request, Server $server, string $addon): string
    {
        if (!$request->user()->can(Permission::ACTION_FILE_CREATE, $server)) {
            abort(403, 'File creation permission is required to use addons.');
        }

        $type = self::ADDON_TYPES[$addon] ?? null;
        if ($type === null || !$this->registry->compatible($addon, $server)) {
            abort(404, 'This marketplace is unavailable for the current server.');
        }

        return $type;
    }

    private function categories(mixed $value): array
    {
        if (!is_array($value)) {
            return [];
        }

        return array_values(array_filter($value, static fn ($category): bool => is_string($category) && $category !== ''));
    }

    private function supportsProjectType(array $project, string $type): bool
    {
        $types = $project['all_project_types'] ?? null;
        return is_array($types) && in_array($type, $types, true);
    }

    private function safeHttpsUrl(mixed $value): ?string
    {
        if (!is_string($value)) {
            return null;
        }

        $parts = parse_url($value);
        if (
            !is_array($parts)
            || strtolower($parts['scheme'] ?? '') !== 'https'
            || !is_string($parts['host'] ?? null)
            || (isset($parts['port']) && $parts['port'] !== 443)
            || isset($parts['user'])
            || isset($parts['pass'])
        ) {
            return null;
        }

        return $value;
    }

    private function safeCdnUrl(mixed $value): ?string
    {
        $url = $this->safeHttpsUrl($value);
        if ($url === null) {
            return null;
        }

        $parts = parse_url($url);

        return strtolower($parts['host'] ?? '') === 'cdn.modrinth.com' ? $url : null;
    }
}
