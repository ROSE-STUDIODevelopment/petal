<?php

namespace Pterodactyl\Http\Controllers\Admin\Petal;

use Prologue\Alerts\AlertsMessageBag;
use Illuminate\View\Factory as ViewFactory;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Admin\Petal\PetalRequest;
use Pterodactyl\Contracts\Repository\SettingsRepositoryInterface;

class PetalController extends Controller
{
    /**
     * IndexController constructor.
     */
    public function __construct(
        private AlertsMessageBag $alert,
        private SettingsRepositoryInterface $settings,
        private ViewFactory $view
    ) {
    }

    private function responseData() {
        return [
            'logo' => (string) $this->settings->get('settings::petal:general:logo', '/petal/Petal.svg'),
            'logoLight' => (string) $this->settings->get('settings::petal:general:logoLight', '/petal/Petal.svg'),
            'fullLogo' => filter_var($this->settings->get('settings::petal:general:fullLogo', false), FILTER_VALIDATE_BOOLEAN),
            'logoHeight' => (int) $this->settings->get('settings::petal:general:logoHeight', 32),
            'discord' => (string) $this->settings->get('settings::petal:general:discord', ''),
            'support' => (string) $this->settings->get('settings::petal:general:support', ''),
        ];
    }

    public function index(): \Illuminate\Http\JsonResponse
    {
        return response()->json($this->responseData());
    }

    public function store(PetalRequest $request)
    {
        $payload = $request->validated();

            $settings = [
                'logo' => (string) $payload['logo'],
                'logoLight' => (string) $payload['logoLight'],
                'fullLogo' => filter_var($payload['fullLogo'], FILTER_VALIDATE_BOOLEAN),
                'logoHeight' => (int) $payload['logoHeight'],
                'discord' => isset($payload['discord']) && $payload['discord'] !== '' ? (string) $payload['discord'] : null,
                'support' => isset($payload['support']) && $payload['support'] !== '' ? (string) $payload['support'] : null,
            ];

            foreach ($settings as $key => $value) {
                $this->settings->set('settings::petal:general:' . $key, $value);
            }

            $this->alert->success('Theme settings have been updated successfully.')->flash();

        return response()->json($this->responseData());
    }
    
}