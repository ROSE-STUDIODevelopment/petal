@includeIf('blueprint.dashboard.dashboard')
@yield('blueprint.lib')

<!DOCTYPE html>
<html>
    <head>
        <title>{{ $siteConfiguration['petal']['theme']['site_name'] ?? config('app.name', 'Pterodactyl') }}</title>

        @section('meta')
            <meta charset="utf-8">
            <meta http-equiv="X-UA-Compatible" content="IE=edge">
            <meta content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" name="viewport">
            <meta name="csrf-token" content="{{ csrf_token() }}">
            
            @if(!($siteConfiguration['petal']['meta']['index'] ?? true))
                <meta name="robots" content="noindex, nofollow, noarchive, nosnippet">
            @endif
            <meta name="theme-color" content="{{ $siteConfiguration['petal']['meta']['color'] ?? '#0e4688' }}"/>
            <link rel="icon" type="image/x-icon" href="{{ $siteConfiguration['petal']['meta']['favicon'] ?? '/favicons/favicon.ico' }}">

            <meta name="title" content="{{ $siteConfiguration['petal']['meta']['title'] ?? 'Pterodactyl' }}" />
            <meta name="description" content="{{ $siteConfiguration['petal']['meta']['description'] ?? 'Pterodactyl Panel' }}" />

            <meta property="og:type" content="website" />
            <meta property="og:url" content="{{config('app.url', 'https://localhost')}}" />
            <meta property="og:title" content="{{ $siteConfiguration['petal']['meta']['title'] ?? 'Pterodactyl' }}" />
            <meta property="og:description" content="{{ $siteConfiguration['petal']['meta']['description'] ?? 'Pterodactyl Panel' }}" />
            <meta property="og:image" content="{{ $siteConfiguration['petal']['meta']['image'] ?? '' }}" />

            <meta property="twitter:card" content="summary_large_image" />
            <meta property="twitter:url" content="{{config('app.url', 'https://localhost')}}" />
            <meta property="twitter:title" content="{{ $siteConfiguration['petal']['meta']['title'] ?? 'Pterodactyl' }}" />
            <meta property="twitter:description" content="{{ $siteConfiguration['petal']['meta']['description'] ?? 'Pterodactyl Panel' }}" />
            <meta property="twitter:image" content="{{ $siteConfiguration['petal']['meta']['image'] ?? '' }}" />

            <link rel="manifest" href="/manifest.json">
            <meta name="apple-mobile-web-app-capable" content="yes">
            <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
            <meta name="apple-mobile-web-app-title" content="{{ config('app.name', 'Pterodactyl') }}">
            <link rel="apple-touch-icon" href="/favicons/apple-touch-icon.png">
        @show

        @section('user-data')
            @if(!is_null(Auth::user()))
                <script>
                    window.PterodactylUser = {!! json_encode(Auth::user()->toVueObject()) !!};
                </script>
            @endif
            @if(!empty($siteConfiguration))
                <script>
                    window.SiteConfiguration = {!! json_encode(\Illuminate\Support\Arr::except($siteConfiguration, ['petal.mail.developerCode', 'petal.mail.editorCode'])) !!};
                </script>
            @endif
            @php
                $authUser = Auth::user();
                $adminPreviewToken = null;

                if ($authUser && (bool) data_get($authUser, 'root_admin')) {
                    $adminPreviewToken = session('petal_admin_preview_token');

                    if (!is_string($adminPreviewToken) || strlen($adminPreviewToken) < 64) {
                        $adminPreviewToken = bin2hex(random_bytes(32));
                        session(['petal_admin_preview_token' => $adminPreviewToken]);
                    }
                }

                $adminPreviewQueryValue = request()->query('admin-preview');
                $adminPreviewQuery = request()->query();
                $canEnableAdminPreview =
                    $authUser
                    && (bool) data_get($authUser, 'root_admin')
                    && is_string($adminPreviewToken)
                    && is_string($adminPreviewQueryValue)
                    && count($adminPreviewQuery) === 1
                    && hash_equals($adminPreviewToken, $adminPreviewQueryValue);
            @endphp
            @if($canEnableAdminPreview)
                <script>
                    window.AdminPreview = true;
                </script>
            @endif
            @if(is_string($adminPreviewToken))
                <script>
                    window.AdminPreviewToken = @json($adminPreviewToken);
                </script>
            @endif
        @show
        <style>
            .animationsDisabled * {
                animation-duration: 0.001ms !important;
                animation-delay: 0s !important;
                animation-iteration-count: 1 !important;
                transition-duration: 0.001ms !important;
                transition-delay: 0s !important;
                transition: none !important;
            }

            @import url('{{
                    [
                        'poppins' => '//fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap',
                        'dm_sans' => '//fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&display=swap',
                        'roboto' => '//fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&display=swap',
                        'sciencegothic' => '//fonts.googleapis.com/css2?family=Science+Gothic:wght@300;400;500;700&display=swap',
                        'inter' => '//fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap',
                        'montserrat' => '//fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700&display=swap',
                        'open_sans' => '//fonts.googleapis.com/css2?family=Open+Sans:wght@300;400;500;600;700&display=swap',
                        'lato' => '//fonts.googleapis.com/css2?family=Lato:wght@300;400;700&display=swap',
                        'nunito' => '//fonts.googleapis.com/css2?family=Nunito:wght@300;400;600;700&display=swap',
                        'oswald' => '//fonts.googleapis.com/css2?family=Oswald:wght@300;400;500;700&display=swap',
                        'playfair' => '//fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&display=swap',
                        'source_sans' => '//fonts.googleapis.com/css2?family=Source+Sans+Pro:wght@300;400;600;700&display=swap',
                        'quicksand' => '//fonts.googleapis.com/css2?family=Quicksand:wght@300;400;500;700&display=swap',
                        'manrope' => '//fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700&display=swap',
                        'space_grotesk' => '//fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&display=swap',
                    ][$siteConfiguration['petal']['styling']['font'] ?? 'poppins'] ?? ''
                }}');
                
            @import url('//fonts.googleapis.com/css?family=Rubik:300,400,500&display=swap');
            @import url('//fonts.googleapis.com/css?family=IBM+Plex+Mono|IBM+Plex+Sans:500&display=swap');
            
            :root{
                --fontFamily: {{
                    [
                    'poppins' => 'Poppins, sans-serif',
                    'dm_sans' => 'DM Sans, sans-serif',
                    'roboto' => 'Roboto, sans-serif',
                    'sciencegothic' => 'Science Gothic, sans-serif',
                    'inter' => 'Inter, sans-serif',
                    'montserrat' => 'Montserrat, sans-serif',
                    'open_sans' => 'Open Sans, sans-serif',
                    'lato' => 'Lato, sans-serif',
                    'nunito' => 'Nunito, sans-serif',
                    'oswald' => 'Oswald, sans-serif',
                    'playfair' => 'Playfair Display, sans-serif',
                    'source_sans' => 'Source Sans Pro, sans-serif',
                    'quicksand' => 'Quicksand, sans-serif',
                    'manrope' => 'Manrope, sans-serif',
                    'space_grotesk' => 'Space Grotesk, sans-serif',
                ][$siteConfiguration['petal']['styling']['font'] ?? 'poppins'] ?? 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Arial, Noto Sans, sans-serif'
                }};
            }

            <?php if (($siteConfiguration['petal']['advanced']['defaultMode'] ?? 'darkmode') === 'darkmode') {
                echo ':root';
            } else {
                echo '.lightmode';
            }?>{
                --primary: {{ $siteConfiguration['petal']['colors']['dark']['primary'] ?? '0, 123, 255' }};

                --successText: {{ $siteConfiguration['petal']['colors']['dark']['successText'] ?? '255, 255, 255' }};
                --successBorder: {{ $siteConfiguration['petal']['colors']['dark']['successBorder'] ?? '0, 128, 0' }};
                --successBackground: {{ $siteConfiguration['petal']['colors']['dark']['successBackground'] ?? '0, 128, 0' }};

                --dangerText: {{ $siteConfiguration['petal']['colors']['dark']['dangerText'] ?? '255, 255, 255' }};
                --dangerBorder: {{ $siteConfiguration['petal']['colors']['dark']['dangerBorder'] ?? '255, 0, 0' }};
                --dangerBackground: {{ $siteConfiguration['petal']['colors']['dark']['dangerBackground'] ?? '255, 0, 0' }};

                --secondaryText: {{ $siteConfiguration['petal']['colors']['dark']['secondaryText'] ?? '255, 255, 255' }};
                --secondaryBorder: {{ $siteConfiguration['petal']['colors']['dark']['secondaryBorder'] ?? '100, 100, 100' }};
                --secondaryBackground: {{ $siteConfiguration['petal']['colors']['dark']['secondaryBackground'] ?? '100, 100, 100' }};

                --gray50: {{ $siteConfiguration['petal']['colors']['dark']['gray50'] ?? '248, 250, 252' }};
                --gray100: {{ $siteConfiguration['petal']['colors']['dark']['gray100'] ?? '241, 245, 249' }};
                --gray200: {{ $siteConfiguration['petal']['colors']['dark']['gray200'] ?? '226, 232, 240' }};
                --gray300: {{ $siteConfiguration['petal']['colors']['dark']['gray300'] ?? '203, 213, 225' }};
                --gray400: {{ $siteConfiguration['petal']['colors']['dark']['gray400'] ?? '148, 163, 184' }};
                --gray500: {{ $siteConfiguration['petal']['colors']['dark']['gray500'] ?? '100, 116, 139' }};
                --gray600: {{ $siteConfiguration['petal']['colors']['dark']['gray600'] ?? '71, 85, 105' }};
                --gray700: color-mix(in srgb, rgb({{ $siteConfiguration['petal']['colors']['dark']['gray700'] ?? '51, 65, 85' }}) var(--backdropPercentage, 100%), transparent);
                --gray800: {{ $siteConfiguration['petal']['colors']['dark']['gray800'] ?? '30, 41, 59' }};
                --gray900: {{ $siteConfiguration['petal']['colors']['dark']['gray900'] ?? '15, 23, 42' }};

                --gray700-default: {{ $siteConfiguration['petal']['colors']['dark']['gray700'] ?? '51, 65, 85' }};
                --fallBackGray: color-mix(in srgb, rgb({{ $siteConfiguration['petal']['colors']['dark']['gray700'] ?? '51, 65, 85' }}) var(--backdropPercentage, 100%), transparent);
            }
            <?php if (($siteConfiguration['petal']['advanced']['defaultMode'] ?? 'darkmode') !== 'darkmode') {
                echo ':root';
            } else {
                echo '.lightmode';
            }?>{
                --primary: {{ $siteConfiguration['petal']['colors']['light']['primary'] ?? '0, 123, 255' }};

                --successText: {{ $siteConfiguration['petal']['colors']['light']['successText'] ?? '255, 255, 255' }};
                --successBorder: {{ $siteConfiguration['petal']['colors']['light']['successBorder'] ?? '0, 128, 0' }};
                --successBackground: {{ $siteConfiguration['petal']['colors']['light']['successBackground'] ?? '0, 128, 0' }};

                --dangerText: {{ $siteConfiguration['petal']['colors']['light']['dangerText'] ?? '255, 255, 255' }};
                --dangerBorder: {{ $siteConfiguration['petal']['colors']['light']['dangerBorder'] ?? '255, 0, 0' }};
                --dangerBackground: {{ $siteConfiguration['petal']['colors']['light']['dangerBackground'] ?? '255, 0, 0' }};

                --secondaryText: {{ $siteConfiguration['petal']['colors']['light']['secondaryText'] ?? '255, 255, 255' }};
                --secondaryBorder: {{ $siteConfiguration['petal']['colors']['light']['secondaryBorder'] ?? '100, 100, 100' }};
                --secondaryBackground: {{ $siteConfiguration['petal']['colors']['light']['secondaryBackground'] ?? '100, 100, 100' }};

                --gray50: {{ $siteConfiguration['petal']['colors']['light']['gray50'] ?? '248, 250, 252' }};
                --gray100: {{ $siteConfiguration['petal']['colors']['light']['gray100'] ?? '241, 245, 249' }};
                --gray200: {{ $siteConfiguration['petal']['colors']['light']['gray200'] ?? '226, 232, 240' }};
                --gray300: {{ $siteConfiguration['petal']['colors']['light']['gray300'] ?? '203, 213, 225' }};
                --gray400: {{ $siteConfiguration['petal']['colors']['light']['gray400'] ?? '148, 163, 184' }};
                --gray500: {{ $siteConfiguration['petal']['colors']['light']['gray500'] ?? '100, 116, 139' }};
                --gray600: {{ $siteConfiguration['petal']['colors']['light']['gray600'] ?? '71, 85, 105' }};
                --gray700: color-mix(in srgb, rgb({{ $siteConfiguration['petal']['colors']['light']['gray700'] ?? '226, 232, 240' }}) var(--backdropPercentage, 100%), transparent);
                --gray800: {{ $siteConfiguration['petal']['colors']['light']['gray800'] ?? '241, 245, 249' }};
                --gray900: {{ $siteConfiguration['petal']['colors']['light']['gray900'] ?? '248, 250, 252' }};

                --gray700-default: {{ $siteConfiguration['petal']['colors']['light']['gray700'] ?? '226, 232, 240' }};
            }

            .oled {
                --gray700: color-mix(in srgb, 0 0 0 100%, transparent);
                --gray800: 0 0 0;
                --gray900: 0 0 0;

                --gray700-default: 0 0 0;
            }
        </style>

        @yield('assets')

        @include('layouts.scripts')
    </head>
    <body class="{{ $css['body'] ?? 'bg-neutral-50' }}">
        @section('content')
            @yield('above-container')
            @yield('container')
            @yield('below-container')
            
            @yield('blueprint.wrappers')
        @show
        @section('scripts')
            {!! $asset->js('main.js') !!}
        @show

        <script>
            if ('serviceWorker' in navigator) {
                window.addEventListener('load', () => {
                    navigator.serviceWorker.register('/sw.js')
                        // .then((registration) => {
                        //     console.log('SW registered:', registration.scope);
                        // })
                        .catch((error) => {
                            console.log('SW registration failed:', error);
                        });
                });
            }
        </script>
    </body>
</html>
