<?php

namespace Pterodactyl\Http\Controllers\Admin\Petal;

use Prologue\Alerts\AlertsMessageBag;
use Illuminate\View\Factory as ViewFactory;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Admin\Petal\PetalLayoutRequest;
use Pterodactyl\Contracts\Repository\SettingsRepositoryInterface;

class PetalLayoutController extends Controller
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
            'layout' => (string) $this->settings->get('settings::petal:layout:layout', 'default'),
            'dock' => (string) $this->settings->get('settings::petal:layout:dock', 'sidebar'),
            'hoverEffect' => (string) $this->settings->get('settings::petal:layout:hoverEffect', 'default'),
            'searchComponent' => (string) $this->settings->get('settings::petal:layout:searchComponent', "Command Palette"),

            'logoPosition' => (string) $this->settings->get('settings::petal:layout:logoPosition', "top"),
            'socialPosition' => (string) $this->settings->get('settings::petal:layout:socialPosition', "top"),
            'loginLayout' => (string) $this->settings->get('settings::petal:layout:loginLayout', "default"),
        ];
    }

    public function index(): \Illuminate\Http\JsonResponse
    {
        return response()->json($this->responseData());
    }

    public function store(PetalLayoutRequest $request)
    {
        $payload = $request->validated();

        $settings = [
            'layout' => (string) $payload['layout'],
            'dock' => (string) $payload['dock'],
            'hoverEffect' => (string) $payload['hoverEffect'],
            'searchComponent' => (string) $payload['searchComponent'],
            'logoPosition' => (string) $payload['logoPosition'],
            'socialPosition' => (string) $payload['socialPosition'],
            'loginLayout' => (string) $payload['loginLayout'],
        ];

        foreach ($settings as $key => $value) {
            $this->settings->set('settings::petal:layout:' . $key, $value);
        }

        $this->alert->success('Theme settings have been updated successfully.')->flash();

        return response()->json($this->responseData());
    }
}