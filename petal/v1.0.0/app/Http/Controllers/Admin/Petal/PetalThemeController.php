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
        if (!array_key_exists('custom_presets', $settings)) {
            $current = PetalSetting::query()->where('key', 'theme')->value('value');
            $current = is_string($current) ? json_decode($current, true) : [];
            $settings['custom_presets'] = is_array($current) && is_array($current['custom_presets'] ?? null)
                ? $current['custom_presets']
                : [];
        }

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
        $customPresets = is_array($saved['custom_presets'] ?? null) ? $saved['custom_presets'] : [];
        $presets = array_merge($presets, $customPresets);
        $preset = $saved['preset'] ?? config('petalTheme.preset', 'sakura-bloom');
        if (!isset($presets[$preset])) {
            $preset = array_key_exists('sakura-bloom', $presets) ? 'sakura-bloom' : (string) array_key_first($presets);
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
            'background_image' => config('petalTheme.appearance.background_image'),
            'font_family' => config('petalTheme.appearance.font_family', 'system'),
            'ambient_effect' => config('petalTheme.appearance.ambient_effect', 'none'),
            'sidebar_style' => 'fixed',
            'login_layout' => 'split-showcase',
        ], $saved, [
            'presets' => $presets,
            'custom_presets' => $customPresets,
        ]);
    }
}
