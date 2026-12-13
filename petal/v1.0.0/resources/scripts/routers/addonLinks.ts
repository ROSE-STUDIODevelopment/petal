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
    { id: 'minecraft-icon', path: '/addons/minecraft-icon', group: 'Minecraft' },
    { id: 'server-properties', path: '/addons/server-properties', group: 'Minecraft' },
    { id: 'minecraft-config-editor', path: '/addons/minecraft-config-editor', group: 'Minecraft' },
    { id: 'minecraft-world-installer', path: '/addons/world-installer', group: 'Minecraft' },
    { id: 'minecraft-version-changer', path: '/addons/minecraft-version-changer', group: 'Minecraft' },
    { id: 'server-splitter', path: '/addons/server-splitter', group: 'Management' },
];
