import http from '@/api/http';

export interface AdminAddon {
    id: string;
    name: string;
    description: string;
    kind: string;
    enabled: boolean;
    egg_ids: number[];
    nest_ids: number[];
    settings: Record<string, unknown>;
}

export const getAdminAddons = async (): Promise<AdminAddon[]> => {
    const { data } = await http.get('/admin/petal/api/addons');
    return Array.isArray(data.addons) ? data.addons : [];
};

export const getAdminAddon = async (addon: string): Promise<AdminAddon> => {
    const { data } = await http.get(`/admin/petal/api/addons/${encodeURIComponent(addon)}`);
    return data.addon;
};

export const updateAdminAddon = async (
    addon: string,
    payload: Pick<AdminAddon, 'enabled' | 'egg_ids' | 'nest_ids' | 'settings'>
): Promise<AdminAddon> => {
    const { data } = await http.put(`/admin/petal/api/addons/${encodeURIComponent(addon)}`, payload);
    return data.addon;
};
