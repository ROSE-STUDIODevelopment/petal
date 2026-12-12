import React from 'react';
import FileDownloaderContainer from './FileDownloaderContainer';

export default function PalworldModContainer() {
    return (
        <FileDownloaderContainer
            addonId='palworld-mod'
            title='Palworld Mod Downloader'
            defaultDirectory='/Pal/Content/Paks/LogicMods'
            description='Download a trusted Palworld mod file and verify compatibility with the installed server build.'
            filenamePlaceholder='mod.pak'
        />
    );
}
