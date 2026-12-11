<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\Process\Process;
use Throwable;

class PetalDoctor extends Command
{
    protected $signature = 'petal:doctor';
    protected $description = 'Diagnose Petal installation health.';

    public function handle(): int
    {
        $settingsTable = false;
        try {
            $settingsTable = Schema::hasTable('petal_settings');
        } catch (Throwable) {
            $settingsTable = false;
        }
        $preset = config('petalTheme.preset');
        $knownPresets = array_keys(config('petalTheme.presets', []));
        if ($settingsTable) {
            try {
                $saved = DB::table('petal_settings')->where('key', 'theme')->value('value');
                $saved = is_string($saved) ? json_decode($saved, true) : [];
                if (is_array($saved)) {
                    $preset = $saved['preset'] ?? $preset;
                    $custom = is_array($saved['custom_presets'] ?? null)
                        ? array_keys($saved['custom_presets'])
                        : [];
                    $knownPresets = array_merge($knownPresets, $custom);
                }
            } catch (Throwable) {
                $knownPresets = array_keys(config('petalTheme.presets', []));
            }
        }
        $assetsPath = base_path('public/assets');

        $checks = [
            'PHP 8.2+' => PHP_VERSION_ID >= 80200,
            'Node.js' => $this->commandExists('node'),
            'Yarn' => $this->commandExists('yarn'),
            'Petal package' => File::isDirectory(base_path('petal/v1.0.0')),
            'Petal config' => File::isFile(config_path('petalTheme.php')),
            'Storage writable' => is_writable(storage_path()),
            'Bootstrap cache writable' => is_writable(base_path('bootstrap/cache')),
            'Petal settings table' => $settingsTable,
            'Public Petal asset' => File::isFile(base_path('petal/v1.0.0/public/petal/Petal.svg')),
            'Compiled panel assets' => File::isDirectory($assetsPath) && count(File::files($assetsPath)) > 0,
            'Active Petal preset' => is_string($preset) && in_array($preset, $knownPresets, true),
            'No legacy identifiers' => !$this->hasLegacyIdentifiers(),
        ];
        $rows = [];
        $failed = false;
        foreach ($checks as $name => $ok) {
            $rows[] = [$name, $ok ? '<info>PASS</info>' : '<error>FAIL</error>'];
            $failed = $failed || !$ok;
        }
        $this->table(['Diagnostic', 'Status'], $rows);
        return $failed ? self::FAILURE : self::SUCCESS;
    }

    private function commandExists(string $command): bool
    {
        $process = new Process([$command, '--version'], base_path());
        try {
            $process->run();
        } catch (Throwable) {
            return false;
        }

        return $process->isSuccessful();
    }

    private function hasLegacyIdentifiers(): bool
    {
        $legacy = 'a' . 'rix';
        foreach (['app', 'config', 'routes', 'resources', 'petal'] as $directory) {
            $path = base_path($directory);
            if (!is_dir($path)) {
                continue;
            }
            $iterator = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($path));
            foreach ($iterator as $file) {
                if (!$file->isFile() || str_contains($file->getPathname(), '.git')) {
                    continue;
                }
                try {
                    $content = $file->getContents();
                } catch (\Throwable) {
                    continue;
                }
                if (stripos($content, $legacy) !== false) {
                    return true;
                }
            }
        }
        return false;
    }
}
