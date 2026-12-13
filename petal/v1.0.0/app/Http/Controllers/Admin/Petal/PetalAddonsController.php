<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Admin\Petal;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Admin\Petal\PetalAddonRequest;
use Pterodactyl\Models\Egg;
use Pterodactyl\Services\Petal\AddonRegistry;

class PetalAddonsController extends Controller
{
    public function __construct(private readonly AddonRegistry $registry)
    {
    }

    public function index(): JsonResponse
    {
        return response()->json(['addons' => $this->registry->catalog()]);
    }

    public function show(string $addon): JsonResponse
    {
        $item = $this->registry->get($addon);
        if ($item === null) {
            abort(404, 'Unknown Petal addon.');
        }

        return response()->json(['addon' => $item]);
    }

    public function update(PetalAddonRequest $request, string $addon): JsonResponse
    {
        $item = $this->registry->update($addon, $request->validated());
        if ($item === null) {
            abort(404, 'Unknown Petal addon.');
        }

        return response()->json(['addon' => $item]);
    }

    public function eggIndex(Egg $egg): JsonResponse
    {
        return response()->json([
            'egg' => ['id' => $egg->id, 'name' => $egg->name],
            'addons' => $this->registry->forEgg($egg),
            'target_eggs' => Egg::query()->orderBy('name')->get(['id', 'name']),
            'split_child_egg_ids' => $this->registry->splitChildEggIds((int) $egg->id),
        ]);
    }

    public function updateEgg(Request $request, Egg $egg): JsonResponse
    {
        $data = $request->validate([
            'addons' => ['required', 'array', 'max:100'],
            'addons.*' => ['required', 'boolean'],
            'split_child_egg_ids' => ['sometimes', 'array', 'max:500'],
            'split_child_egg_ids.*' => ['integer', 'min:1', 'exists:eggs,id'],
        ]);
        $known = array_column($this->registry->catalog(), 'id');
        if (array_diff(array_keys($data['addons']), $known) !== []) {
            abort(422, 'The addon selection contains an unknown addon.');
        }

        DB::transaction(function () use ($data, $egg): void {
            $this->registry->updateEggOverrides(
                array_map(static fn ($enabled): bool => filter_var($enabled, FILTER_VALIDATE_BOOLEAN), $data['addons']),
                $egg
            );
            if (array_key_exists('split_child_egg_ids', $data)) {
                $this->registry->updateSplitChildEggIds((int) $egg->id, $data['split_child_egg_ids']);
            }
        });

        return $this->eggIndex($egg);
    }
}
