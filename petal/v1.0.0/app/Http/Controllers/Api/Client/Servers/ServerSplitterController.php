<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Models\Allocation;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Permission;
use Pterodactyl\Models\PetalServerSplit;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Petal\AddonRegistry;
use Pterodactyl\Services\Servers\BuildModificationService;
use Pterodactyl\Services\Servers\ServerCreationService;
use Pterodactyl\Services\Servers\ServerDeletionService;
use Pterodactyl\Services\Subusers\SubuserCreationService;
use Pterodactyl\Repositories\Wings\DaemonServerRepository;
use Throwable;

class ServerSplitterController extends ClientApiController
{
    public function __construct(
        private readonly AddonRegistry $addons,
        private readonly ServerCreationService $creation,
        private readonly BuildModificationService $build,
        private readonly ServerDeletionService $deletion,
        private readonly DaemonServerRepository $serverRepository,
        private readonly SubuserCreationService $subusers
    ) {
        parent::__construct();
    }

    public function index(Request $request, Server $server): JsonResponse
    {
        $server = $this->rootServer($server);
        $this->authorizeAddonAccess($request, $server);
        $this->recoverOrphanedSplits($server);
        $server = $server->fresh();
        $resources = $this->resourceSummary($server);
        $children = PetalServerSplit::query()
            ->where('parent_server_id', $server->id)
            ->with('child:id,uuid,name,description,status')
            ->orderBy('id')
            ->get()
            ->filter(static fn (PetalServerSplit $split): bool => $split->child !== null)
            ->map(static fn (PetalServerSplit $split): array => [
                'id' => $split->child->id,
                'uuid' => $split->child->uuid,
                'name' => $split->child->name,
                'description' => $split->child->description,
                'status' => $split->child->status,
                'memory' => $split->memory,
                'cpu' => $split->cpu,
                'disk' => $split->disk,
                'database_limit' => $split->database_limit,
                'allocation_limit' => $split->allocation_limit,
                'backup_limit' => $split->backup_limit,
            ])->values();
        $eggIds = $this->addons->splitChildEggIds((int) $server->egg_id);

        return response()->json([
            'limits' => ['memory' => $server->memory, 'cpu' => $server->cpu, 'disk' => $server->disk],
            'children' => $children,
            'split_count' => PetalServerSplit::query()->where('parent_server_id', $server->id)->count(),
            'pending_count' => PetalServerSplit::query()
                ->where('parent_server_id', $server->id)
                ->where('state', 'pending')
                ->count(),
            'resources' => $resources,
            'child_eggs' => Egg::query()
                ->with('variables')
                ->whereIn('id', $eggIds)
                ->orderBy('name')
                ->get(['id', 'name'])
                ->map(static fn (Egg $egg): array => [
                    'id' => $egg->id,
                    'name' => $egg->name,
                    'variables' => $egg->variables
                        ->filter(static fn ($variable): bool => (bool) $variable->user_viewable)
                        ->map(static fn ($variable): array => [
                        'name' => $variable->name,
                        'env_variable' => $variable->env_variable,
                        'description' => $variable->description,
                        'default_value' => $variable->default_value ?? '',
                        'user_editable' => $variable->user_editable,
                        'required' => $variable->required,
                    ])->values(),
                ]),
            'max_splits' => $this->maxSplits(),
            'can_manage' => (int) $request->user()->id === (int) $server->owner_id,
        ]);
    }

    public function store(Request $request, Server $server): JsonResponse
    {
        $server = $this->rootServer($server);
        $this->authorizeAddonAccess($request, $server);
        if ((int) $request->user()->id !== (int) $server->owner_id) {
            abort(403, 'Only the server owner can create child servers.');
        }
        $server->validateCurrentState();

        $data = $request->validate([
            'name' => ['required', 'string', 'min:1', 'max:191'],
            'description' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'egg_id' => ['required', 'integer', 'min:1', 'exists:eggs,id'],
            'memory' => ['required', 'integer', 'min:1', 'max:2147483647'],
            'cpu' => ['required', 'integer', 'min:0', 'max:100000'],
            'disk' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'feature_limits' => ['sometimes', 'array'],
            'feature_limits.databases' => ['sometimes', 'integer', 'min:0', 'max:100000'],
            'feature_limits.allocations' => ['sometimes', 'integer', 'min:1', 'max:100000'],
            'feature_limits.backups' => ['sometimes', 'integer', 'min:0', 'max:100000'],
            'sync_subusers' => ['sometimes', 'boolean'],
            'environment' => ['sometimes', 'array', 'max:100'],
            'environment.*' => ['nullable', 'string', 'max:1000'],
        ]);
        if (!in_array((int) $data['egg_id'], $this->addons->splitChildEggIds((int) $server->egg_id), true)) {
            abort(422, 'The selected egg is not enabled for child servers.');
        }

        $featureLimits = $this->featureLimits($data);
        $reservation = DB::transaction(function () use ($server, $data, $featureLimits): PetalServerSplit {
            $parent = Server::query()->whereKey($server->id)->lockForUpdate()->firstOrFail();
            $maxSplits = $this->maxSplits();
            $count = PetalServerSplit::query()->where('parent_server_id', $parent->id)->count();
            if ($maxSplits < 1 || $count >= $maxSplits) {
                throw ValidationException::withMessages([
                    'name' => ['The maximum number of child servers has been reached.'],
                ]);
            }

            $this->validateResourceRequest($data, $this->remainingResources($parent));
            $this->validateFeatureRequest($parent, $featureLimits);

            $allocation = Allocation::query()
                ->where('node_id', $parent->node_id)
                ->whereNull('server_id')
                ->where(static fn ($query) => $query->whereNull('notes')->orWhere('notes', ''))
                ->lockForUpdate()
                ->first();
            if ($allocation === null) {
                throw ValidationException::withMessages([
                    'allocation' => ['No free allocation is available on the parent server node.'],
                ]);
            }
            $allocation->forceFill(['notes' => 'Petal server splitter reservation'])->saveOrFail();

            $parentLimits = $this->adjustParentLimits($parent, $data, $featureLimits);
            $parent->forceFill($parentLimits)->saveOrFail();
            $this->build->handle($parent, $this->buildData($parent, $parentLimits));

            return PetalServerSplit::query()->create([
                'parent_server_id' => $parent->id,
                'allocation_id' => $allocation->id,
                'memory' => (int) $data['memory'],
                'cpu' => (int) $data['cpu'],
                'disk' => (int) $data['disk'],
                'database_limit' => $featureLimits['databases'],
                'allocation_limit' => $featureLimits['allocations'],
                'backup_limit' => $featureLimits['backups'],
            ]);
        });

        $child = null;
        try {
            $egg = Egg::query()->with('variables')->findOrFail((int) $data['egg_id']);
            $image = array_values($egg->docker_images ?? [])[0] ?? $egg->docker_image ?? null;
            if (!is_string($image) || $image === '') {
                throw ValidationException::withMessages(['egg_id' => ['The selected egg has no container image configured.']]);
            }
            if (!is_string($egg->startup) || trim($egg->startup) === '') {
                throw ValidationException::withMessages(['egg_id' => ['The selected egg has no startup command configured.']]);
            }
            $environment = [];
            foreach ($egg->variables as $variable) {
                $environment[$variable->env_variable] = $variable->default_value ?? '';
            }
            $editableVariables = $egg->variables
                ->filter(static fn ($variable): bool => (bool) $variable->user_editable)
                ->keyBy('env_variable');
            $submittedEnvironment = $data['environment'] ?? [];
            if (array_diff(array_keys($submittedEnvironment), $editableVariables->keys()->all()) !== []) {
                throw ValidationException::withMessages([
                    'environment' => ['Only user-editable variables for the selected egg can be changed.'],
                ]);
            }
            foreach ($submittedEnvironment as $key => $value) {
                $environment[$key] = $value ?? '';
            }
            $child = $this->creation->handle([
                'name' => $data['name'],
                'description' => $data['description'] ?? '',
                'owner_id' => $server->owner_id,
                'node_id' => $server->node_id,
                'allocation_id' => $reservation->allocation_id,
                'nest_id' => $egg->nest_id,
                'egg_id' => $egg->id,
                'memory' => (int) $data['memory'],
                'swap' => $server->swap > 0 || $server->swap === -1
                    ? (int) floor(((int) $data['memory']) / 4)
                    : 0,
                'cpu' => (int) $data['cpu'],
                'disk' => (int) $data['disk'],
                'io' => $server->io,
                'threads' => null,
                'oom_disabled' => $server->oom_disabled,
                'startup' => $egg->startup,
                'image' => $image,
                'database_limit' => $featureLimits['databases'],
                'allocation_limit' => $featureLimits['allocations'],
                'backup_limit' => $featureLimits['backups'],
                'skip_scripts' => false,
                'environment' => $environment,
                'start_on_completion' => true,
            ]);
            if (($data['sync_subusers'] ?? false) === true) {
                $this->syncChildSubusers($server, $child);
            }
            Allocation::query()->whereKey($reservation->allocation_id)->update(['notes' => null]);

            $reservation->forceFill(['child_server_id' => $child->id, 'state' => 'active'])->saveOrFail();
        } catch (Throwable $exception) {
            $this->restoreReservation($server, $reservation, $child, $exception);
            throw $exception;
        }

        return response()->json(['child' => [
            'id' => $child->id,
            'name' => $child->name,
            'status' => $child->status,
        ]], 201);
    }

    public function update(Request $request, Server $server, Server $child): JsonResponse
    {
        $server = $this->rootServer($server);
        $this->authorizeAddonAccess($request, $server);
        if ((int) $request->user()->id !== (int) $server->owner_id) {
            abort(403, 'Only the server owner can update child servers.');
        }

        $split = PetalServerSplit::query()
            ->where('parent_server_id', $server->id)
            ->where('child_server_id', $child->id)
            ->where('state', 'active')
            ->firstOrFail();
        $data = $request->validate([
            'name' => ['required', 'string', 'min:1', 'max:191'],
            'description' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'memory' => ['required', 'integer', 'min:1', 'max:2147483647'],
            'cpu' => ['required', 'integer', 'min:0', 'max:100000'],
            'disk' => ['required', 'integer', 'min:0', 'max:2147483647'],
            'feature_limits' => ['required', 'array'],
            'feature_limits.databases' => ['required', 'integer', 'min:0', 'max:100000'],
            'feature_limits.allocations' => ['required', 'integer', 'min:1', 'max:100000'],
            'feature_limits.backups' => ['required', 'integer', 'min:0', 'max:100000'],
        ]);
        $child->validateCurrentState();
        $newFeatures = $this->featureLimits($data);

        DB::transaction(function () use ($server, $child, $split, $data, $newFeatures): void {
            $parent = Server::query()->whereKey($server->id)->lockForUpdate()->firstOrFail();
            $lockedSplit = PetalServerSplit::query()->whereKey($split->id)->lockForUpdate()->firstOrFail();
            $oldFeatures = $this->splitFeatureLimits($lockedSplit);
            $available = $this->remainingResources($parent);
            $this->validateResourceRequest($data, $available, [
                'memory' => $lockedSplit->memory,
                'cpu' => $lockedSplit->cpu,
                'disk' => $lockedSplit->disk,
            ]);
            $this->validateFeatureRequest($parent, $newFeatures, $oldFeatures);

            $parentLimits = $this->adjustParentLimits($parent, $data, $newFeatures, [
                'memory' => $lockedSplit->memory,
                'cpu' => $lockedSplit->cpu,
                'disk' => $lockedSplit->disk,
            ], $oldFeatures);
            $parent->forceFill($parentLimits)->saveOrFail();
            $this->build->handle($parent, $this->buildData($parent, $parentLimits));

            $childLimits = [
                'name' => $data['name'],
                'description' => $data['description'] ?? $child->description,
                'memory' => (int) $data['memory'],
                'cpu' => (int) $data['cpu'],
                'disk' => (int) $data['disk'],
                'swap' => $parent->swap > 0 || $parent->swap === -1
                    ? (int) floor(((int) $data['memory']) / 4)
                    : 0,
                'database_limit' => $newFeatures['databases'],
                'allocation_limit' => $newFeatures['allocations'],
                'backup_limit' => $newFeatures['backups'],
            ];
            $child->forceFill($childLimits)->saveOrFail();
            $this->build->handle($child, $this->buildData($child, $childLimits));
            $this->serverRepository->setServer($child)->sync();
            $lockedSplit->forceFill([
                'memory' => $childLimits['memory'],
                'cpu' => $childLimits['cpu'],
                'disk' => $childLimits['disk'],
                'database_limit' => $newFeatures['databases'],
                'allocation_limit' => $newFeatures['allocations'],
                'backup_limit' => $newFeatures['backups'],
            ])->saveOrFail();
        });

        return response()->json(['child' => [
            'id' => $child->id,
            'name' => $child->name,
            'status' => $child->status,
        ]]);
    }

    public function syncSubusers(Request $request, Server $server, Server $child): JsonResponse
    {
        $server = $this->rootServer($server);
        $this->authorizeAddonAccess($request, $server);
        if ((int) $request->user()->id !== (int) $server->owner_id) {
            abort(403, 'Only the server owner can synchronize child-server users.');
        }

        PetalServerSplit::query()
            ->where('parent_server_id', $server->id)
            ->where('child_server_id', $child->id)
            ->where('state', 'active')
            ->firstOrFail();

        $this->syncChildSubusers($server, $child);

        return response()->json([], 204);
    }

    public function destroy(Request $request, Server $server, Server $child): JsonResponse
    {
        $requestedServerId = (int) $server->id;
        $server = $this->rootServer($server);
        $this->authorizeAddonAccess($request, $server);
        if ((int) $request->user()->id !== (int) $server->owner_id) {
            abort(403, 'Only the server owner can remove child servers.');
        }
        if ($requestedServerId === (int) $child->id) {
            abort(400, 'Open the parent server to delete this child server.');
        }

        $split = PetalServerSplit::query()
            ->where('parent_server_id', $server->id)
            ->where('child_server_id', $child->id)
            ->firstOrFail();
        $this->deletion->handle($child);
        $split->forceFill(['child_server_id' => null])->saveOrFail();
        $this->releaseSplit($server, $split);

        return response()->json([], 204);
    }

    private function rootServer(Server $server): Server
    {
        $split = PetalServerSplit::query()
            ->where('child_server_id', $server->id)
            ->where('state', 'active')
            ->first();

        return $split?->parent ?? $server;
    }

    private function resourceSummary(Server $parent): array
    {
        $remaining = $this->remainingResources($parent);
        $settings = $this->splitSettings();
        $children = PetalServerSplit::query()->where('parent_server_id', $parent->id)->get();
        $total = [
            'cpu' => $parent->cpu === 0 ? -1 : $parent->cpu,
            'memory' => $parent->memory,
            'disk' => $parent->disk === 0 ? -1 : $parent->disk,
            'feature_limits' => [],
        ];

        foreach ($children as $split) {
            if ($split->cpu === 0) {
                $total['cpu'] = -1;
            } elseif ($total['cpu'] !== -1) {
                $total['cpu'] += $split->cpu;
            }
            if ($split->disk === 0) {
                $total['disk'] = -1;
            } elseif ($total['disk'] !== -1) {
                $total['disk'] += $split->disk;
            }
            $total['memory'] += $split->memory;
        }

        foreach ([
            'databases' => ['database_limit', 'database_limit'],
            'allocations' => ['allocation_limit', 'allocation_limit'],
            'backups' => ['backup_limit', 'backup_limit'],
        ] as $feature => [$field, $splitField]) {
            if ($parent->{$field} === null) {
                $total['feature_limits'][$feature] = -1;
                continue;
            }
            $total['feature_limits'][$feature] = (int) $parent->{$field}
                + $children->sum(static fn (PetalServerSplit $split): int => (int) $split->{$splitField});
        }

        $remainingDisplay = $remaining;
        if ($settings['display_reserved_limits']) {
            foreach (['cpu', 'memory', 'disk'] as $limit) {
                if ($remainingDisplay[$limit] !== -1) {
                    $remainingDisplay[$limit] += $settings["reserved_{$limit}"];
                }
            }
        }

        return [
            'total' => $total,
            'remaining' => $remaining,
            'remaining_display' => $remainingDisplay,
            'reserved' => [
                'cpu' => $settings['reserved_cpu'],
                'memory' => $settings['reserved_memory'],
                'disk' => $settings['reserved_disk'],
            ],
        ];
    }

    private function remainingResources(Server $parent): array
    {
        $settings = $this->splitSettings();
        $diskUsed = $settings['include_disk_usage'] && $parent->disk > 0 ? $this->diskUsage($parent) : 0;
        $cpu = $parent->cpu > 0 ? max(0, $parent->cpu - $settings['reserved_cpu']) : -1;
        $disk = $parent->disk > 0
            ? max(0, (int) floor($parent->disk - $settings['reserved_disk'] - $diskUsed))
            : -1;

        return [
            'cpu' => $cpu,
            'memory' => max(0, $parent->memory - $settings['reserved_memory']),
            'disk' => $disk,
            'feature_limits' => [
                'databases' => $this->remainingFeatureLimit($parent, 'database_limit', $parent->databases()->count()),
                'allocations' => $this->remainingFeatureLimit($parent, 'allocation_limit', $parent->allocations()->count()),
                'backups' => $this->remainingFeatureLimit($parent, 'backup_limit', $parent->backups()->count()),
            ],
        ];
    }

    private function remainingFeatureLimit(Server $parent, string $field, int $used): int
    {
        return $parent->{$field} === null ? -1 : max(0, (int) $parent->{$field} - $used);
    }

    private function diskUsage(Server $parent): int
    {
        try {
            $details = Cache::remember("petal:server-splitter:disk:{$parent->id}", 10, function () use ($parent): array {
                return $this->serverRepository->setServer($parent)->getDetails();
            });
        } catch (Throwable $exception) {
            Log::warning('Unable to retrieve parent server disk usage for server splitting.', [
                'parent_server_id' => $parent->id,
                'error' => $exception->getMessage(),
            ]);
            abort(503, 'Current disk usage could not be checked. Try again or ask the panel owner to disable disk-usage checks.');
        }

        $bytes = $details['utilization']['disk_bytes'] ?? null;
        if (!is_numeric($bytes) || (int) $bytes < 0) {
            Log::warning('The daemon returned invalid disk usage for server splitting.', [
                'parent_server_id' => $parent->id,
            ]);
            abort(503, 'Current disk usage could not be verified for this server.');
        }

        return (int) ceil((int) $bytes / 1048576);
    }

    private function featureLimits(array $data): array
    {
        $submitted = $data['feature_limits'] ?? [];

        return [
            'databases' => (int) ($submitted['databases'] ?? 0),
            'allocations' => (int) ($submitted['allocations'] ?? 1),
            'backups' => (int) ($submitted['backups'] ?? 0),
        ];
    }

    private function splitFeatureLimits(PetalServerSplit $split): array
    {
        return [
            'databases' => $split->database_limit,
            'allocations' => $split->allocation_limit,
            'backups' => $split->backup_limit,
        ];
    }

    private function validateResourceRequest(array $data, array $available, array $existing = []): void
    {
        $settings = $this->splitSettings();
        foreach (['memory', 'cpu', 'disk'] as $resource) {
            $value = (int) $data[$resource];
            $minimum = $resource === 'memory'
                ? $settings['reserved_memory']
                : $settings["reserved_{$resource}"];

            if ($available[$resource] !== -1 && $value < $minimum) {
                throw ValidationException::withMessages([
                    $resource => ["The {$resource} limit must be at least {$minimum} for a finite resource pool."],
                ]);
            }

            if ($available[$resource] !== -1 && $value > $available[$resource] + (int) ($existing[$resource] ?? 0)) {
                throw ValidationException::withMessages([
                    $resource => ["The {$resource} limit exceeds the resources available on the parent server."],
                ]);
            }
        }
    }

    private function validateFeatureRequest(Server $parent, array $requested, array $existing = []): void
    {
        $remaining = $this->remainingResources($parent)['feature_limits'];
        foreach ($requested as $feature => $value) {
            if ($feature === 'allocations' && $value < 1) {
                throw ValidationException::withMessages([
                    'feature_limits.allocations' => ['At least one allocation must be assigned to each child server.'],
                ]);
            }
            if ($remaining[$feature] !== -1 && $value > $remaining[$feature] + (int) ($existing[$feature] ?? 0)) {
                throw ValidationException::withMessages([
                    "feature_limits.{$feature}" => ["The {$feature} limit exceeds the resources available on the parent server."],
                ]);
            }
        }
    }

    private function adjustParentLimits(
        Server $parent,
        array $requested,
        array $requestedFeatures,
        array $existing = [],
        array $existingFeatures = []
    ): array {
        $limits = [
            'memory' => $parent->memory + (int) ($existing['memory'] ?? 0) - (int) ($requested['memory'] ?? 0),
            'cpu' => $parent->cpu > 0
                ? $parent->cpu + (int) ($existing['cpu'] ?? 0) - (int) ($requested['cpu'] ?? 0)
                : $parent->cpu,
            'disk' => $parent->disk > 0
                ? $parent->disk + (int) ($existing['disk'] ?? 0) - (int) ($requested['disk'] ?? 0)
                : $parent->disk,
        ];

        foreach ([
            'databases' => 'database_limit',
            'allocations' => 'allocation_limit',
            'backups' => 'backup_limit',
        ] as $feature => $field) {
            $limits[$field] = $parent->{$field} === null
                ? null
                : max(0, (int) $parent->{$field}
                    + (int) ($existingFeatures[$feature] ?? 0)
                    - (int) ($requestedFeatures[$feature] ?? 0));
        }

        return $limits;
    }

    private function splitSettings(): array
    {
        $settings = $this->addons->get('server-splitter')['settings'] ?? [];

        return [
            'reserved_cpu' => max(1, (int) ($settings['reserved_cpu'] ?? 10)),
            'reserved_memory' => max(1, (int) ($settings['reserved_memory'] ?? 128)),
            'reserved_disk' => max(1, (int) ($settings['reserved_disk'] ?? 256)),
            'include_disk_usage' => (bool) ($settings['include_disk_usage'] ?? true),
            'display_reserved_limits' => (bool) ($settings['display_reserved_limits'] ?? true),
        ];
    }

    private function syncChildSubusers(Server $parent, Server $child): void
    {
        foreach ($parent->subusers()->with('user')->get() as $subuser) {
            if ($child->subusers()->where('user_id', $subuser->user_id)->exists()) {
                continue;
            }

            $this->subusers->handle($child, $subuser->user->email, $subuser->permissions);
        }
    }

    private function authorizeAddonAccess(Request $request, Server $server): void
    {
        if (!$this->addons->compatible('server-splitter', $server)) {
            abort(404, 'This addon is unavailable for the current server.');
        }
        if (!$request->user()->can(Permission::ACTION_FILE_CREATE, $server)) {
            abort(403, 'File creation permission is required to manage child servers.');
        }
    }

    private function maxSplits(): int
    {
        $settings = $this->addons->get('server-splitter')['settings'] ?? [];

        return max(0, min(20, (int) ($settings['max_splits'] ?? 4)));
    }

    private function restoreReservation(Server $server, PetalServerSplit $split, ?Server $child, Throwable $exception): void
    {
        if ($child !== null) {
            try {
                $this->deletion->withForce()->handle($child);
            } catch (Throwable $cleanupException) {
                Log::critical('Failed to remove a partially created splitter child server.', [
                    'parent_server_id' => $server->id,
                    'child_server_id' => $child->id,
                    'error' => $cleanupException->getMessage(),
                ]);
                return;
            }
        }

        try {
            DB::transaction(function () use ($server, $split): void {
                $parent = Server::query()->whereKey($server->id)->lockForUpdate()->firstOrFail();
                $lockedSplit = PetalServerSplit::query()->whereKey($split->id)->lockForUpdate()->firstOrFail();
                $limits = $this->adjustParentLimits(
                    $parent,
                    ['memory' => 0, 'cpu' => 0, 'disk' => 0],
                    ['databases' => 0, 'allocations' => 0, 'backups' => 0],
                    ['memory' => $lockedSplit->memory, 'cpu' => $lockedSplit->cpu, 'disk' => $lockedSplit->disk],
                    $this->splitFeatureLimits($lockedSplit)
                );
                $parent->forceFill($limits)->saveOrFail();
                $this->build->handle($parent, $this->buildData($parent, $limits));
                Allocation::query()
                    ->whereKey($lockedSplit->allocation_id)
                    ->whereNull('server_id')
                    ->update(['notes' => null]);
                $lockedSplit->delete();
            });
        } catch (Throwable $rollbackException) {
            Log::critical('Failed to release a server splitter resource reservation.', [
                'parent_server_id' => $server->id,
                'child_server_id' => $child?->id,
                'original_error' => $exception->getMessage(),
                'rollback_error' => $rollbackException->getMessage(),
            ]);
        }
    }

    private function recoverOrphanedSplits(Server $server): void
    {
        $stalePending = PetalServerSplit::query()
            ->where('parent_server_id', $server->id)
            ->where('state', 'pending')
            ->where('created_at', '<=', now()->subMinutes(10))
            ->orderBy('id')
            ->get();
        foreach ($stalePending as $split) {
            $this->recoverPendingSplit($server, $split);
        }

        $orphaned = PetalServerSplit::query()
            ->where('parent_server_id', $server->id)
            ->whereNull('child_server_id')
            ->whereIn('state', ['active', 'restoring'])
            ->orderBy('id')
            ->get();

        foreach ($orphaned as $split) {
            $this->releaseSplit($server, $split);
        }
    }

    private function recoverPendingSplit(Server $server, PetalServerSplit $split): void
    {
        DB::transaction(function () use ($server, $split): void {
            $parent = Server::query()->whereKey($server->id)->lockForUpdate()->firstOrFail();
            $lockedSplit = PetalServerSplit::query()->whereKey($split->id)->lockForUpdate()->firstOrFail();
            if ($lockedSplit->state !== 'pending' || $lockedSplit->child_server_id !== null) {
                return;
            }

            $allocation = Allocation::query()->whereKey($lockedSplit->allocation_id)->lockForUpdate()->first();
            if ($allocation === null) {
                Log::critical('A stale server splitter reservation references a missing allocation.', [
                    'parent_server_id' => $parent->id,
                    'split_id' => $lockedSplit->id,
                ]);
                abort(409, 'A pending child server reservation could not be recovered. Contact a panel administrator.');
            }

            if ($allocation->server_id !== null) {
                $child = Server::query()->find($allocation->server_id);
                if (
                    $child !== null
                    && (int) $child->owner_id === (int) $parent->owner_id
                    && (int) $child->node_id === (int) $parent->node_id
                    && (int) $child->memory === (int) $lockedSplit->memory
                    && (int) $child->cpu === (int) $lockedSplit->cpu
                    && (int) $child->disk === (int) $lockedSplit->disk
                    && (int) $child->database_limit === (int) $lockedSplit->database_limit
                    && (int) $child->allocation_limit === (int) $lockedSplit->allocation_limit
                    && (int) $child->backup_limit === (int) $lockedSplit->backup_limit
                    && $child->created_at >= $lockedSplit->created_at
                ) {
                    $lockedSplit->forceFill([
                        'child_server_id' => $child->id,
                        'state' => 'active',
                    ])->saveOrFail();
                    Allocation::query()->whereKey($allocation->id)->update(['notes' => null]);

                    return;
                }

                Log::critical('A stale server splitter reservation allocation is assigned to an unexpected server.', [
                    'parent_server_id' => $parent->id,
                    'split_id' => $lockedSplit->id,
                    'allocation_id' => $allocation->id,
                    'server_id' => $allocation->server_id,
                ]);

                abort(409, 'A pending child server reservation could not be recovered. Contact a panel administrator.');
            }

            $limits = $this->adjustParentLimits(
                $parent,
                ['memory' => 0, 'cpu' => 0, 'disk' => 0],
                ['databases' => 0, 'allocations' => 0, 'backups' => 0],
                ['memory' => $lockedSplit->memory, 'cpu' => $lockedSplit->cpu, 'disk' => $lockedSplit->disk],
                $this->splitFeatureLimits($lockedSplit)
            );
            $parent->forceFill($limits)->saveOrFail();
            $this->build->handle($parent, $this->buildData($parent, $limits));
            $allocation->forceFill(['notes' => null])->saveOrFail();
            $lockedSplit->delete();
        });
    }

    private function releaseSplit(Server $server, PetalServerSplit $split): void
    {
        DB::transaction(function () use ($server, $split): void {
            $parent = Server::query()->whereKey($server->id)->lockForUpdate()->firstOrFail();
            $lockedSplit = PetalServerSplit::query()->whereKey($split->id)->lockForUpdate()->firstOrFail();
            if ($lockedSplit->child_server_id !== null) {
                return;
            }

            if ($lockedSplit->state === 'active') {
                $limits = $this->adjustParentLimits(
                    $parent,
                    ['memory' => 0, 'cpu' => 0, 'disk' => 0],
                    ['databases' => 0, 'allocations' => 0, 'backups' => 0],
                    ['memory' => $lockedSplit->memory, 'cpu' => $lockedSplit->cpu, 'disk' => $lockedSplit->disk],
                    $this->splitFeatureLimits($lockedSplit)
                );
                $parent->forceFill($limits)->saveOrFail();
                $lockedSplit->forceFill(['state' => 'restoring'])->saveOrFail();
            } elseif ($lockedSplit->state !== 'restoring') {
                return;
            } else {
                $limits = [
                    'memory' => $parent->memory,
                    'cpu' => $parent->cpu,
                    'disk' => $parent->disk,
                ];
            }

            $this->build->handle($parent, $this->buildData($parent, $limits));
        });

        PetalServerSplit::query()->whereKey($split->id)->whereNull('child_server_id')->delete();
    }

    private function buildData(Server $server, array $limits): array
    {
        return array_merge($limits, [
            'database_limit' => $server->database_limit,
            'allocation_limit' => $server->allocation_limit,
            'backup_limit' => $server->backup_limit,
        ]);
    }
}
