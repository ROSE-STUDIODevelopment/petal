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
            'preset' => [
                'required',
                'string',
                'max:64',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (!is_string($value)) {
                        return;
                    }

                    $builtIn = array_keys(config('petalTheme.presets', []));
                    $custom = $this->input('custom_presets', []);
                    if (!in_array($value, $builtIn, true) && (!is_array($custom) || !array_key_exists($value, $custom))) {
                        $fail('The selected Petal preset is invalid.');
                    }
                },
            ],
            'custom_presets' => [
                'sometimes',
                'array',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (!is_array($value)) {
                        return;
                    }

                    $builtIn = array_keys(config('petalTheme.presets', []));
                    foreach (array_keys($value) as $key) {
                        if (!is_string($key) || !preg_match('/^[a-z0-9][a-z0-9-]{0,63}$/', $key) || in_array($key, $builtIn, true)) {
                            $fail('Custom preset identifiers must be unique lowercase slugs.');
                            return;
                        }
                    }
                },
            ],
            'custom_presets.*' => ['required', 'array:name,primary,surface,glass,accent'],
            'custom_presets.*.name' => ['required', 'string', 'max:64'],
            'custom_presets.*.primary' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'custom_presets.*.surface' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'custom_presets.*.glass' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'custom_presets.*.accent' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'primary' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'surface' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'glass' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'accent' => ['required', 'string', 'regex:/^(#[0-9A-Fa-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s\/-]+\))$/'],
            'border_radius' => ['required', 'integer', 'between:0,32'],
            'glass_blur' => ['required', 'integer', 'between:0,40'],
            'font_family' => ['required', 'string', 'in:system,serif,monospace'],
            'ambient_effect' => ['required', 'string', 'in:none,aurora,petals'],
            'background_image' => ['nullable', 'url'],
            'background_video' => ['nullable', 'url'],
            'custom_css' => ['nullable', 'string', 'max:100000'],
            'custom_js' => ['nullable', 'string', 'max:100000'],
            'sidebar_style' => ['required', 'string', 'in:fixed,collapsible-mini,floating-dock,top-navbar'],
            'login_layout' => ['required', 'string', 'in:split-showcase,frosted-glass,minimal-floating'],
        ];
    }
}
