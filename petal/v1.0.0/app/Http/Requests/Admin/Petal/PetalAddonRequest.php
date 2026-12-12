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
        ];
    }
}
