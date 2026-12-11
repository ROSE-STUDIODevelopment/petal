<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Admin\Petal;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Admin\Petal\PetalSettingsRequest;
use Pterodactyl\Models\PetalSetting;

class PetalThemeController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json($this->settings());
    }

    public function store(PetalSettingsRequest $request): JsonResponse
    {
        $settings = $request->validated();

        DB::transaction(function () use ($settings): void {
            PetalSetting::query()->updateOrCreate(
                ['key' => 'theme'],
                [
                    'value' => json_encode($settings, JSON_THROW_ON_ERROR),
                    'group' => 'appearance',
                ]
            );
        });

        return response()->json($this->settings());
    }

    private function settings(): array
    {
        $presets = config('petalTheme.presets', []);
        $saved = PetalSetting::query()->where('key', 'theme')->value('value');
        $saved = is_string($saved) ? json_decode($saved, true) : [];
        $saved = is_array($saved) ? $saved : [];
        $preset = $saved['preset'] ?? config('petalTheme.preset', 'sakura-bloom');
        if (!isset($presets[$preset])) {
            $preset = 'sakura-bloom';
        }
        $tokens = array_merge(
            $presets[$preset],
            array_filter(config('petalTheme.colors', []), static fn ($value): bool => is_string($value) && $value !== '')
        );

        return array_merge([
            'presets' => $presets,
            'site_name' => config('petalTheme.brand.name', 'Petal'),
            'preset' => $preset,
            'primary' => $tokens['primary'],
            'surface' => $tokens['surface'],
            'glass' => $tokens['glass'],
            'accent' => $tokens['accent'],
            'border_radius' => 12,
            'glass_blur' => 18,
            'sidebar_style' => 'fixed',
            'login_layout' => 'split-showcase',
        ], $saved);
    }
}
