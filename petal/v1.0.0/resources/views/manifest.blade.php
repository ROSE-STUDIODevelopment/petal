{{-- PWA Manifest --}}
{
    "name": "{{ $siteConfiguration['petal']['meta']['title'] ?? 'Pterodactyl Panel' }}",
    "short_name": "Pterodactyl",
    "description": "{{ $siteConfiguration['petal']['meta']['description'] ?? 'Game server management panel' }}",
    "start_url": "/",
    "display": "standalone",
    "background_color": "{{ $siteConfiguration['petal']['meta']['color'] ?? '#0e0e1a' }}",
    "theme_color": "{{ $siteConfiguration['petal']['meta']['color'] ?? '#0e0e1a' }}",
    "orientation": "portrait-primary",
    "icons": [
        {
            "src": "{{ $siteConfiguration['petal']['meta']['favicon'] ?? '/favicons/android-chrome-192x192.png' }}",
            "sizes": "192x192",
            "type": "image/png"
        }
    ]
}