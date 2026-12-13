<?php

declare(strict_types=1);

return [
    'brand' => [
        'name' => 'Petal',
        'logo' => '/petal/Petal.svg',
        'logo_light' => '/petal/Petal.svg',
        'favicon' => '/petal/Petal.svg',
        'copyright' => 'Petal',
    ],
    'license' => env('PETAL_LICENSE_KEY', ''),
    'curseforge_api_key' => env('CURSEFORGE_API_KEY', ''),
    'preset' => env('PETAL_PRESET', 'sakura-bloom'),
    'presets' => [
        'sakura-bloom' => ['primary' => '#F06A8A', 'surface' => '#17131A', 'glass' => '#241B24', 'accent' => '#FFB3C6'],
        'midnight-orchid' => ['primary' => '#A855F7', 'surface' => '#0D0C16', 'glass' => '#17132B', 'accent' => '#C4B5FD'],
        'matcha-moss' => ['primary' => '#34D399', 'surface' => '#101917', 'glass' => '#172420', 'accent' => '#A7F3D0'],
        'frost-lotus' => ['primary' => '#6366F1', 'surface' => '#EEF2FF', 'glass' => '#FFFFFF', 'accent' => '#38BDF8'],
        'solar-flare' => ['primary' => '#F59E0B', 'surface' => '#17130F', 'glass' => '#261E16', 'accent' => '#FB923C'],
        'cyber-petal' => ['primary' => '#22D3EE', 'surface' => '#08111F', 'glass' => '#0B1C30', 'accent' => '#E879F9'],
        'oceanic-jade' => ['primary' => '#2DD4BF', 'surface' => '#0B1719', 'glass' => '#102729', 'accent' => '#86EFAC'],
        'ember-rose' => ['primary' => '#FB7185', 'surface' => '#1B1116', 'glass' => '#2A171F', 'accent' => '#FDBA74'],
        'arctic-blue' => ['primary' => '#60A5FA', 'surface' => '#101722', 'glass' => '#192638', 'accent' => '#A5F3FC'],
        'twilight-plum' => ['primary' => '#C084FC', 'surface' => '#17121F', 'glass' => '#261B32', 'accent' => '#F0ABFC'],
        'glacier-mint' => ['primary' => '#5EEAD4', 'surface' => '#111B1B', 'glass' => '#1A2B29', 'accent' => '#BAF7D0'],
        'desert-dusk' => ['primary' => '#F4A261', 'surface' => '#201711', 'glass' => '#332419', 'accent' => '#E9C46A'],
        'rose-quartz' => ['primary' => '#E879A9', 'surface' => '#1E141B', 'glass' => '#30202B', 'accent' => '#FBCFE8'],
        'forest-fern' => ['primary' => '#84CC16', 'surface' => '#141A12', 'glass' => '#222D1C', 'accent' => '#D9F99D'],
        'lunar-silver' => ['primary' => '#CBD5E1', 'surface' => '#151A22', 'glass' => '#232B36', 'accent' => '#93C5FD'],
    ],
    'colors' => [
        'primary' => env('PETAL_PRIMARY', null),
        'surface' => env('PETAL_SURFACE', null),
        'glass' => env('PETAL_GLASS', null),
        'accent' => env('PETAL_ACCENT', null),
    ],
    'appearance' => [
        'border_radius' => 12,
        'glass_blur' => 18,
        'background_image' => null,
        'font_family' => 'system',
        'ambient_effect' => 'none',
        'login_layout' => 'split-showcase',
    ],
    'layout' => [
        'sidebar_style' => 'fixed',
        'navigation_links' => [],
        'footer_columns' => [],
    ],
    'announcements' => [
        'enabled' => false,
        'type' => 'info',
        'message' => '',
        'dismissible' => true,
        'starts_at' => null,
        'ends_at' => null,
    ],
    'maintenance' => [
        'enabled' => false,
        'message' => 'We are applying a fresh layer of Petal.',
        'scheduled_at' => null,
        'ends_at' => null,
        'bypass_permissions' => ['administrator'],
    ],
    'widgets' => [
        'discord_guild_id' => null,
        'node_status_strip' => true,
        'billing_cta' => null,
        'knowledgebase_links' => [],
    ],
];
