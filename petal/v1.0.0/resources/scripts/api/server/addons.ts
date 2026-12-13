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
    icon_url?: string | null;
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

export interface MinecraftSoftware {
    id: string;
    name: string;
}

export interface MinecraftBuild {
    build: number | string;
    channel: string;
    time: string;
    promoted: boolean;
    filename: string;
    sha256: string;
    download_url?: string;
}

export interface MinecraftWorldProject {
    id: number;
    name: string;
    summary: string;
    slug: string;
    downloads: number;
    icon_url: string | null;
}

export interface MinecraftWorldFile {
    id: number;
    name: string;
    filename: string;
    size: number;
    game_versions: string[];
    download_url: string;
}

export interface MinecraftWorldSearch {
    projects: MinecraftWorldProject[];
    pagination: { page: number; page_size: number; total: number };
}

export interface ServerSplitChild {
    id: number;
    name: string;
    status: string | null;
    memory: number;
    cpu: number;
    disk: number;
}

export interface ServerSplitterData {
    limits: { memory: number; cpu: number; disk: number };
    children: ServerSplitChild[];
    split_count: number;
    pending_count: number;
    child_eggs: {
        id: number;
        name: string;
        variables: {
            name: string;
            env_variable: string;
            description: string | null;
            default_value: string;
            user_editable: boolean;
            required: boolean;
        }[];
    }[];
    max_splits: number;
    can_manage: boolean;
}

export const getServerSplits = async (uuid: string): Promise<ServerSplitterData> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/addons/server-splitter/children`);
    if (
        !data.limits ||
        !Array.isArray(data.children) ||
        typeof data.split_count !== 'number' ||
        typeof data.pending_count !== 'number' ||
        !Array.isArray(data.child_eggs) ||
        typeof data.max_splits !== 'number' ||
        typeof data.can_manage !== 'boolean'
    ) {
        throw new Error('The server returned invalid splitter data.');
    }

    return data;
};

export const createServerSplit = async (
    uuid: string,
    input: {
        name: string;
        egg_id: number;
        memory: number;
        cpu: number;
        disk: number;
        environment: Record<string, string>;
    }
): Promise<void> => {
    await http.post(`/api/client/servers/${uuid}/addons/server-splitter/children`, input);
};

export const deleteServerSplit = async (uuid: string, childId: number): Promise<void> => {
    await http.delete(`/api/client/servers/${uuid}/addons/server-splitter/children/${childId}`);
};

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

export const getMinecraftSoftware = async (
    uuid: string
): Promise<{ software: MinecraftSoftware[]; jarFilename: string; warning?: string | null }> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/addons/minecraft-version-changer/software`);
    if (!Array.isArray(data.software) || typeof data.jar_filename !== 'string') {
        throw new Error('The server returned an invalid software list.');
    }

    return { software: data.software, jarFilename: data.jar_filename, warning: data.warning };
};

export const getMinecraftVersions = async (uuid: string, software: string): Promise<string[]> => {
    const { data } = await http.get(
        `/api/client/servers/${uuid}/addons/minecraft-version-changer/software/${encodeURIComponent(software)}/versions`
    );
    if (!Array.isArray(data.versions)) {
        throw new Error('The software source returned an invalid version list.');
    }

    return data.versions;
};

export const getMinecraftBuilds = async (
    uuid: string,
    software: string,
    version: string
): Promise<MinecraftBuild[]> => {
    const { data } = await http.get(
        `/api/client/servers/${uuid}/addons/minecraft-version-changer/software/${encodeURIComponent(software)}/versions/${encodeURIComponent(version)}/builds`
    );
    if (!Array.isArray(data.builds)) {
        throw new Error('The software source returned an invalid build list.');
    }

    return data.builds;
};

export const searchMinecraftWorlds = async (
    uuid: string,
    query: string,
    page = 1
): Promise<MinecraftWorldSearch> => {
    const { data } = await http.get(`/api/client/servers/${uuid}/addons/minecraft-world-installer/search`, {
        params: { query: query.trim() || undefined, page },
    });
    if (
        !Array.isArray(data.projects) ||
        typeof data.pagination?.page !== 'number' ||
        typeof data.pagination?.page_size !== 'number' ||
        typeof data.pagination?.total !== 'number'
    ) {
        throw new Error('The world marketplace returned an invalid project list.');
    }

    return data;
};

export const getMinecraftWorldFiles = async (uuid: string, projectId: number): Promise<MinecraftWorldFile[]> => {
    const { data } = await http.get(
        `/api/client/servers/${uuid}/addons/minecraft-world-installer/projects/${projectId}/files`
    );
    if (!Array.isArray(data.files)) {
        throw new Error('The world marketplace returned an invalid release list.');
    }

    return data.files;
};
