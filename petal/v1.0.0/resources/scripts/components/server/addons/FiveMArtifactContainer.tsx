import React from 'react';
import FileDownloaderContainer from './FileDownloaderContainer';

export default function FiveMArtifactContainer() {
    return (
        <FileDownloaderContainer
            addonId='fivem-artifact'
            title='FiveM Artifact Downloader'
            defaultDirectory='/'
            description='Download a trusted FiveM artifact archive for a manual server update.'
            filenamePlaceholder='artifact.tar.gz'
        />
    );
}
