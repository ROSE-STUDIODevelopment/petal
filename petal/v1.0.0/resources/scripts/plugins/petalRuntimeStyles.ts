import { store } from '@/state';
import { SiteSettings } from '@/state/settings';

const STYLE_ELEMENT_ID = 'petal-runtime-styles';

type PetalSettings = SiteSettings['petal'];

interface Rule {
    enabled: (settings?: PetalSettings) => boolean;
    css: (settings?: PetalSettings) => string;
}

const RULES: Rule[] = [
    {
        enabled: (settings?: PetalSettings) => Boolean(settings?.styling?.backdrop),
        css: () => '.backdrop{backdrop-filter:blur(16px);}',
    },
    {
        enabled: () => true,
        css: (settings?: PetalSettings) => `:root{--radiusBox:${settings?.styling?.radiusBox}px;}`,
    },
    {
        enabled: () => true,
        css: (settings?: PetalSettings) => `:root{--radiusInput:${settings?.styling?.radiusInput}px;}`,
    },
    {
        enabled: (settings?: PetalSettings) => Boolean(settings?.styling?.borderInput),
        css: () => `:root{--borderInput: 1px solid;}`,
    },
    {
        enabled: (settings?: PetalSettings) => Boolean(settings?.styling?.background),
        css: (settings?: PetalSettings) => `:root{--image: url(${settings?.styling?.backgroundImage});}`,
    },
    {
        enabled: (settings?: PetalSettings) => Boolean(settings?.styling?.background),
        css: (settings?: PetalSettings) => `.lightmode{--image: url(${settings?.styling?.backgroundImageLight});}`,
    },
    {
        enabled: () => true,
        css: (settings?: PetalSettings) => `:root{--backdropPercentage:${settings?.styling?.backdropPercentage}%;}`,
    },
    {
        enabled: (settings?: PetalSettings) => Boolean(settings?.styling?.borderBox),
        css: () => `.boxBorder{border: 1px solid; border-color:rgb(var(--gray600)) !important; }`,
    },
];

let isSubscribed = false;

const apply = (settings?: PetalSettings): void => {
    if (typeof document === 'undefined') return;

    const storedPreset = localStorage.getItem('petalPreset');
    const presetTokens = storedPreset ? settings?.theme?.presets?.[storedPreset] : undefined;
    const theme = presetTokens
        ? { ...settings?.theme, ...presetTokens, preset: storedPreset }
        : settings?.theme;
    if (theme) {
        document.documentElement.dataset.petalPreset = theme.preset;
        const toRgb = (hex: string): string | undefined => {
            const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
            return match ? match.slice(1).map((value) => parseInt(value, 16)).join(', ') : undefined;
        };
        const rgbPrimary = toRgb(theme.primary);
        const isSafeColor = (value: string): boolean =>
            /^(#[\da-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s/-]+\))$/i.test(value);
        const colors: Record<string, string> = {
            '--petal-primary': theme.primary,
            '--petal-surface': theme.surface,
            '--petal-glass': theme.glass,
            '--petal-accent': theme.accent,
        };
        Object.entries(colors).forEach(([name, value]) => {
            if (!isSafeColor(value)) return;
            if (name === '--petal-glass' && value.startsWith('#')) {
                const rgb = toRgb(value);
                document.documentElement.style.setProperty(name, `rgba(${rgb}, 0.82)`);
                return;
            }
            document.documentElement.style.setProperty(name, value);
        });
        if (rgbPrimary) document.documentElement.style.setProperty('--primary', rgbPrimary);
        if (Number.isFinite(theme.border_radius)) {
            document.documentElement.style.setProperty('--petal-radius', `${theme.border_radius}px`);
            document.documentElement.style.setProperty('--radiusBox', `${theme.border_radius}px`);
        }
        if (Number.isFinite(theme.glass_blur)) {
            document.documentElement.style.setProperty('--petal-glass-blur', `${theme.glass_blur}px`);
        }
    }

    let style = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
    if (!style) {
        style = document.createElement('style');
        style.id = STYLE_ELEMENT_ID;
        document.head.appendChild(style);
    }

    const css = RULES.filter((rule) => rule.enabled(settings))
        .map((rule) => rule.css(settings))
        .join('');
    if (style.textContent !== css) style.textContent = css;
};

export const bootstrapPetalRuntimeStyles = (initialSettings?: SiteSettings): void => {
    apply(initialSettings?.petal);

    if (isSubscribed) return;

    isSubscribed = true;
    store.subscribe(() => apply(store.getState().settings.data?.petal));
};
