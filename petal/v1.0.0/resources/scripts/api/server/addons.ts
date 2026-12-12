import http from '@/api/http';

export interface ServerAddon {
    id: string;
    name: string;
    description: string;
    kind: string;
    enabled: boolean;
    egg_ids: number[];
    nest_ids: number[];
    settings: Record<string, unknown>;
}

export const getServerAddons = async (uuid: string): Promise<ServerAddon[]> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/addons`);
    return Array.isArray(data.addons) ? data.addons : [];
};

export const getServerAddon = async (uuid: string, addon: string): Promise<ServerAddon> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/addons/${encodeURIComponent(addon)}`);
    return data.addon;
};
