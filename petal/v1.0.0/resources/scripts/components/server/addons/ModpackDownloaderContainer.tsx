import React from 'react';
import MarketplaceContainer from './MarketplaceContainer';

export default function ModpackDownloaderContainer() {
    return (
        <MarketplaceContainer
            addonId='modpack-installer'
            title='Modpack Downloader'
            projectType='modpack'
            directory='/'
            allowedExtension='.mrpack'
        />
    );
}
