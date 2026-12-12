import React from 'react';
import FileDownloaderContainer from './FileDownloaderContainer';

export default function DayZModContainer() {
    return (
        <FileDownloaderContainer
            addonId='dayz-mod'
            title='DayZ Mod Downloader'
            defaultDirectory='/'
            description='Download a trusted DayZ mod archive. Extract keys and folders and configure startup parameters manually.'
            filenamePlaceholder='dayz-mod.zip'
        />
    );
}
