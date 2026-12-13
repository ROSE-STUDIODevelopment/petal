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

export interface ServerSplitChild {
    id: number;
    uuid: string;
    name: string;
    description: string | null;
    status: string | null;
    memory: number;
    cpu: number;
    disk: number;
    database_limit: number;
    allocation_limit: number;
    backup_limit: number;
}

export interface ServerSplitterData {
    limits: { memory: number; cpu: number; disk: number };
    resources: {
        total: {
            cpu: number;
            memory: number;
            disk: number;
            feature_limits: { databases: number; allocations: number; backups: number };
        };
        remaining: {
            cpu: number;
            memory: number;
            disk: number;
            feature_limits: { databases: number; allocations: number; backups: number };
        };
        remaining_display: {
            cpu: number;
            memory: number;
            disk: number;
            feature_limits: { databases: number; allocations: number; backups: number };
        };
        reserved: { cpu: number; memory: number; disk: number };
    };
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
        !data.resources?.total ||
        !data.resources?.remaining ||
        !data.resources?.remaining?.feature_limits ||
        !data.resources?.remaining_display ||
        !data.resources?.reserved ||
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
        description?: string;
        egg_id: number;
        memory: number;
        cpu: number;
        disk: number;
        feature_limits?: { databases: number; allocations: number; backups: number };
        sync_subusers?: boolean;
        environment: Record<string, string>;
    }
): Promise<void> => {
    await http.post(`/api/client/servers/${uuid}/addons/server-splitter/children`, input);
};

export const updateServerSplit = async (
    uuid: string,
    childId: number,
    input: {
        name: string;
        description?: string;
        memory: number;
        cpu: number;
        disk: number;
        feature_limits: { databases: number; allocations: number; backups: number };
    }
): Promise<void> => {
    await http.patch(`/api/client/servers/${uuid}/addons/server-splitter/children/${childId}`, input);
};

export const syncServerSplitSubusers = async (uuid: string, childId: number): Promise<void> => {
    await http.post(`/api/client/servers/${uuid}/addons/server-splitter/children/${childId}/sync-subusers`);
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
