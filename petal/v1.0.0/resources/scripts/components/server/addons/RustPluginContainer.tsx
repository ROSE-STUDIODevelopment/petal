import React from 'react';
import FileDownloaderContainer from './FileDownloaderContainer';

export default function RustPluginContainer() {
    return (
        <FileDownloaderContainer
            addonId='rust-plugin'
            title='Rust Plugin Downloader'
            defaultDirectory='/oxide/plugins'
            description='Download a trusted Rust plugin for an Oxide/uMod-enabled server.'
            filenamePlaceholder='plugin.cs'
        />
    );
}
