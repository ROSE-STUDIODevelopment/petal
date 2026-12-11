<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Admin\Petal;

use Pterodactyl\Http\Requests\Admin\AdminFormRequest;

class PetalSettingsRequest extends AdminFormRequest
{
    public function rules(): array
    {
        return [
            'site_name' => ['required', 'string', 'max:120'],
            'preset' => ['required', 'string', 'in:sakura-bloom,midnight-orchid,matcha-moss,frost-lotus,solar-flare,cyber-petal'],
            'primary' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'surface' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'glass' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'accent' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'border_radius' => ['required', 'integer', 'between:0,32'],
            'glass_blur' => ['required', 'integer', 'between:0,40'],
            'background_image' => ['nullable', 'url'],
            'background_video' => ['nullable', 'url'],
            'custom_css' => ['nullable', 'string', 'max:100000'],
            'custom_js' => ['nullable', 'string', 'max:100000'],
            'sidebar_style' => ['required', 'string', 'in:fixed,collapsible-mini,floating-dock,top-navbar'],
            'login_layout' => ['required', 'string', 'in:split-showcase,frosted-glass,minimal-floating'],
        ];
    }
}
