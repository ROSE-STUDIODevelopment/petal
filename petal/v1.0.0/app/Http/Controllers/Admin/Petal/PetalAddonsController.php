<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Admin\Petal;

use Illuminate\Http\JsonResponse;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Admin\Petal\PetalAddonRequest;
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
}
