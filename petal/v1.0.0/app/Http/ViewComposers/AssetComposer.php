<?php

namespace Pterodactyl\Http\ViewComposers;

use Illuminate\View\View;
use Pterodactyl\Services\Helpers\AssetHashService;
use Pterodactyl\Http\ViewComposers\PetalConfiguration;

class AssetComposer
{
    public function __construct(private AssetHashService $assetHashService, private PetalConfiguration $petalConfiguration)
    {
    }

    public function compose(View $view): void
    {
        $petal = $this->petalConfiguration->getConfiguration();
        $view->with('asset', $this->assetHashService);
        $view->with('siteConfiguration', [
            'name' => $petal['theme']['site_name'] ?? config('app.name') ?? 'Pterodactyl',
            'petal' => $petal,
            'locale' => config('app.locale') ?? 'en',
            'recaptcha' => [
                'enabled' => config('recaptcha.enabled', false),
                'method' => config('recaptcha.method', 'recaptcha'),
                'siteKey' => config('recaptcha.website_key') ?? '',
            ],
            'turnstile' => [
                'siteKey' => config('turnstile.site_key') ?? '',
            ],
        ]);
    }
}
