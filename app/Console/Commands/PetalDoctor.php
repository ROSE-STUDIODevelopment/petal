<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;

class PetalDoctor extends Command
{
    protected $signature = 'petal:doctor';
    protected $description = 'Diagnose Petal installation health.';

    public function handle(): int
    {
        $checks = [
            'PHP 8.2+' => PHP_VERSION_ID >= 80200,
            'Node.js' => $this->commandExists('node'),
            'Composer' => $this->commandExists('composer'),
            'Petal package' => File::isDirectory(base_path('petal/v1.0.0')),
            'Petal config' => File::isFile(config_path('petalTheme.php')),
            'Storage writable' => is_writable(storage_path()),
            'Bootstrap cache writable' => is_writable(base_path('bootstrap/cache')),
            'Petal settings table' => Schema::hasTable('petal_settings'),
            'Public Petal asset' => File::isFile(base_path('petal/v1.0.0/public/petal/Petal.svg')),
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
        $path = trim((string) shell_exec("command -v " . escapeshellarg($command) . " 2>/dev/null"));
        return $path !== '';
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
