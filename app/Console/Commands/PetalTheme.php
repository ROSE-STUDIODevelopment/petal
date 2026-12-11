<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;

class PetalTheme extends Command
{
    protected $signature = 'petal:theme {--preset= : Preset ID}';
    protected $description = 'Switch a Petal preset and warm theme configuration.';

    public function handle(): int
    {
        $presets = array_keys(config('petalTheme.presets', []));
        if (Schema::hasTable('petal_settings')) {
            $saved = DB::table('petal_settings')->where('key', 'theme')->value('value');
            $saved = is_string($saved) ? json_decode($saved, true) : [];
            $customPresets = is_array($saved) && is_array($saved['custom_presets'] ?? null)
                ? array_keys($saved['custom_presets'])
                : [];
            $presets = array_values(array_unique(array_merge($presets, $customPresets)));
        }
        $preset = (string) ($this->option('preset') ?: $this->choice('Select a Petal preset', $presets));
        if (!in_array($preset, $presets, true)) {
            $this->error("Unknown preset: {$preset}");
            return self::INVALID;
        }
        $tokens = config("petalTheme.presets.{$preset}");
        if (Schema::hasTable('petal_settings')) {
            $saved = DB::table('petal_settings')->where('key', 'theme')->value('value');
            $saved = is_string($saved) ? json_decode($saved, true) : [];
            $customPresets = is_array($saved) && is_array($saved['custom_presets'] ?? null)
                ? $saved['custom_presets']
                : [];
            $custom = $customPresets[$preset] ?? null;
            if (is_array($custom)) {
                $tokens = $custom;
            }
        }
        $tokens = array_intersect_key(is_array($tokens) ? $tokens : [], array_flip(['primary', 'surface', 'glass', 'accent']));
        $theme = [
            'preset' => $preset,
            ...$tokens,
        ];
        if (Schema::hasTable('petal_settings')) {
            DB::transaction(function () use ($theme): void {
                $current = DB::table('petal_settings')->where('key', 'theme')->value('value');
                $settings = is_string($current) ? json_decode($current, true) : [];
                $settings = is_array($settings) ? $settings : [];
                $settings = array_merge($settings, $theme);
                $row = [
                    'value' => json_encode($settings, JSON_THROW_ON_ERROR),
                    'group' => 'appearance',
                    'updated_at' => now(),
                ];
                if (DB::table('petal_settings')->where('key', 'theme')->exists()) {
                    DB::table('petal_settings')->where('key', 'theme')->update($row);
                } else {
                    DB::table('petal_settings')->insert($row + ['key' => 'theme', 'created_at' => now()]);
                }
            });
        }
        $env = base_path('.env');
        if (File::isFile($env)) {
            $contents = (string) File::get($env);
            if (preg_match('/^PETAL_PRESET=.*$/m', $contents)) {
                $contents = preg_replace('/^PETAL_PRESET=.*$/m', 'PETAL_PRESET=' . $preset, $contents) ?? $contents;
            } else {
                $contents .= (str_ends_with($contents, PHP_EOL) ? '' : PHP_EOL) . 'PETAL_PRESET=' . $preset . PHP_EOL;
            }
            if (File::put($env, $contents) === false) {
                $this->error('Could not update PETAL_PRESET in .env.');
                return self::FAILURE;
            }
        }
        putenv('PETAL_PRESET=' . $preset);
        $this->call('config:clear');
        $this->call('view:clear');
        $this->info("Petal preset switched to {$preset}");
        $this->table(['Preset', 'Primary', 'Surface', 'Glass', 'Accent'], [
            [$preset, ...array_values($tokens)]
        ]);
        return self::SUCCESS;
    }
}
