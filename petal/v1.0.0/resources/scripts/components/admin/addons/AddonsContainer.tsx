import React, { useState } from 'react';
import EditorWrapper from '../elements/EditorWrapper';
import { styles } from '@/components/elements/button/index';
import Input from '@/components/elements/Input';
import Label from '@/components/elements/Label';
import Badge from '@/components/elements/Badge';
import {
    AdjustmentsIcon,
    BanIcon,
    BeakerIcon,
    CloudDownloadIcon,
    CollectionIcon,
    DocumentDownloadIcon,
    DocumentTextIcon,
    GlobeAltIcon,
    LibraryIcon,
    LinkIcon,
    MapIcon,
    PhotographIcon,
    PuzzleIcon,
    ShieldExclamationIcon,
} from '@heroicons/react/outline';
import classNames from 'classnames';

type AddonStatus = 'available' | 'partial' | 'unavailable' | 'built-in';

const Addons = [
    {
        icon: DocumentDownloadIcon,
        name: 'Plugin Installer',
        game: 'minecraft',
        description: 'Search Modrinth for server plugins, choose a loader-compatible release, and install it.',
        status: 'available',
    },
    {
        icon: CollectionIcon,
        name: 'Version Changer',
        game: 'minecraft',
        description:
            'Eggs that expose a version variable can be changed from Startup. Petal does not replace server binaries or run reinstall scripts.',
        status: 'partial',
    },
    {
        icon: PhotographIcon,
        name: 'Icon Changer',
        game: 'minecraft',
        description: 'Upload a trusted 64×64 PNG as server-icon.png from the per-server Addons tool.',
        status: 'available',
    },
    {
        icon: BeakerIcon,
        name: 'Mods Installer',
        game: 'minecraft',
        description: 'Search Modrinth for compatible Minecraft mods and install a selected release.',
        status: 'available',
    },
    {
        icon: CollectionIcon,
        name: 'Modpack Installer',
        game: 'minecraft',
        description:
            'Download a Modrinth .mrpack archive. Importing dependencies and configuring the server still require manual setup.',
        status: 'partial',
    },
    {
        icon: CollectionIcon,
        name: 'Datapack Installer',
        game: 'minecraft',
        description:
            'Search Modrinth for datapacks and download ZIP archives. Extraction into the active world and activation are manual.',
        status: 'partial',
    },
    {
        icon: MapIcon,
        name: 'World Installer',
        game: 'minecraft',
        description: 'Upload a trusted world archive, then extract and configure it in the File Manager.',
        status: 'available',
    },
    {
        icon: BeakerIcon,
        name: 'Mods Installer',
        game: 'hytale',
        description: 'Upload a mod file from a direct HTTPS link to the server’s mods directory.',
        status: 'available',
    },
    {
        icon: LibraryIcon,
        name: 'Prefabs Installer',
        game: 'hytale',
        description: 'Upload a prefab file from a direct HTTPS link to the server’s prefabs directory.',
        status: 'available',
    },
    {
        icon: BeakerIcon,
        name: 'Mods Installer',
        game: 'dayz',
        description:
            'Download a trusted mod archive. Extraction, key installation, and startup parameters must be configured manually.',
        status: 'partial',
    },
    {
        icon: PuzzleIcon,
        name: 'Plugin Installer',
        game: 'rust',
        description:
            'Download a trusted plugin to the Oxide/uMod plugins directory. The server must have a compatible plugin framework.',
        status: 'partial',
    },
    {
        icon: BeakerIcon,
        name: 'Mods Installer',
        game: 'palworld',
        description:
            'Download a trusted mod file to the LogicMods directory; version checks and any additional setup are manual.',
        status: 'partial',
    },
    {
        icon: GlobeAltIcon,
        name: 'Subdomain Manager',
        game: 'all',
        description: 'Manage port allocations in Network. DNS records still need to be created with your DNS provider.',
        status: 'partial',
    },
    {
        icon: ShieldExclamationIcon,
        name: 'Ratelimit Editor',
        game: 'all',
        description: 'Node and API rate limits are infrastructure settings and are not exposed to server users.',
        status: 'unavailable',
    },
    {
        icon: DocumentTextIcon,
        name: 'Config Editor',
        game: 'all',
        description: 'Use the built-in File Manager or Code Editor to edit server configuration files.',
        status: 'built-in',
    },
    {
        icon: AdjustmentsIcon,
        name: 'Startup Editor',
        game: 'all',
        description: 'Use the built-in Startup page to review and change permitted startup variables.',
        status: 'built-in',
    },
    {
        icon: AdjustmentsIcon,
        name: 'Egg Changer',
        game: 'all',
        description:
            'Changing a server egg is a panel administrator operation and is not included in the client tools.',
        status: 'unavailable',
    },
    {
        icon: CloudDownloadIcon,
        name: 'Egg Importer',
        game: 'all',
        description:
            'Egg imports change panel-wide server templates and are not included in the current Petal overlay.',
        status: 'unavailable',
    },
    {
        icon: BanIcon,
        name: 'Auto Suspend',
        game: 'all',
        description:
            'Automated suspension requires a configured billing or policy source and is not currently included.',
        status: 'unavailable',
    },
    {
        icon: PuzzleIcon,
        name: 'FiveM Utils',
        game: 'fivem',
        description:
            'Upload a resource archive to the resources directory; extraction and server.cfg changes are manual.',
        status: 'partial',
    },
    {
        icon: CollectionIcon,
        name: 'Artifact Changer',
        game: 'fivem',
        description:
            'Upload an artifact archive for a manual update; Petal does not replace binaries or restart the server.',
        status: 'partial',
    },
] satisfies {
    icon: React.ComponentType<{ className?: string }>;
    name: string;
    game: string;
    description: string;
    status: AddonStatus;
}[];

const STATUS_LABELS: Record<AddonStatus, string> = {
    available: 'Available',
    partial: 'Manual steps',
    unavailable: 'Not available',
    'built-in': 'Built in',
};

const STATUS_COLORS: Record<AddonStatus, 'success' | 'warning' | 'danger' | 'info'> = {
    available: 'success',
    partial: 'warning',
    unavailable: 'danger',
    'built-in': 'info',
};

export default () => {
    const [search, setSearch] = useState('');

    return (
        <EditorWrapper title='Addons & Features'>
            <div className='px-6 space-y-4'>
                <p className='text-sm text-gray-200'>
                    Available tools are built for Petal and are not copied from third-party theme source. Use the
                    per-server Plugins page for package downloads; infrastructure-level features are clearly marked
                    when they are not available.
                </p>
                <div>
                    <Label htmlFor='search'>Search for addons</Label>
                    <Input
                        id={'search'}
                        placeholder='Search for addons...'
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                {Addons.filter((addon) =>
                    `${addon.name} ${addon.game} ${addon.description}`.toLowerCase().includes(search.toLowerCase())
                ).map((addon) => (
                    <div key={`${addon.game}-${addon.name}`} className='bg-gray-600 boxBorder rounded-box'>
                        <div className='px-4 py-3 border-b border-gray-500'>
                            <div className='flex items-center justify-between mb-2'>
                                <div className='flex items-center gap-x-1'>
                                    {addon.icon && <addon.icon className='w-5 h-5 text-gray-300' />}
                                    <h3 className='text-lg font-medium text-gray-100'>{addon.name}</h3>
                                </div>
                                <Badge className='text-sm' color={STATUS_COLORS[addon.status]}>
                                    {STATUS_LABELS[addon.status]}
                                </Badge>
                            </div>
                            <p>{addon.description}</p>
                        </div>
                        <div className='flex items-center justify-between px-4 py-3'>
                            <span className='py-1 px-2 rounded bg-gray-500 capitalize text-sm'>{addon.game}</span>
                            <span className='text-xs text-gray-300'>
                                {addon.status === 'available' || addon.status === 'partial'
                                    ? 'Open a server to use this tool'
                                    : addon.status === 'built-in'
                                    ? 'Available in server navigation'
                                    : 'Requires infrastructure or admin support'}
                            </span>
                        </div>
                    </div>
                ))}
                <a
                    href={'https://github.com/Axolqt/petal/issues'}
                    target={'_blank'}
                    className='block border border-gray-500 px-4 py-3 border-dashed rounded-box hover:bg-gray-600 duration-300'
                >
                    <h3 className='text-lg font-medium text-gray-100'>Missing Anything?</h3>
                    <p className='mt-1'>If there is an addon you would like to see, please let us know!</p>

                    <div
                        className={classNames(
                            styles.button,
                            styles.text,
                            styles.secondary,
                            'mt-4 flex items-center gap-1 w-full'
                        )}
                    >
                        <LinkIcon className='w-4 h-4' />
                        Open a feature request
                    </div>
                </a>
            </div>
            <div className='mt-auto sticky bottom-0 px-6 pb-5 bg-gray-700 z-20'>
                <div className='absolute bottom-full left-0 w-full h-[40vh] bg-gradient-to-b from-transparent to-gray-700 pointer-events-none' />
                <div className='absolute bottom-0 left-0 w-full h-[30vh] bg-gradient-to-b from-transparent to-petal/40 pointer-events-none' />
                <p className='text-center text-sm mb-2 font-medium relative z-1 text-white opacity-50'>
                    Petal is an open theme suite. Explore the source or request a feature.
                </p>
                <a
                    href='https://github.com/Axolqt/petal'
                    className={classNames(styles.button, styles.primary, 'w-full relative z-10')}
                >
                    Browse Petal on GitHub
                </a>
            </div>
        </EditorWrapper>
    );
};
