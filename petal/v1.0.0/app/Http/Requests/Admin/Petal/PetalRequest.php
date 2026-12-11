<?php

namespace Pterodactyl\Http\Requests\Admin\Petal;

use Pterodactyl\Http\Requests\Admin\AdminFormRequest;

class PetalRequest extends AdminFormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\Rule|array|string>
     */
    public function rules(): array
    {
        return [
            'logo' => ['required', 'string', 'regex:/^(https?:\/\/[^\s]+|\/[^\s]*)$/i'],
            'logoLight' => 'required|string',
            'fullLogo' => 'required|boolean',
            'logoHeight' => 'required|integer',
            'discord' => 'nullable|string',
            'support' => 'nullable|string|url',
        ];
    }
}