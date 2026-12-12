import React from 'react';
import MarketplaceContainer from './MarketplaceContainer';

export default function ModMarketplaceContainer() {
    return (
        <MarketplaceContainer
            addonId='mod-installer'
            title='Mod Marketplace'
            projectType='mod'
            directory='/mods'
            allowedExtension='.jar'
        />
    );
}
