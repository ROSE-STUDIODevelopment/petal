import React from 'react';
import FileDownloaderContainer from './FileDownloaderContainer';

export default function MinecraftIconContainer() {
    return (
        <FileDownloaderContainer
            addonId='minecraft-icon'
            title='Minecraft Server Icon'
            defaultDirectory='/'
            description='Download a trusted 64×64 PNG and save it as server-icon.png at the server root.'
            filenamePlaceholder='server-icon.png'
            forcedFilename='server-icon.png'
        />
    );
}
