export interface AddonLink {
    id: string;
    path: string;
    group: string;
}

export const addonLinks: AddonLink[] = [
    { id: 'marketplace', path: '/minecraft/marketplace', group: 'Minecraft' },
    { id: 'minecraft-config-editor', path: '/minecraft/configs', group: 'Minecraft' },
    { id: 'minecraft-version-changer', path: '/minecraft/versions', group: 'Minecraft' },
    { id: 'server-splitter', path: '/addons/server-splitter', group: 'Management' },
];
