<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Petal;

use Pterodactyl\Models\PetalAddon;
use Pterodactyl\Models\Server;

class AddonRegistry
{
    private const CATALOG = [
        'marketplace' => [
            'name' => 'Marketplace',
            'description' => 'Search and install Minecraft plugins, mods, modpacks, and datapacks.',
            'kind' => 'minecraft-marketplace',
        ],
        'minecraft-config-editor' => [
            'name' => 'Minecraft Config Editor',
            'description' => 'Edit supported Minecraft server configuration files from the panel.',
            'kind' => 'minecraft-config-editor',
        ],
        'minecraft-version-changer' => [
            'name' => 'Minecraft Version Changer',
            'description' => 'Browse PaperMC and MCJars server software, versions, and JAR builds.',
            'kind' => 'minecraft-version-changer',
        ],
        'server-splitter' => [
            'name' => 'Server Splitter',
            'description' => 'Create and manage child servers from this server’s available resources.',
            'kind' => 'server-splitter',
        ],
    ];

    public function catalog(): array
    {
        $stored = PetalAddon::query()->get()->keyBy('addon');
        $addons = [];

        foreach (self::CATALOG as $id => $definition) {
            $row = $stored->get($id);
            $settings = $row && is_array($row->settings) ? $row->settings : [];
            $sidebarName = $settings['sidebar_name'] ?? null;
            $addons[] = array_merge($definition, [
                'id' => $id,
                'name' => is_string($sidebarName) && trim($sidebarName) !== ''
                    ? trim($sidebarName)
                    : $definition['name'],
                'enabled' => $row ? (bool) $row->enabled : true,
                'egg_ids' => $row ? $this->ids($row->egg_ids) : [],
                'nest_ids' => $row ? $this->ids($row->nest_ids) : [],
                'settings' => $settings,
            ]);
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
                'settings' => $this->sanitizeSettings($data['settings'] ?? [], $addon),
            ]
        );

        return $this->get($addon);
    }

    public function compatible(string $addon, Server $server): bool
    {
        $item = $this->get($addon);
        return $item !== null && $this->isCompatible($item, $server);
    }

    private function isCompatible(array $item, Server $server): bool
    {
        if (!$item['enabled']) {
            return false;
        }

        $eggOverride = $item['settings']['egg_overrides'][(string) $server->egg_id] ?? null;
        if (is_bool($eggOverride)) {
            return $eggOverride;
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

    public function forEgg(\Pterodactyl\Models\Egg $egg): array
    {
        return array_map(function (array $item) use ($egg): array {
            $override = $item['settings']['egg_overrides'][(string) $egg->id] ?? null;
            $item['enabled_for_egg'] = $item['enabled'] && (is_bool($override)
                ? $override
                : (($item['egg_ids'] === [] || in_array((int) $egg->id, $item['egg_ids'], true))
                    && ($item['nest_ids'] === [] || in_array((int) $egg->nest_id, $item['nest_ids'], true))));

            return $item;
        }, $this->catalog());
    }

    public function splitChildEggIds(int $sourceEggId): array
    {
        $settings = $this->get('server-splitter')['settings'] ?? [];
        $rules = is_array($settings['child_egg_rules'] ?? null) ? $settings['child_egg_rules'] : [];
        $eggIds = $rules[(string) $sourceEggId] ?? [$sourceEggId];

        return $this->ids($eggIds);
    }

    public function updateSplitChildEggIds(int $sourceEggId, array $eggIds): void
    {
        $item = $this->get('server-splitter');
        if ($item === null) {
            return;
        }

        $settings = $item['settings'];
        $rules = is_array($settings['child_egg_rules'] ?? null) ? $settings['child_egg_rules'] : [];
        $normalized = $this->ids($eggIds);
        if ($normalized === [$sourceEggId]) {
            unset($rules[(string) $sourceEggId]);
        } else {
            $rules[(string) $sourceEggId] = $normalized;
        }
        $settings['child_egg_rules'] = $rules;

        PetalAddon::query()->updateOrCreate(
            ['addon' => 'server-splitter'],
            [
                'enabled' => (bool) $item['enabled'],
                'egg_ids' => $item['egg_ids'],
                'nest_ids' => $item['nest_ids'],
                'settings' => $settings,
            ]
        );
    }

    public function updateEggOverrides(array $addons, \Pterodactyl\Models\Egg $egg): void
    {
        foreach ($addons as $addon => $enabled) {
            if (!array_key_exists($addon, self::CATALOG) || !is_bool($enabled)) {
                continue;
            }

            $item = $this->get($addon);
            if ($item === null) {
                continue;
            }

            $settings = $item['settings'];
            $overrides = is_array($settings['egg_overrides'] ?? null) ? $settings['egg_overrides'] : [];
            $default = $item['enabled'] && ($item['egg_ids'] === [] || in_array((int) $egg->id, $item['egg_ids'], true))
                && ($item['nest_ids'] === [] || in_array((int) $egg->nest_id, $item['nest_ids'], true));
            if ($enabled === $default) {
                unset($overrides[(string) $egg->id]);
            } else {
                $overrides[(string) $egg->id] = $enabled;
            }
            $settings['egg_overrides'] = $overrides;

            PetalAddon::query()->updateOrCreate(
                ['addon' => $addon],
                [
                    'enabled' => (bool) $item['enabled'],
                    'egg_ids' => $item['egg_ids'],
                    'nest_ids' => $item['nest_ids'],
                    'settings' => $settings,
                ]
            );
        }
    }

    private function sanitizeSettings(mixed $value, string $addon): array
    {
        if (!is_array($value)) {
            return [];
        }

        $settings = $value;
        $settings['sidebar_name'] = isset($value['sidebar_name']) && is_string($value['sidebar_name'])
            ? mb_substr(trim($value['sidebar_name']), 0, 40)
            : '';
        $allowedIcons = [
            'PuzzleIcon',
            'AdjustmentsIcon',
            'CubeIcon',
            'DownloadIcon',
            'TerminalIcon',
            'CogIcon',
            'GlobeIcon',
            'ServerIcon',
            'DatabaseIcon',
            'CodeIcon',
            'ShieldCheckIcon',
            'PhotographIcon',
            'CloudDownloadIcon',
            'LightningBoltIcon',
        ];
        $settings['sidebar_icon'] = isset($value['sidebar_icon']) && in_array($value['sidebar_icon'], $allowedIcons, true)
            ? $value['sidebar_icon']
            : 'PuzzleIcon';

        $settings['max_splits'] = isset($value['max_splits']) && is_numeric($value['max_splits'])
            ? max(0, min(20, (int) $value['max_splits']))
            : 4;
        if ($addon === 'server-splitter') {
            $settings['reserved_cpu'] = isset($value['reserved_cpu']) && is_numeric($value['reserved_cpu'])
                ? max(1, min(100000, (int) $value['reserved_cpu']))
                : 10;
            $settings['reserved_memory'] = isset($value['reserved_memory']) && is_numeric($value['reserved_memory'])
                ? max(1, min(1000000000, (int) $value['reserved_memory']))
                : 128;
            $settings['reserved_disk'] = isset($value['reserved_disk']) && is_numeric($value['reserved_disk'])
                ? max(1, min(1000000000, (int) $value['reserved_disk']))
                : 256;
            $settings['include_disk_usage'] = isset($value['include_disk_usage'])
                ? filter_var($value['include_disk_usage'], FILTER_VALIDATE_BOOLEAN)
                : true;
            $settings['display_reserved_limits'] = isset($value['display_reserved_limits'])
                ? filter_var($value['display_reserved_limits'], FILTER_VALIDATE_BOOLEAN)
                : true;
        }

        $overrides = is_array($value['egg_overrides'] ?? null) ? $value['egg_overrides'] : [];
        $settings['egg_overrides'] = [];
        foreach ($overrides as $eggId => $enabled) {
            if (ctype_digit((string) $eggId) && (int) $eggId > 0 && is_bool($enabled)) {
                $settings['egg_overrides'][(string) $eggId] = $enabled;
            }
        }

        $childEggRules = is_array($value['child_egg_rules'] ?? null) ? $value['child_egg_rules'] : [];
        $settings['child_egg_rules'] = [];
        foreach ($childEggRules as $eggId => $eggIds) {
            if (ctype_digit((string) $eggId) && (int) $eggId > 0 && is_array($eggIds)) {
                $settings['child_egg_rules'][(string) $eggId] = $this->ids($eggIds);
            }
        }

        return $settings;
    }

    public function forServer(Server $server): array
    {
        return array_values(array_filter(
            $this->catalog(),
            fn (array $item): bool => $this->isCompatible($item, $server)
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
