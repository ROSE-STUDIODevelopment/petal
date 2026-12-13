<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Admin\Petal;

use Pterodactyl\Http\Requests\Admin\AdminFormRequest;

class PetalAddonRequest extends AdminFormRequest
{
    public function rules(): array
    {
        return [
            'enabled' => ['required', 'boolean'],
            'egg_ids' => ['sometimes', 'array', 'max:500'],
            'egg_ids.*' => ['integer', 'min:1'],
            'nest_ids' => ['sometimes', 'array', 'max:500'],
            'nest_ids.*' => ['integer', 'min:1'],
            'settings' => ['sometimes', 'array'],
            'settings.*' => ['nullable'],
            'settings.sidebar_name' => ['nullable', 'string', 'max:40'],
            'settings.sidebar_icon' => [
                'nullable',
                'in:PuzzleIcon,AdjustmentsIcon,CubeIcon,DownloadIcon,TerminalIcon,CogIcon,GlobeIcon,ServerIcon,DatabaseIcon,CodeIcon,ShieldCheckIcon,PhotographIcon,CloudDownloadIcon,LightningBoltIcon',
            ],
            'settings.egg_overrides' => ['sometimes', 'array', 'max:500'],
            'settings.egg_overrides.*' => ['boolean'],
            'settings.max_splits' => ['sometimes', 'integer', 'between:0,20'],
            'settings.reserved_cpu' => ['sometimes', 'integer', 'between:1,100000'],
            'settings.reserved_memory' => ['sometimes', 'integer', 'between:1,1000000000'],
            'settings.reserved_disk' => ['sometimes', 'integer', 'between:1,1000000000'],
            'settings.include_disk_usage' => ['sometimes', 'boolean'],
            'settings.display_reserved_limits' => ['sometimes', 'boolean'],
            'settings.child_egg_rules' => ['sometimes', 'array', 'max:500'],
            'settings.child_egg_rules.*' => ['array', 'max:500'],
            'settings.child_egg_rules.*.*' => ['integer', 'min:1', 'exists:eggs,id'],
        ];
    }
}
