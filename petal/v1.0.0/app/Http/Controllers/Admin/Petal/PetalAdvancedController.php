<?php

namespace Pterodactyl\Http\Controllers\Admin\Petal;

use Prologue\Alerts\AlertsMessageBag;
use Illuminate\View\Factory as ViewFactory;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Http\Requests\Admin\Petal\PetalAdvancedRequest;
use Pterodactyl\Contracts\Repository\SettingsRepositoryInterface;
use Pterodactyl\Traits\Helpers\AvailableLanguages;

class PetalAdvancedController extends Controller
{
    use AvailableLanguages;

    /**
     * IndexController constructor.
     */
    public function __construct(
        private AlertsMessageBag $alert,
        private SettingsRepositoryInterface $settings,
        private ViewFactory $view
    ) {
    }

    private function responseData(): array
    {
        $languageOptions = json_decode(
            (string) $this->settings->get('settings::petal:advanced:languageOptions', '[{"key":"en","name":"English"}]'),
            true,
        );

        if (!is_array($languageOptions)) {
            $languageOptions = [['key' => 'en', 'name' => 'English']];
        }
        $copyright = (string) $this->settings->get('settings::petal:advanced:copyright', 'Petal');
        if ($copyright === 'Designed by Weijers.one') {
            $copyright = 'Petal';
        }

        return [
            'profileType' => (string) $this->settings->get('settings::petal:advanced:profileType', 'gravatar'),
            'modeToggler' => filter_var($this->settings->get('settings::petal:advanced:modeToggler', true), FILTER_VALIDATE_BOOLEAN),
            'langSwitch' => filter_var($this->settings->get('settings::petal:advanced:langSwitch', true), FILTER_VALIDATE_BOOLEAN),
            'defaultLang' => (string) $this->settings->get('settings::petal:advanced:defaultLang', 'en'),
            'languageOptions' => $languageOptions,
            'availableLanguages' => $this->getAvailableLanguages(),
            'ipFlag' => filter_var($this->settings->get('settings::petal:advanced:ipFlag', true), FILTER_VALIDATE_BOOLEAN),
            'lowResourcesAlert' => filter_var($this->settings->get('settings::petal:advanced:lowResourcesAlert', false), FILTER_VALIDATE_BOOLEAN),
            'alertLink' => (string) $this->settings->get('settings::petal:advanced:alertLink', ''),
            'dashboardPage' => filter_var($this->settings->get('settings::petal:advanced:dashboardPage', true), FILTER_VALIDATE_BOOLEAN),
            'separateServerLists' => filter_var($this->settings->get('settings::petal:advanced:separateServerLists', false), FILTER_VALIDATE_BOOLEAN),
            'registration' => filter_var($this->settings->get('settings::petal:advanced:registration', false), FILTER_VALIDATE_BOOLEAN),
            'defaultMode' => (string) $this->settings->get('settings::petal:advanced:defaultMode', 'darkmode'),
            'copyright' => $copyright,

            'trashbin' => filter_var($this->settings->get('settings::petal:advanced:trashbin', true), FILTER_VALIDATE_BOOLEAN),
            'gracePeriod' => (int) $this->settings->get('settings::petal:advanced:gracePeriod', 7),

            'adminTheme' => filter_var($this->settings->get('settings::petal:advanced:adminTheme', true), FILTER_VALIDATE_BOOLEAN),

            'tierVisibility' => (string) $this->settings->get('settings::petal:advanced:tierVisibility', 'hidden'),

            'profileCustomization' => [
                'username' => filter_var($this->settings->get('settings::petal:advanced:profileCustomization:username', true), FILTER_VALIDATE_BOOLEAN),
                'name' => filter_var($this->settings->get('settings::petal:advanced:profileCustomization:name', true), FILTER_VALIDATE_BOOLEAN),
                'email' => filter_var($this->settings->get('settings::petal:advanced:profileCustomization:email', true), FILTER_VALIDATE_BOOLEAN),
            ],

            'subscription' => [
                'target' => (string) $this->settings->get('settings::petal:advanced:subscription:target', 'paymenter'),
                'endpoint' => (string) $this->settings->get('settings::petal:advanced:subscription:endpoint', ''),
                'identifier' => (string) $this->settings->get('settings::petal:advanced:subscription:identifier', ''),
                'secret' => (string) $this->settings->get('settings::petal:advanced:subscription:secret', ''),
                'alert' => filter_var($this->settings->get('settings::petal:advanced:subscription:alert', false), FILTER_VALIDATE_BOOLEAN),
            ]
        ];
    }

    public function index(): \Illuminate\Http\JsonResponse
    {
        return response()->json($this->responseData());
    }

    public function store(PetalAdvancedRequest $request)
    {
        $payload = $request->validated();

            $languages = $this->getAvailableLanguages();
            $languageOptions = [];

            foreach (($payload['languageOptions'] ?? []) as $item) {
                if (is_string($item) && isset($languages[$item])) {
                    $languageOptions[] = [
                        'key' => $item,
                        'name' => $languages[$item],
                    ];
                }

                if (is_array($item) && isset($item['key']) && is_string($item['key']) && isset($languages[$item['key']])) {
                    $languageOptions[] = [
                        'key' => $item['key'],
                        'name' => $languages[$item['key']],
                    ];
                }
            }

            if (empty($languageOptions)) {
                $defaultLang = (string) ($payload['defaultLang'] ?? 'en');
                $languageOptions[] = [
                    'key' => $defaultLang,
                    'name' => $languages[$defaultLang] ?? 'English',
                ];
            }

            $languageOptionsJson = json_encode($languageOptions);
            if ($languageOptionsJson === false) {
                $languageOptionsJson = '[{"key":"en","name":"English"}]';
            }

            $settings = [
                'profileType' => (string) $payload['profileType'],
                'modeToggler' => filter_var($payload['modeToggler'], FILTER_VALIDATE_BOOLEAN),
                'langSwitch' => filter_var($payload['langSwitch'], FILTER_VALIDATE_BOOLEAN),
                'defaultLang' => (string) $payload['defaultLang'],
                'languageOptions' => $languageOptionsJson,
                'ipFlag' => filter_var($payload['ipFlag'], FILTER_VALIDATE_BOOLEAN),
                'lowResourcesAlert' => filter_var($payload['lowResourcesAlert'], FILTER_VALIDATE_BOOLEAN),
                'alertLink' => isset($payload['alertLink']) && $payload['alertLink'] !== '' ? (string) $payload['alertLink'] : null,
                'dashboardPage' => filter_var($payload['dashboardPage'], FILTER_VALIDATE_BOOLEAN),
                'separateServerLists' => filter_var($payload['separateServerLists'], FILTER_VALIDATE_BOOLEAN),
                'registration' => filter_var($payload['registration'], FILTER_VALIDATE_BOOLEAN),
                'defaultMode' => (string) $payload['defaultMode'],
                'copyright' => (string) $payload['copyright'],

                'trashbin' => filter_var($payload['trashbin'], FILTER_VALIDATE_BOOLEAN),
                'gracePeriod' => (int) $payload['gracePeriod'],

                'adminTheme' => filter_var($payload['adminTheme'], FILTER_VALIDATE_BOOLEAN),

                'tierVisibility' => (string) $payload['tierVisibility'],

                'profileCustomization:username' => filter_var($payload['profileCustomization']['username'], FILTER_VALIDATE_BOOLEAN),
                'profileCustomization:name' => filter_var($payload['profileCustomization']['name'], FILTER_VALIDATE_BOOLEAN),
                'profileCustomization:email' => filter_var($payload['profileCustomization']['email'], FILTER_VALIDATE_BOOLEAN),

                'subscription:target' => (string) $payload['subscription']['target'],
                'subscription:endpoint' => isset($payload['subscription']['endpoint']) && $payload['subscription']['endpoint'] !== '' ? (string) $payload['subscription']['endpoint'] : null,
                'subscription:identifier' => isset($payload['subscription']['identifier']) && $payload['subscription']['identifier'] !== '' ? (string) $payload['subscription']['identifier'] : null,
                'subscription:secret' => isset($payload['subscription']['secret']) && $payload['subscription']['secret'] !== '' ? (string) $payload['subscription']['secret'] : null,
                'subscription:alert' => filter_var($payload['subscription']['alert'], FILTER_VALIDATE_BOOLEAN),
            ];

            foreach ($settings as $key => $value) {
                $this->settings->set('settings::petal:advanced:' . $key, $value);
            }

            $this->alert->success('Theme settings have been updated successfully.')->flash();

        return response()->json($this->responseData());
    }
}