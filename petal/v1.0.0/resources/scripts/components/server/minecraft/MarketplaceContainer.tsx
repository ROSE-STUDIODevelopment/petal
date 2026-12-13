import React, { useState } from 'react';
import Label from '@/components/elements/Label';
import Select from '@/components/elements/Select';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import DatapackContainer from '@/components/server/minecraft/datapacks/DatapackContainer';
import ModpackContainer from '@/components/server/minecraft/modpacks/ModpackContainer';
import ModContainer from '@/components/server/minecraft/mods/ModContainer';
import PluginContainer from '@/components/server/minecraft/plugins/PluginContainer';

type MarketplaceType = 'plugin' | 'mod' | 'modpack' | 'datapack';

export default function MarketplaceContainer() {
    const [type, setType] = useState<MarketplaceType>('plugin');

    return (
        <>
            <div className='mx-6 mt-4 max-w-sm'>
                <TitledGreyBox title='Filters'>
                    <Label>Type</Label>
                    <Select value={type} onChange={(event) => setType(event.target.value as MarketplaceType)}>
                        <option value='plugin'>Plugin</option>
                        <option value='mod'>Mod</option>
                        <option value='modpack'>Modpack</option>
                        <option value='datapack'>Datapack</option>
                    </Select>
                </TitledGreyBox>
            </div>
            {type === 'plugin' && <PluginContainer />}
            {type === 'mod' && <ModContainer />}
            {type === 'modpack' && <ModpackContainer />}
            {type === 'datapack' && <DatapackContainer />}
        </>
    );
}
