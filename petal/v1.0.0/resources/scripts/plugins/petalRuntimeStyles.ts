import { store } from '@/state';
import { SiteSettings } from '@/state/settings';

const STYLE_ELEMENT_ID = 'petal-runtime-styles';
const FONT_FAMILIES: Record<string, string> = {
    system: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    monospace: 'ui-monospace, SFMono-Regular, Menlo, monospace',
};

type PetalSettings = SiteSettings['petal'];

interface Rule {
    enabled: (settings?: PetalSettings) => boolean;
    css: (settings?: PetalSettings) => string;
}

const RULES: Rule[] = [
    {
        enabled: (settings?: PetalSettings) => Boolean(settings?.styling?.backdrop),
        css: (settings?: PetalSettings) =>
            `.backdrop{backdrop-filter:blur(${Math.min(40, Math.max(0, settings?.theme?.glass_blur ?? 16))}px);}`,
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
        enabled: () => true,
        css: (settings?: PetalSettings) => {
            const family = FONT_FAMILIES[settings?.theme?.font_family || 'system'];
            return family ? `:root{--petal-font-family:${family};}body{font-family:var(--petal-font-family);}` : '';
        },
    },
    {
        enabled: (settings?: PetalSettings) =>
            settings?.theme?.ambient_effect === 'aurora' || settings?.theme?.ambient_effect === 'petals',
        css: (settings?: PetalSettings) => {
            const effect = settings?.theme?.ambient_effect;
            const background =
                effect === 'aurora'
                    ? 'radial-gradient(ellipse at 18% 24%, color-mix(in srgb, var(--petal-primary) 28%, transparent), transparent 44%), radial-gradient(ellipse at 82% 72%, color-mix(in srgb, var(--petal-accent) 24%, transparent), transparent 42%)'
                    : 'radial-gradient(ellipse at 18% 24%, color-mix(in srgb, var(--petal-accent) 20%, transparent) 0 2%, transparent 2.5%), radial-gradient(ellipse at 76% 68%, color-mix(in srgb, var(--petal-primary) 18%, transparent) 0 2%, transparent 2.5%)';
            return `@keyframes petalAmbientDrift{0%,100%{transform:translate3d(-1%,0,0) scale(1)}50%{transform:translate3d(1%,1%,0) scale(1.04)}}body::before{content:"";position:fixed;inset:-8%;z-index:-1;pointer-events:none;background:${background};filter:blur(40px);opacity:.65;animation:petalAmbientDrift 24s ease-in-out infinite;}`;
        },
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
        document.documentElement.dataset.petalAmbient = theme.ambient_effect || 'none';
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
        let backgroundImage = '';
        if (typeof theme.background_image === 'string' && theme.background_image.trim() !== '') {
            try {
                const url = new URL(theme.background_image, window.location.origin);
                if (url.protocol === 'https:') {
                    backgroundImage = `url(${JSON.stringify(url.href)})`;
                }
            } catch {
                backgroundImage = '';
            }
        }
        if (backgroundImage) {
            document.documentElement.style.setProperty('--petal-background-image', backgroundImage);
        } else {
            document.documentElement.style.removeProperty('--petal-background-image');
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
    const completeCss = `${css}@media(prefers-reduced-motion:reduce){body::before{animation:none!important;}}`;
    if (style.textContent !== completeCss) style.textContent = completeCss;
};

export const bootstrapPetalRuntimeStyles = (initialSettings?: SiteSettings): void => {
    apply(initialSettings?.petal);

    if (isSubscribed) return;

    isSubscribed = true;
    store.subscribe(() => apply(store.getState().settings.data?.petal));
};
