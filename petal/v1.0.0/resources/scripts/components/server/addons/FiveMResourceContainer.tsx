import React from 'react';
import FileDownloaderContainer from './FileDownloaderContainer';

export default function FiveMResourceContainer() {
    return (
        <FileDownloaderContainer
            addonId='fivem-resource'
            title='FiveM Resource Downloader'
            defaultDirectory='/resources'
            description='Download a trusted FiveM resource archive. Extract it and update server.cfg manually.'
            filenamePlaceholder='resource.zip'
        />
    );
}
