import React from 'react';
import MarketplaceContainer from './MarketplaceContainer';

export default function PluginMarketplaceContainer() {
    return (
        <MarketplaceContainer
            addonId='plugin-installer'
            title='Plugin Marketplace'
            projectType='plugin'
            directory='/plugins'
            allowedExtension='.jar'
        />
    );
}
