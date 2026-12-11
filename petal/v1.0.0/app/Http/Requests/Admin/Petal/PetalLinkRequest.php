<?php

namespace Pterodactyl\Http\Requests\Admin\Petal;

use Pterodactyl\Http\Requests\Admin\AdminFormRequest;

class PetalLinkRequest extends AdminFormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\Rule|array|string>
     */
    public function rules(): array
    {
        return [
            'petal:links' => 'required|array',
            'petal:links.*' => 'required|array',
            'petal:links.*.name' => 'required|string',
            'petal:links.*.permission' => 'nullable|array',
            'petal:links.*.permission.*' => 'nullable|string',
            'petal:links.*.nests' => 'nullable|array',
            'petal:links.*.eggs' => 'nullable|array',
            'petal:links.*.active' => 'required|boolean',
            'petal:links.*.links' => 'required|array',
            'petal:links.*.links.*.icon' => 'nullable|string',
            'petal:links.*.links.*.name' => 'required|string',
            'petal:links.*.links.*.url' => 'required|string',
            'petal:links.*.links.*.permission' => 'nullable|array',
            'petal:links.*.links.*.permission.*' => 'nullable|string',
            'petal:links.*.links.*.nests' => 'nullable|array',
            'petal:links.*.links.*.eggs' => 'nullable|array',
            'petal:links.*.links.*.active' => 'required|boolean',
            'petal:links.*.links.*.tier' => 'nullable|array',
            'petal:links.*.links.*.tier.*' => 'string|in:budget,standard,premium',
        ];
    }
}
