import http from '@/api/http';

export interface ThemePreset {
    name?: string;
    primary: string;
    surface: string;
    glass: string;
    accent: string;
}

export interface ThemeStudioSettings {
    presets: Record<string, ThemePreset>;
    custom_presets: Record<string, ThemePreset>;
    site_name: string;
    preset: string;
    primary: string;
    surface: string;
    glass: string;
    accent: string;
    border_radius: number;
    glass_blur: number;
    background_image: string | null;
    font_family: 'system' | 'serif' | 'monospace';
    ambient_effect: 'none' | 'aurora' | 'petals';
    sidebar_style: 'fixed' | 'collapsible-mini' | 'floating-dock' | 'top-navbar';
    login_layout: 'split-showcase' | 'frosted-glass' | 'minimal-floating';
}

export const getThemeStudioSettings = (): Promise<ThemeStudioSettings> =>
    http.get('/admin/petal/api/theme').then((response) => response.data);

export const updateThemeStudioSettings = (payload: ThemeStudioSettings): Promise<ThemeStudioSettings> =>
    http.post('/admin/petal/api/theme', payload).then((response) => response.data);
