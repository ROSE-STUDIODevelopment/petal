<?php

namespace Pterodactyl\Http\ViewComposers;

use Illuminate\Support\Facades\Schema;
use Pterodactyl\Models\PetalSetting;
use Pterodactyl\Contracts\Repository\SettingsRepositoryInterface;

class PetalConfiguration
{
    public function __construct(private SettingsRepositoryInterface $settings)
    {
    }

    private function rgbFromHex(string $hex): string
    {
        $hex = ltrim($hex, '#');
        if (strlen($hex) === 3) {
            $hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
        }
        $r = hexdec(substr($hex, 0, 2));
        $g = hexdec(substr($hex, 2, 2));
        $b = hexdec(substr($hex, 4, 2));

        return "$r $g $b";
    }

    private function defaultLinks(): array
    {
        return [
            'general' => [
                'name' => 'general',
                'permission' => [],
                'nests' => [],
                'eggs' => [],
                'active' => true,
                'links' => [
                    [
                        'icon' => 'HiOutlineViewGrid',
                        'name' => 'dashboard',
                        'url' => '/',
                        'permission' => [],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                    [
                        'icon' => 'HiOutlineTerminal',
                        'name' => 'console',
                        'url' => '/console',
                        'permission' => [],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                    [
                        'icon' => 'HiOutlineCog',
                        'name' => 'settings',
                        'url' => '/settings',
                        'permission' => ['settings.*', 'file.sftp'],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                    [
                        'icon' => 'HiOutlineEye',
                        'name' => 'activity',
                        'url' => '/activity',
                        'permission' => ['activity.*'],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                ],
            ],
            'management' => [
                'name' => 'management',
                'permission' => [],
                'nests' => [],
                'eggs' => [],
                'active' => true,
                'links' => [
                    [
                        'icon' => 'HiOutlineFolderOpen',
                        'name' => 'files',
                        'url' => '/files',
                        'permission' => ['file.*'],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                    [
                        'icon' => 'HiOutlineDatabase',
                        'name' => 'databases',
                        'url' => '/databases',
                        'permission' => ['database.*'],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                    [
                        'icon' => 'HiOutlineArchive',
                        'name' => 'backups',
                        'url' => '/backups',
                        'permission' => ['backup.*'],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                    [
                        'icon' => 'HiOutlineGlobe',
                        'name' => 'network',
                        'url' => '/network',
                        'permission' => ['network.*'],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                ],
            ],
            'configuration' => [
                'name' => 'configuration',
                'permission' => [],
                'nests' => [],
                'eggs' => [],
                'active' => true,
                'links' => [
                    [
                        'icon' => 'HiOutlineCalendar',
                        'name' => 'schedules',
                        'url' => '/schedules',
                        'permission' => ['schedule.*'],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                    [
                        'icon' => 'HiOutlineUsers',
                        'name' => 'users',
                        'url' => '/users',
                        'permission' => ['user.*'],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                    [
                        'icon' => 'HiOutlineAdjustments',
                        'name' => 'startup',
                        'url' => '/startup',
                        'permission' => ['startup.*'],
                        'nests' => [],
                        'eggs' => [],
                        'active' => true,
                    ],
                ],
            ],
        ];
    }

    public function getConfiguration(): array
    {
        $links = json_decode(
            $this->settings->get('settings::petal:links', json_encode($this->defaultLinks())),
            true,
        ) ?? $this->defaultLinks();
        $themeSettings = [];
        if (Schema::hasTable('petal_settings')) {
            $storedTheme = PetalSetting::query()->where('key', 'theme')->value('value');
            $decodedTheme = is_string($storedTheme) ? json_decode($storedTheme, true) : null;
            $themeSettings = is_array($decodedTheme) ? $decodedTheme : [];
        }
        $presets = config('petalTheme.presets', []);
        $customPresets = is_array($themeSettings['custom_presets'] ?? null) ? $themeSettings['custom_presets'] : [];
        $presets = array_merge($presets, $customPresets);
        $preset = $themeSettings['preset'] ?? config('petalTheme.preset', 'sakura-bloom');
        if (!isset($presets[$preset])) {
            $preset = array_key_exists('sakura-bloom', $presets) ? 'sakura-bloom' : (string) array_key_first($presets);
        }
        $themeTokens = array_merge(
            $presets[$preset],
            array_filter(config('petalTheme.colors', []), static fn ($value): bool => is_string($value) && $value !== '')
        );
        $copyright = (string) $this->settings->get('settings::petal:advanced:copyright', 'Petal');
        if ($copyright === 'Designed by Weijers.one') {
            $copyright = 'Petal';
        }

        return [
            'theme' => array_merge([
                'site_name' => config('petalTheme.brand.name', 'Petal'),
                'preset' => $preset,
                'presets' => $presets,
                'primary' => $themeTokens['primary'],
                'surface' => $themeTokens['surface'],
                'glass' => $themeTokens['glass'],
                'accent' => $themeTokens['accent'],
                'border_radius' => 12,
                'glass_blur' => 18,
                'background_image' => config('petalTheme.appearance.background_image'),
                'font_family' => config('petalTheme.appearance.font_family', 'system'),
                'ambient_effect' => config('petalTheme.appearance.ambient_effect', 'none'),
                'sidebar_style' => config('petalTheme.layout.sidebar_style', 'fixed'),
                'login_layout' => config('petalTheme.appearance.login_layout', 'split-showcase'),
            ], $themeSettings, [
                'presets' => $presets,
                'custom_presets' => $customPresets,
            ]),
            'general' => [
                'logo' => (string) $this->settings->get('settings::petal:general:logo', '/petal/Petal.svg'),
                'logoLight' => (string) $this->settings->get('settings::petal:general:logoLight', '/petal/Petal.svg'),
                'fullLogo' => filter_var($this->settings->get('settings::petal:general:fullLogo', false), FILTER_VALIDATE_BOOLEAN),
                'logoHeight' => (int) $this->settings->get('settings::petal:general:logoHeight', 32),
                'discord' => (string) $this->settings->get('settings::petal:general:discord', ''),
                'support' => (string) $this->settings->get('settings::petal:general:support', ''),
            ],
            'announcement' => [
                'enabled' => filter_var($this->settings->get('settings::petal:announcement:enabled', false), FILTER_VALIDATE_BOOLEAN),
                'position' => (string) $this->settings->get('settings::petal:announcement:position', 'top'),
                'color' => (string) $this->settings->get('settings::petal:announcement:color', '#16aaaa'),
                'icon' => (string) $this->settings->get('settings::petal:announcement:icon', 'megaphone'),
                'message' => (string) $this->settings->get('settings::petal:announcement:message', 'We have a brand new game panel design!'),
                'cta' => filter_var($this->settings->get('settings::petal:announcement:cta', false), FILTER_VALIDATE_BOOLEAN),
                'ctaTitle' => (string) $this->settings->get('settings::petal:announcement:ctaTitle', 'Buy now!'),
                'ctaLink' => (string) $this->settings->get('settings::petal:announcement:ctaLink', '/'),
                'dismissable' => filter_var($this->settings->get('settings::petal:announcement:dismissable', false), FILTER_VALIDATE_BOOLEAN),
            ],
            'styling' => [
                'pageTitle' => filter_var($this->settings->get('settings::petal:styling:pageTitle', true), FILTER_VALIDATE_BOOLEAN),
                'background' => filter_var($this->settings->get('settings::petal:styling:background', false), FILTER_VALIDATE_BOOLEAN),
                'backgroundImage' => (string) $this->settings->get('settings::petal:styling:backgroundImage', ''),
                'backgroundImageLight' => (string) $this->settings->get('settings::petal:styling:backgroundImageLight', ''),
                'loginBackground' => (string) $this->settings->get('settings::petal:styling:loginBackground', '/petal/background-login.png'),
                'backgroundFaded' => (string) $this->settings->get('settings::petal:styling:backgroundFaded', 'default'),
                'backdrop' => filter_var($this->settings->get('settings::petal:styling:backdrop', false), FILTER_VALIDATE_BOOLEAN),
                'backdropPercentage' => (int) $this->settings->get('settings::petal:styling:backdropPercentage', 100),
                'radiusInput' => (int) $this->settings->get('settings::petal:styling:radiusInput', 7),
                'radiusBox' => (int) $this->settings->get('settings::petal:styling:radiusBox', 10),
                'borderInput' => filter_var($this->settings->get('settings::petal:styling:borderInput', true), FILTER_VALIDATE_BOOLEAN),
                'borderBox' => filter_var($this->settings->get('settings::petal:styling:borderBox', true), FILTER_VALIDATE_BOOLEAN),
                'clickEffect' => (string) $this->settings->get('settings::petal:styling:clickEffect', 'drop'),
                'pageTransition' => (string) $this->settings->get('settings::petal:styling:pageTransition', 'fadeUp'),
                'flashMessage' => (int) $this->settings->get('settings::petal:styling:flashMessage', 0),
                'font' => (string) $this->settings->get('settings::petal:styling:font', 'default'),
            ],
            'layout' => [
                'layout' => match ($themeSettings['sidebar_style'] ?? null) {
                    'fixed' => 'default',
                    'collapsible-mini' => 'slim',
                    'floating-dock' => 'floating',
                    'top-navbar' => 'horizontal',
                    default => (string) $this->settings->get('settings::petal:layout:layout', 'default'),
                },
                'dock' => (string) $this->settings->get('settings::petal:layout:dock', 'sidebar'),
                'hoverEffect' => (string) $this->settings->get('settings::petal:layout:hoverEffect', 'default'),
                'searchComponent' => (string) $this->settings->get('settings::petal:layout:searchComponent', "Command Palette"),
                'logoPosition' => (string) $this->settings->get('settings::petal:layout:logoPosition', "top"),
                'socialPosition' => (string) $this->settings->get('settings::petal:layout:socialPosition', "top"),
                'loginLayout' => (string) ($themeSettings['login_layout'] ?? $this->settings->get('settings::petal:layout:loginLayout', 'default')),
            ],
            'components' => [
                'serverRow' => (string) $this->settings->get('settings::petal:components:serverRow', 'default'),
                'statsCards' => (int) $this->settings->get('settings::petal:components:statsCards', 2),
                'sideGraphs' => (int) $this->settings->get('settings::petal:components:sideGraphs', 1),
                'graphs' => (int) $this->settings->get('settings::petal:components:graphs', 1),
                'titledBoxStyle' => (string) $this->settings->get('settings::petal:components:titledBoxStyle', 'default'),
                'statsStyle' => (string) $this->settings->get('settings::petal:components:statsStyle', 'default'),
                'tableStyle' => (string) $this->settings->get('settings::petal:components:tableStyle', 'default'),
            ],
            'dashboardWidgets' => json_decode($this->settings->get('settings::petal:dashboardWidgets', '[]'), true),
            'colors' => [
                'dark' => [
                    'primary' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:primary', '#4d35eb')),
                    'successText' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:successText', '#E1FFD8')),
                    'successBorder' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:successBorder', '#2bab32')),
                    'successBackground' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:successBackground', '#1f8f2b')),
                    'dangerText' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:dangerText', '#FFD8D8')),
                    'dangerBorder' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:dangerBorder', '#ab2b40')),
                    'dangerBackground' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:dangerBackground', '#8f1f37')),
                    'secondaryText' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:secondaryText', '#B2B2C1')),
                    'secondaryBorder' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:secondaryBorder', '#3c3c5d')),
                    'secondaryBackground' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:secondaryBackground', '#2b2b48')),
                    'gray50' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray50', '#F4F4F4')),
                    'gray100' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray100', '#D5D5DB')),
                    'gray200' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray200', '#B2B2C1')),
                    'gray300' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray300', '#8282A4')),
                    'gray400' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray400', '#5E5E7F')),
                    'gray500' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray500', '#3c3c5d')),
                    'gray600' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray600', '#2b2b48')),
                    'gray700' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray700', '#1a1a2f')),
                    'gray800' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray800', '#0c0d21')),
                    'gray900' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:dark:gray900', '#040519')),
                ],
                'light' => [
                    'primary' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:primary', '#4d35eb')),
                    'successText' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:successText', '#E1FFD8')),
                    'successBorder' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:successBorder', '#2bab32')),
                    'successBackground' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:successBackground', '#1f8f2b')),
                    'dangerText' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:dangerText', '#FFD8D8')),
                    'dangerBorder' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:dangerBorder', '#ab2b40')),
                    'dangerBackground' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:dangerBackground', '#8f1f37')),
                    'secondaryText' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:secondaryText', '#46464D')),
                    'secondaryBorder' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:secondaryBorder', '#C0C0D3')),
                    'secondaryBackground' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:secondaryBackground', '#A6A7BD')),
                    'gray50' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray50', '#141415')),
                    'gray100' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray100', '#27272C')),
                    'gray200' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray200', '#46464D')),
                    'gray300' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray300', '#626272')),
                    'gray400' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray400', '#757689')),
                    'gray500' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray500', '#A6A7BD')),
                    'gray600' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray600', '#C0C0D3')),
                    'gray700' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray700', '#E7E7EF')),
                    'gray800' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray800', '#F0F1F5')),
                    'gray900' => $this->rgbFromHex((string) $this->settings->get('settings::petal:colors:light:gray900', '#FFFFFF')),
                ],
            ],
            'meta' => [
                'index' => filter_var($this->settings->get('settings::petal:meta:index', true), FILTER_VALIDATE_BOOLEAN),
                'color' => (string) $this->settings->get('settings::petal:meta:color', '#4d35eb'),
                'title' => (string) $this->settings->get('settings::petal:meta:title', 'Pterodactyl Panel'),
                'description' => (string) $this->settings->get('settings::petal:meta:description', 'Our official Pterodactyl panel'),
                'image' => (string) $this->settings->get('settings::petal:meta:image', '/petal/meta-tags.png'),
                'favicon' => (string) $this->settings->get('settings::petal:meta:favicon', '/petal/Petal.svg'),
            ],
            'social' => [
                'socials' => json_decode($this->settings->get('settings::petal:social:socials', '[]'), true),
                'socialButtons' => filter_var($this->settings->get('settings::petal:social:socialButtons', false), FILTER_VALIDATE_BOOLEAN),
                'discordBox' => filter_var($this->settings->get('settings::petal:social:discordBox', true), FILTER_VALIDATE_BOOLEAN),
            ],
            'mail' => [
                'editor' => (string) $this->settings->get('settings::petal:mail:editor', 'simple'),

                'logo' => (string) $this->settings->get('settings::petal:mail:logo', '/petal/Petal.svg'),
                'logoFull' => filter_var($this->settings->get('settings::petal:mail:logoFull', false), FILTER_VALIDATE_BOOLEAN),

                'editorCode' => (string) $this->settings->get('settings::petal:mail:editorCode', ''),
                'editorJson' => (string) $this->settings->get('settings::petal:mail:editorJson', ''),

                'developerCode' => (string) $this->settings->get('settings::petal:mail:developerCode', ''),

                'template' => (string) $this->settings->get('settings::petal:mail:template', 'default'),
                'color' => (string) $this->settings->get('settings::petal:mail:color', '#4d35eb'),

                'status' => $this->settings->get('settings::petal:mail:status', ''),
                'billing' => $this->settings->get('settings::petal:mail:billing', ''),
                'support' => $this->settings->get('settings::petal:mail:support', ''),
            ],

            'advanced' => [
                'profileType' => (string) $this->settings->get('settings::petal:advanced:profileType', 'gravatar'),
                'modeToggler' => filter_var($this->settings->get('settings::petal:advanced:modeToggler', true), FILTER_VALIDATE_BOOLEAN),
                'langSwitch' => filter_var($this->settings->get('settings::petal:advanced:langSwitch', true), FILTER_VALIDATE_BOOLEAN),
                'defaultLang' => (string) $this->settings->get('settings::petal:advanced:defaultLang', 'en'),
                'languageOptions' => json_decode($this->settings->get('settings::petal:advanced:languageOptions', '[{"key":"en","name":"English"}]'), true) ?? [['key' => 'en', 'name' => 'English']],
                'ipFlag' => filter_var($this->settings->get('settings::petal:advanced:ipFlag', true), FILTER_VALIDATE_BOOLEAN),
                'lowResourcesAlert' => filter_var($this->settings->get('settings::petal:advanced:lowResourcesAlert', false), FILTER_VALIDATE_BOOLEAN),
                'alertLink' => (string) $this->settings->get('settings::petal:advanced:alertLink', ''),
                'dashboardPage' => filter_var($this->settings->get('settings::petal:advanced:dashboardPage', true), FILTER_VALIDATE_BOOLEAN),
                'separateServerLists' => filter_var($this->settings->get('settings::petal:advanced:separateServerLists', false), FILTER_VALIDATE_BOOLEAN),
                'registration' => filter_var($this->settings->get('settings::petal:advanced:registration', false), FILTER_VALIDATE_BOOLEAN),
                'defaultMode' => (string) $this->settings->get('settings::petal:advanced:defaultMode', 'darkmode'),
                'copyright' => $copyright,

                'trashbin' => filter_var($this->settings->get('settings::petal:advanced:trashbin', true), FILTER_VALIDATE_BOOLEAN),
                'gracePeriod' => (int) $this->settings->get('settings::petal:advanced:gracePeriod', 7),

                'adminTheme' => filter_var($this->settings->get('settings::petal:advanced:adminTheme', true), FILTER_VALIDATE_BOOLEAN),

                'tierVisibility' => (string) $this->settings->get('settings::petal:advanced:tierVisibility', 'hidden'),

                'profileCustomization' => [
                    'username' => filter_var($this->settings->get('settings::petal:advanced:profileCustomization:username', true), FILTER_VALIDATE_BOOLEAN),
                    'name' => filter_var($this->settings->get('settings::petal:advanced:profileCustomization:name', true), FILTER_VALIDATE_BOOLEAN),
                    'email' => filter_var($this->settings->get('settings::petal:advanced:profileCustomization:email', true), FILTER_VALIDATE_BOOLEAN),
                ],
                
                'subscriptionAlert' => filter_var($this->settings->get('settings::petal:advanced:subscription:alert', false), FILTER_VALIDATE_BOOLEAN),
            ],

            'links' => $links,


            // KEYS EXCLUDED: 
            // - advanced:subscription
            // - subscription.target
            // - subscription.endpoint
            // - subscription.identifier
            // - subscription.secret
        ];
    }
}