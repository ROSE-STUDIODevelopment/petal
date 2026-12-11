<?php

namespace Pterodactyl\Http\Controllers\Admin\Petal;

use Prologue\Alerts\AlertsMessageBag;
use Illuminate\View\Factory as ViewFactory;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Admin\Petal\PetalComponentsRequest;
use Pterodactyl\Contracts\Repository\SettingsRepositoryInterface;

class PetalComponentsController extends Controller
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
            'serverRow' => (string) $this->settings->get('settings::petal:components:serverRow', 'default'),

            'statsCards' => (int) $this->settings->get('settings::petal:components:statsCards', 2),
            'sideGraphs' => (int) $this->settings->get('settings::petal:components:sideGraphs', 1),
            'graphs' => (int) $this->settings->get('settings::petal:components:graphs', 1),

            'titledBoxStyle' => (string) $this->settings->get('settings::petal:components:titledBoxStyle', 'default'),

            'statsStyle' => (string) $this->settings->get('settings::petal:components:statsStyle', 'default'),
        ];
    }

    public function index(): \Illuminate\Http\JsonResponse
    {
        return response()->json($this->responseData());
    }

    public function store(PetalComponentsRequest $request)
    {
        $payload = $request->validated();

        $settings = [
            'serverRow' => (string) $payload['serverRow'],
            'statsCards' => (int) $payload['statsCards'],
            'sideGraphs' => (int) $payload['sideGraphs'],
            'graphs' => (int) $payload['graphs'],

            'titledBoxStyle' => (string) $payload['titledBoxStyle'],
            'statsStyle' => (string) $payload['statsStyle'],
            'tableStyle' => (string) $payload['tableStyle'],
        ];

        foreach ($settings as $key => $value) {
            $this->settings->set('settings::petal:components:' . $key, $value);
        }

        $this->alert->success('Theme settings have been updated successfully.')->flash();

        return response()->json($this->responseData());
    }
}