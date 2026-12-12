<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Petal;

use Pterodactyl\Models\PetalAddon;
use Pterodactyl\Models\Server;

class AddonRegistry
{
    private const CATALOG = [
        'plugin-installer' => [
            'name' => 'Plugin Marketplace',
            'description' => 'Search real Modrinth plugin releases and install them into the plugins directory.',
            'kind' => 'minecraft-plugin',
        ],
        'mod-installer' => [
            'name' => 'Mod Marketplace',
            'description' => 'Search real Modrinth mod releases and install loader-compatible files into the mods directory.',
            'kind' => 'minecraft-mod',
        ],
        'modpack-installer' => [
            'name' => 'Modpack Downloader',
            'description' => 'Download Modrinth .mrpack modpacks for manual import and server setup.',
            'kind' => 'minecraft-modpack',
        ],
        'datapack-installer' => [
            'name' => 'Datapack Downloader',
            'description' => 'Download Modrinth datapack ZIP archives into a configured world datapacks directory.',
            'kind' => 'minecraft-datapack',
        ],
        'file-downloader' => [
            'name' => 'Trusted File Downloader',
            'description' => 'Download a direct HTTPS file to a validated server directory.',
            'kind' => 'manual-file',
        ],
        'world-installer' => [
            'name' => 'World Archive Installer',
            'description' => 'Download a trusted world or map archive to the server root for manual extraction.',
            'kind' => 'world-archive',
        ],
        'minecraft-icon' => [
            'name' => 'Minecraft Server Icon',
            'description' => 'Download a trusted PNG server icon to the server root as server-icon.png.',
            'kind' => 'minecraft-icon',
        ],
        'server-properties' => [
            'name' => 'Server Properties',
            'description' => 'View and edit the Minecraft server.properties file.',
            'kind' => 'minecraft-server-properties',
        ],
        'hytale-mod' => [
            'name' => 'Hytale Mod Downloader',
            'description' => 'Download a trusted Hytale mod file to the configured mods directory.',
            'kind' => 'hytale-mod',
        ],
        'hytale-prefab' => [
            'name' => 'Hytale Prefab Downloader',
            'description' => 'Download a trusted Hytale prefab file to the configured prefabs directory.',
            'kind' => 'hytale-prefab',
        ],
        'fivem-resource' => [
            'name' => 'FiveM Resource Downloader',
            'description' => 'Download a trusted FiveM resource archive to the resources directory.',
            'kind' => 'fivem-resource',
        ],
        'fivem-artifact' => [
            'name' => 'FiveM Artifact Downloader',
            'description' => 'Download a trusted FiveM artifact archive for a manual server update.',
            'kind' => 'fivem-artifact',
        ],
        'dayz-mod' => [
            'name' => 'DayZ Mod Downloader',
            'description' => 'Download a trusted DayZ mod archive for manual extraction and startup configuration.',
            'kind' => 'dayz-mod',
        ],
        'rust-plugin' => [
            'name' => 'Rust Plugin Downloader',
            'description' => 'Download a trusted Rust plugin to the Oxide plugins directory.',
            'kind' => 'rust-plugin',
        ],
        'palworld-mod' => [
            'name' => 'Palworld Mod Downloader',
            'description' => 'Download a trusted Palworld mod file to the LogicMods directory.',
            'kind' => 'palworld-mod',
        ],
        'version-switcher' => [
            'name' => 'Egg Version Variables',
            'description' => 'Update an editable server or game version variable through Pterodactyl startup controls.',
            'kind' => 'version-switcher',
        ],
        'egg-switcher' => [
            'name' => 'Egg Switcher',
            'description' => 'Move this server to a compatible egg, with optional reinstall control.',
            'kind' => 'egg-switcher',
        ],
        'server-duplicator' => [
            'name' => 'Server Duplicator',
            'description' => 'Create a new server with the same egg and resource limits using normal Pterodactyl provisioning.',
            'kind' => 'server-duplicator',
        ],
    ];

    public function catalog(): array
    {
        $stored = PetalAddon::query()->get()->keyBy('addon');
        $addons = [];

        foreach (self::CATALOG as $id => $definition) {
            $row = $stored->get($id);
            $addons[] = $definition + [
                'id' => $id,
                'enabled' => $row ? (bool) $row->enabled : true,
                'egg_ids' => $row ? $this->ids($row->egg_ids) : [],
                'nest_ids' => $row ? $this->ids($row->nest_ids) : [],
                'settings' => $row && is_array($row->settings) ? $row->settings : [],
            ];
        }

        return $addons;
    }

    public function get(string $addon): ?array
    {
        foreach ($this->catalog() as $item) {
            if ($item['id'] === $addon) {
                return $item;
            }
        }

        return null;
    }

    public function update(string $addon, array $data): ?array
    {
        if (!array_key_exists($addon, self::CATALOG)) {
            return null;
        }

        PetalAddon::query()->updateOrCreate(
            ['addon' => $addon],
            [
                'enabled' => (bool) ($data['enabled'] ?? true),
                'egg_ids' => array_values(array_unique(array_map('intval', $data['egg_ids'] ?? []))),
                'nest_ids' => array_values(array_unique(array_map('intval', $data['nest_ids'] ?? []))),
                'settings' => is_array($data['settings'] ?? null) ? $data['settings'] : [],
            ]
        );

        return $this->get($addon);
    }

    public function compatible(string $addon, Server $server): bool
    {
        $item = $this->get($addon);
        if ($item === null || !$item['enabled']) {
            return false;
        }

        $eggIds = $item['egg_ids'];
        if ($eggIds !== [] && !in_array((int) $server->egg_id, $eggIds, true)) {
            return false;
        }

        $nestIds = $item['nest_ids'];
        if ($nestIds !== [] && !in_array((int) $server->nest_id, $nestIds, true)) {
            return false;
        }

        return true;
    }

    public function forServer(Server $server): array
    {
        return array_values(array_filter(
            $this->catalog(),
            fn (array $item): bool => $this->compatible((string) $item['id'], $server)
        ));
    }

    private function ids(mixed $value): array
    {
        if (!is_array($value)) {
            return [];
        }

        return array_values(array_unique(array_filter(
            array_map('intval', $value),
            fn (int $id): bool => $id > 0
        )));
    }
}
