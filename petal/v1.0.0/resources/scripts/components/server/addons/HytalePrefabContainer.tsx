import React from 'react';
import FileDownloaderContainer from './FileDownloaderContainer';

export default function HytalePrefabContainer() {
    return (
        <FileDownloaderContainer
            addonId='hytale-prefab'
            title='Hytale Prefab Downloader'
            defaultDirectory='/prefabs'
            description='Download a trusted Hytale prefab file to the prefabs directory.'
            filenamePlaceholder='prefab.zip'
        />
    );
}
