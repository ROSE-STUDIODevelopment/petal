<?php

namespace Pterodactyl\Http\Controllers\Admin\Petal;

use Prologue\Alerts\AlertsMessageBag;
use Illuminate\View\Factory as ViewFactory;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Admin\Petal\PetalMetaRequest;
use Pterodactyl\Contracts\Repository\SettingsRepositoryInterface;

class PetalMetaController extends Controller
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
            'index' => filter_var($this->settings->get('settings::petal:meta:index', true), FILTER_VALIDATE_BOOLEAN),
            'color' => (string) $this->settings->get('settings::petal:meta:color', '#4d35eb'),
            'title' => (string) $this->settings->get('settings::petal:meta:title', 'Pterodactyl Panel'),
            'description' => (string) $this->settings->get('settings::petal:meta:description', 'Our official Pterodactyl panel'),
            'image' => (string) $this->settings->get('settings::petal:meta:image', '/petal/meta-tags.png'),
            'favicon' => (string) $this->settings->get('settings::petal:meta:favicon', '/petal/Petal.svg'),
        ];
    }

    public function index(): \Illuminate\Http\JsonResponse
    {
        return response()->json($this->responseData());
    }

    public function store(PetalMetaRequest $request)
    {
        $payload = $request->validated();

            $settings = [
                'index' => filter_var($payload['index'], FILTER_VALIDATE_BOOLEAN),
                'color' => (string) $payload['color'],
                'title' => (string) $payload['title'],
                'description' => (string) $payload['description'],
                'image' => (string) $payload['image'],
                'favicon' => (string) $payload['favicon'],
            ];

            foreach ($settings as $key => $value) {
                $this->settings->set('settings::petal:meta:' . $key, $value);
            }

            $this->alert->success('Theme settings have been updated successfully.')->flash();

        return response()->json($this->responseData());
    }
}