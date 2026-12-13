<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Client\Servers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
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
use Throwable;

class ServerSplitterController extends ClientApiController
{
    public function __construct(
        private readonly AddonRegistry $addons,
        private readonly ServerCreationService $creation,
        private readonly BuildModificationService $build,
        private readonly ServerDeletionService $deletion
    ) {
        parent::__construct();
    }

    public function index(Request $request, Server $server): JsonResponse
    {
        $this->authorize($request, $server);
        $this->recoverOrphanedSplits($server);
        $server = $server->fresh();
        $children = PetalServerSplit::query()
            ->where('parent_server_id', $server->id)
            ->with('child:id,name,status')
            ->orderBy('id')
            ->get()
            ->filter(static fn (PetalServerSplit $split): bool => $split->child !== null)
            ->map(static fn (PetalServerSplit $split): array => [
                'id' => $split->child->id,
                'name' => $split->child->name,
                'status' => $split->child->status,
                'memory' => $split->memory,
                'cpu' => $split->cpu,
                'disk' => $split->disk,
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
        $this->authorize($request, $server);
        if ((int) $request->user()->id !== (int) $server->owner_id) {
            abort(403, 'Only the server owner can create child servers.');
        }
        $server->validateCurrentState();

        $data = $request->validate([
            'name' => ['required', 'string', 'min:1', 'max:191'],
            'egg_id' => ['required', 'integer', 'min:1', 'exists:eggs,id'],
            'memory' => ['required', 'integer', 'min:128'],
            'cpu' => ['required', 'integer', 'min:1', 'max:100000'],
            'disk' => ['required', 'integer', 'min:256'],
            'environment' => ['sometimes', 'array', 'max:100'],
            'environment.*' => ['nullable', 'string', 'max:1000'],
        ]);
        if (!in_array((int) $data['egg_id'], $this->addons->splitChildEggIds((int) $server->egg_id), true)) {
            abort(422, 'The selected egg is not enabled for child servers.');
        }

        $reservation = DB::transaction(function () use ($server, $data): PetalServerSplit {
            $parent = Server::query()->whereKey($server->id)->lockForUpdate()->firstOrFail();
            $maxSplits = $this->maxSplits();
            $count = PetalServerSplit::query()->where('parent_server_id', $parent->id)->count();
            if ($maxSplits < 1 || $count >= $maxSplits) {
                throw ValidationException::withMessages([
                    'name' => ['The maximum number of child servers has been reached.'],
                ]);
            }

            foreach (['memory', 'cpu', 'disk'] as $limit) {
                if ($parent->{$limit} < 1 || (int) $data[$limit] >= $parent->{$limit}) {
                    throw ValidationException::withMessages([
                        $limit => ["A finite {$limit} limit is required, and the parent must retain some resources."],
                    ]);
                }
            }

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

            $parent->forceFill([
                'memory' => $parent->memory - (int) $data['memory'],
                'cpu' => $parent->cpu - (int) $data['cpu'],
                'disk' => $parent->disk - (int) $data['disk'],
            ])->saveOrFail();
            $this->build->handle($parent, $this->buildData($parent, [
                'memory' => $parent->memory,
                'cpu' => $parent->cpu,
                'disk' => $parent->disk,
            ]));

            return PetalServerSplit::query()->create([
                'parent_server_id' => $parent->id,
                'allocation_id' => $allocation->id,
                'memory' => (int) $data['memory'],
                'cpu' => (int) $data['cpu'],
                'disk' => (int) $data['disk'],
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
                'owner_id' => $server->owner_id,
                'node_id' => $server->node_id,
                'allocation_id' => $reservation->allocation_id,
                'nest_id' => $egg->nest_id,
                'egg_id' => $egg->id,
                'memory' => (int) $data['memory'],
                'swap' => 0,
                'cpu' => (int) $data['cpu'],
                'disk' => (int) $data['disk'],
                'io' => $server->io,
                'threads' => null,
                'oom_disabled' => $server->oom_disabled,
                'startup' => $egg->startup,
                'image' => $image,
                'database_limit' => 0,
                'allocation_limit' => 0,
                'backup_limit' => 0,
                'skip_scripts' => false,
                'environment' => $environment,
            ]);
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

    public function destroy(Request $request, Server $server, Server $child): JsonResponse
    {
        $this->authorize($request, $server);
        if ((int) $request->user()->id !== (int) $server->owner_id) {
            abort(403, 'Only the server owner can remove child servers.');
        }

        $split = PetalServerSplit::query()
            ->where('parent_server_id', $server->id)
            ->where('child_server_id', $child->id)
            ->firstOrFail();
        if (PetalServerSplit::query()->where('parent_server_id', $child->id)->exists()) {
            throw ValidationException::withMessages([
                'child' => ['Delete this child server’s own children before removing it.'],
            ]);
        }
        $this->deletion->handle($child);
        $split->forceFill(['child_server_id' => null])->saveOrFail();
        $this->releaseSplit($server, $split);

        return response()->json([], 204);
    }

    private function authorize(Request $request, Server $server): void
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
                $limits = [
                    'memory' => $parent->memory + $lockedSplit->memory,
                    'cpu' => $parent->cpu + $lockedSplit->cpu,
                    'disk' => $parent->disk + $lockedSplit->disk,
                ];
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

            $limits = [
                'memory' => $parent->memory + $lockedSplit->memory,
                'cpu' => $parent->cpu + $lockedSplit->cpu,
                'disk' => $parent->disk + $lockedSplit->disk,
            ];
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
                $limits = [
                    'memory' => $parent->memory + $lockedSplit->memory,
                    'cpu' => $parent->cpu + $lockedSplit->cpu,
                    'disk' => $parent->disk + $lockedSplit->disk,
                ];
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
            'backup_limit' => $server->backup_limit ?? 0,
        ]);
    }
}
