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

export interface MarketplaceProject {
    project_id: string;
    title: string;
    description: string;
    slug: string;
    icon_url?: string;
    downloads: number;
    categories?: string[];
    project_type: string;
}

export interface MarketplaceRelease {
    id: string;
    name: string;
    version_number: string;
    files: { filename: string; url: string; primary: boolean }[];
}

export const getServerAddons = async (uuid: string): Promise<ServerAddon[]> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/addons`);
    if (!Array.isArray(data.addons)) {
        throw new Error('The server returned an invalid addon list.');
    }

    return data.addons;
};

export const getServerAddon = async (uuid: string, addon: string): Promise<ServerAddon> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/addons/${encodeURIComponent(addon)}`);
    return data.addon;
};

export const searchMarketplace = async (
    uuid: string,
    addon: string,
    query: string,
    category: string
): Promise<MarketplaceProject[]> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/addons/${encodeURIComponent(addon)}/marketplace/search`, {
        params: { query: query.trim() || undefined, category: category || undefined },
    });
    if (!Array.isArray(data.hits)) {
        throw new Error('The marketplace returned an invalid project list.');
    }

    return data.hits;
};

export const getMarketplaceReleases = async (
    uuid: string,
    addon: string,
    project: string
): Promise<MarketplaceRelease[]> => {
    const { data } = await http.get(
        `/api/client/servers/${uuid}/addons/${encodeURIComponent(addon)}/marketplace/releases`,
        { params: { project } }
    );
    if (!Array.isArray(data.releases)) {
        throw new Error('The marketplace returned an invalid release list.');
    }

    return data.releases;
};
