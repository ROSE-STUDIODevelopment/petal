import { useEffect } from 'react';
import { store } from '@/state';
import { parseHashString } from '@/plugins/previewHash';

const getValueAtPath = (source: unknown, path: string): unknown => {
    return path.split('.').reduce((current: any, segment) => {
        if (current === null) {
            return undefined;
        }

        return current[segment];
    }, source);
};

const parseValue = (input: string, currentValue: unknown): unknown => {
    if (typeof currentValue === 'boolean') {
        return input === 'true';
    }

    if (typeof currentValue === 'number') {
        const parsed = Number(input);
        return Number.isNaN(parsed) ? currentValue : parsed;
    }

    return input;
};

const normalizeSettingKey = (hashKey: string): string => {
    if (hashKey.includes('.')) {
        return hashKey;
    }

    return hashKey.replace(/-/g, '.');
};

const applySettingsFromHash = (): void => {
    const settings = store.getState().settings.data;
    if (!settings) {
        return;
    }

    const entries = parseHashString(window.location.hash);
    if (!entries.length) {
        return;
    }

    entries.forEach(([rawKey, rawValue]) => {
        const settingKey = normalizeSettingKey(rawKey);
        if (!settingKey.includes('.')) {
            return;
        }

        const currentValue = getValueAtPath(settings, settingKey);
        if (typeof currentValue === 'undefined') {
            return;
        }

        const parsedValue = parseValue(rawValue, currentValue);
        store.getActions().settings.updateSetting({ key: settingKey, value: parsedValue });

        if (settingKey === 'petal.theme.site_name' && typeof parsedValue === 'string') {
            store.getActions().settings.updateSetting({ key: 'name', value: parsedValue });
        } else if (settingKey === 'petal.theme.sidebar_style' && typeof parsedValue === 'string') {
            const layouts: Record<string, string> = {
                fixed: 'default',
                'collapsible-mini': 'slim',
                'floating-dock': 'floating',
                'top-navbar': 'horizontal',
            };
            const layout = layouts[parsedValue];
            if (layout) store.getActions().settings.updateSetting({ key: 'petal.layout.layout', value: layout });
        } else if (settingKey === 'petal.theme.login_layout' && typeof parsedValue === 'string') {
            const layouts: Record<string, string> = {
                'split-showcase': 'split',
                'frosted-glass': 'default',
                'minimal-floating': 'flat',
            };
            const layout = layouts[parsedValue];
            if (layout) store.getActions().settings.updateSetting({ key: 'petal.layout.loginLayout', value: layout });
        }
    });
};

export default function useSettingsDetector(adminPreview: boolean | undefined, rootAdmin: boolean | undefined): void {
    useEffect(() => {
        if (!adminPreview || !rootAdmin) {
            return;
        }

        applySettingsFromHash();

        const handleHashChange = () => applySettingsFromHash();
        window.addEventListener('hashchange', handleHashChange);

        return () => window.removeEventListener('hashchange', handleHashChange);
    }, [adminPreview, rootAdmin]);
}
