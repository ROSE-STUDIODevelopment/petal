<?php

namespace Pterodactyl\Http\Controllers\Admin\Petal;

use Illuminate\View\View;
use Prologue\Alerts\AlertsMessageBag;
use Illuminate\View\Factory as ViewFactory;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Admin\Petal\PetalMailRequest;
use Pterodactyl\Contracts\Repository\SettingsRepositoryInterface;

class PetalMailController extends Controller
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
            'editor' => (string) $this->settings->get('settings::petal:mail:editor', 'simple'),

            'logo' => (string) $this->settings->get('settings::petal:mail:logo', '/petal/Petal.svg'),
            'logoFull' => filter_var($this->settings->get('settings::petal:mail:logoFull', false), FILTER_VALIDATE_BOOLEAN),

            'editorCode' => (string) $this->settings->get('settings::petal:mail:editorCode', ''),
            'editorJson' => (string) $this->settings->get('settings::petal:mail:editorJson', ''),

            'developerCode' => (string) $this->settings->get('settings::petal:mail:developerCode', ''),

            'template' => (string) $this->settings->get('settings::petal:mail:template', 'default'),
            'color' => (string) $this->settings->get('settings::petal:mail:color', '#4d35eb'),

            'status' => $this->settings->get('settings::petal:mail:status', ''),
            'billing' => $this->settings->get('settings::petal:mail:billing', ''),
            'support' => $this->settings->get('settings::petal:mail:support', ''),
        ];
    }

    public function index(): \Illuminate\Http\JsonResponse
    {
        return response()->json($this->responseData());
    }

    public function store(PetalMailRequest $request)
    {
        $payload = $request->validated();

        $settings = [
            'editor' => (string) $payload['editor'],

            'logo' => (string) $payload['logo'],
            'logoFull' => filter_var($payload['logoFull'], FILTER_VALIDATE_BOOLEAN),

            'editorCode' => (string) $payload['editorCode'],
            'editorJson' => (string) $payload['editorJson'],

            'developerCode' => (string) $payload['developerCode'],

            'template' => (string) $payload['template'],
            'color' => (string) $payload['color'],

            'status' => isset($payload['status']) && $payload['status'] !== '' ? (string) $payload['status'] : null,
            'billing' => isset($payload['billing']) && $payload['billing'] !== '' ? (string) $payload['billing'] : null,
            'support' => isset($payload['support']) && $payload['support'] !== '' ? (string) $payload['support'] : null,
        ];

        foreach ($settings as $key => $value) {
            $this->settings->set('settings::petal:mail:' . $key, $value);
        }

        $this->alert->success('Theme settings have been updated successfully.')->flash();

        return response()->json($this->responseData());
    }
}