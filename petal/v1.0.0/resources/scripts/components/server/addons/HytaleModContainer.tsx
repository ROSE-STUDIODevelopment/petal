import React from 'react';
import FileDownloaderContainer from './FileDownloaderContainer';

export default function HytaleModContainer() {
    return (
        <FileDownloaderContainer
            addonId='hytale-mod'
            title='Hytale Mod Downloader'
            defaultDirectory='/mods'
            description='Download a trusted Hytale mod file to the mods directory.'
            filenamePlaceholder='mod.zip'
        />
    );
}
