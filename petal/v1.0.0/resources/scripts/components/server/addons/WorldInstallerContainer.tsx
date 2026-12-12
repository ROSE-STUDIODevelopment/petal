import React from 'react';
import FileDownloaderContainer from './FileDownloaderContainer';

export default function WorldInstallerContainer() {
    return (
        <FileDownloaderContainer
            addonId='world-installer'
            title='World Archive Installer'
            defaultDirectory='/'
            description='Download a trusted world or map archive to the server root. Extract and configure it from the File Manager.'
            filenamePlaceholder='world.zip'
        />
    );
}
