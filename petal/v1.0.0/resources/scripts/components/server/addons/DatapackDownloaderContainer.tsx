import React from 'react';
import MarketplaceContainer from './MarketplaceContainer';

export default function DatapackDownloaderContainer() {
    return (
        <MarketplaceContainer
            addonId='datapack-installer'
            title='Datapack Downloader'
            projectType='datapack'
            directory='/world/datapacks'
            allowedExtension='.zip'
            editableDirectory
        />
    );
}
