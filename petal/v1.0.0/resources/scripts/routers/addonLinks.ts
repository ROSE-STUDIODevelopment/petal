export interface AddonLink {
    id: string;
    path: string;
    group: string;
}

export const addonLinks: AddonLink[] = [
    { id: 'plugin-installer', path: '/addons/plugins', group: 'Minecraft' },
    { id: 'mod-installer', path: '/addons/mods', group: 'Minecraft' },
    { id: 'modpack-installer', path: '/addons/modpacks', group: 'Minecraft' },
    { id: 'datapack-installer', path: '/addons/datapacks', group: 'Minecraft' },
    { id: 'minecraft-config-editor', path: '/minecraft/configs', group: 'Minecraft' },
    { id: 'minecraft-world-installer', path: '/minecraft/worlds', group: 'Minecraft' },
    { id: 'minecraft-version-changer', path: '/minecraft/versions', group: 'Minecraft' },
    { id: 'server-splitter', path: '/addons/server-splitter', group: 'Management' },
];
