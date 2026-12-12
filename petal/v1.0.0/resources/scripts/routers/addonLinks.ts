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
    { id: 'file-downloader', path: '/addons/files', group: 'Management' },
    { id: 'world-installer', path: '/addons/world', group: 'Minecraft' },
    { id: 'minecraft-icon', path: '/addons/minecraft-icon', group: 'Minecraft' },
    { id: 'server-properties', path: '/addons/server-properties', group: 'Minecraft' },
    { id: 'version-switcher', path: '/addons/version-switcher', group: 'Minecraft' },
    { id: 'hytale-mod', path: '/addons/hytale-mod', group: 'Hytale' },
    { id: 'hytale-prefab', path: '/addons/hytale-prefab', group: 'Hytale' },
    { id: 'fivem-resource', path: '/addons/fivem-resource', group: 'FiveM' },
    { id: 'fivem-artifact', path: '/addons/fivem-artifact', group: 'FiveM' },
    { id: 'dayz-mod', path: '/addons/dayz-mod', group: 'DayZ' },
    { id: 'rust-plugin', path: '/addons/rust-plugin', group: 'Rust' },
    { id: 'palworld-mod', path: '/addons/palworld-mod', group: 'Palworld' },
    { id: 'egg-switcher', path: '/addons/egg-switcher', group: 'Management' },
    { id: 'server-duplicator', path: '/addons/server-duplicator', group: 'Management' },
];
