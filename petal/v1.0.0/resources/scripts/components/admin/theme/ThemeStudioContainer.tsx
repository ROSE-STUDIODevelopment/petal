import React, { useEffect, useState } from 'react';
import { Formik } from 'formik';
import Field from '@/components/elements/Field';
import { Button } from '@/components/elements/button';
import Spinner from '@/components/elements/Spinner';
import FlashMessageRender from '@/components/FlashMessageRender';
import useFlash from '@/plugins/useFlash';
import { httpErrorToHuman } from '@/api/http';
import BorderedBox from '../elements/BorderedBox';
import EditorWrapper from '../elements/EditorWrapper';
import {
    getThemeStudioSettings,
    ThemeStudioSettings,
    updateThemeStudioSettings,
} from '@/api/admin/ThemeStudio';
import { store } from '@/state';
import FormPreviewHashSync from '@/plugins/FormPreviewHashSync';

const PRESET_LABELS: Record<string, string> = {
    'sakura-bloom': 'Sakura Bloom',
    'midnight-orchid': 'Midnight Orchid',
    'matcha-moss': 'Matcha Moss',
    'frost-lotus': 'Frost Lotus',
    'solar-flare': 'Solar Flare',
    'cyber-petal': 'Cyber Petal',
    'oceanic-jade': 'Oceanic Jade',
    'ember-rose': 'Ember Rose',
    'arctic-blue': 'Arctic Blue',
    'twilight-plum': 'Twilight Plum',
    'glacier-mint': 'Glacier Mint',
    'desert-dusk': 'Desert Dusk',
    'rose-quartz': 'Rose Quartz',
    'forest-fern': 'Forest Fern',
    'lunar-silver': 'Lunar Silver',
};

const SELECT_CLASS =
    'w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50 focus:border-petal focus:outline-none';
const isValidColor = (value: unknown): value is string =>
    typeof value === 'string' &&
    /^(#[\da-f]{6}|(?:rgb|hsl)a?\([\d.,%+\s/-]+\))$/i.test(value);

export default () => {
    const [data, setData] = useState<ThemeStudioSettings | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [previewHash, setPreviewHash] = useState('');
    const [customPresetName, setCustomPresetName] = useState('');
    const { clearFlashes, addFlash } = useFlash();

    useEffect(() => {
        getThemeStudioSettings()
            .then(setData)
            .catch((error) => addFlash({ type: 'error', message: httpErrorToHuman(error) }))
            .finally(() => setIsLoading(false));
    }, []);

    useEffect(() => {
        const preset = data?.custom_presets[data.preset];
        setCustomPresetName(preset?.name || '');
    }, [data]);

    const save = (values: ThemeStudioSettings) => {
        clearFlashes();
        const custom = values.custom_presets[values.preset];
        const payload = custom
            ? {
                  ...values,
                  custom_presets: {
                      ...values.custom_presets,
                      [values.preset]: {
                          ...custom,
                          primary: values.primary,
                          surface: values.surface,
                          glass: values.glass,
                          accent: values.accent,
                      },
                  },
              }
            : values;
        return updateThemeStudioSettings(payload)
            .then((updated) => {
                setData(updated);
                store.getActions().settings.updateSetting({ key: 'petal.theme', value: updated });
                store.getActions().settings.updateSetting({
                    key: 'petal.layout.layout',
                    value: {
                        fixed: 'default',
                        'collapsible-mini': 'slim',
                        'floating-dock': 'floating',
                        'top-navbar': 'horizontal',
                    }[updated.sidebar_style],
                });
                store.getActions().settings.updateSetting({
                    key: 'petal.layout.loginLayout',
                    value: {
                        'split-showcase': 'split',
                        'frosted-glass': 'default',
                        'minimal-floating': 'flat',
                    }[updated.login_layout],
                });
                store.getActions().settings.updateSetting({ key: 'name', value: updated.site_name });
                addFlash({ type: 'success', message: 'Petal Theme Studio settings saved.' });
            })
            .catch((error) => addFlash({ type: 'error', message: httpErrorToHuman(error) }));
    };

    return (
        <EditorWrapper title='Petal Theme Studio' size='large' previewHash={previewHash}>
            <FlashMessageRender />
            {isLoading || !data ? (
                <Spinner size='large' centered />
            ) : (
                <Formik<ThemeStudioSettings> initialValues={data} enableReinitialize onSubmit={save}>
                    {({ values, isSubmitting, dirty, handleChange, setFieldValue, submitForm, resetForm }) => {
                        const applyPreset = (preset: string) => {
                            const tokens = values.presets[preset];
                            setCustomPresetName(values.custom_presets[preset]?.name || '');
                            setFieldValue('preset', preset);
                            if (tokens) {
                                (['primary', 'surface', 'glass', 'accent'] as const).forEach((key) =>
                                    setFieldValue(key, tokens[key])
                                );
                            }
                        };
                        const changePreset = (event: React.ChangeEvent<HTMLSelectElement>) => {
                            applyPreset(event.target.value);
                        };
                        const changeToken = (key: 'primary' | 'surface' | 'glass' | 'accent', value: string) => {
                            setFieldValue(key, value);
                            const selected = values.custom_presets[values.preset];
                            if (!selected) return;

                            const updated = { ...selected, [key]: value };
                            setFieldValue('custom_presets', { ...values.custom_presets, [values.preset]: updated });
                            setFieldValue('presets', { ...values.presets, [values.preset]: updated });
                        };

                        const saveCustomPreset = () => {
                            const name = customPresetName.trim();
                            const slug = name
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, '-')
                                .replace(/^-|-$/g, '')
                                .slice(0, 64);
                            if (!name || name.length > 64 || !slug) {
                                addFlash({ type: 'error', message: 'Preset names must be 1 to 64 characters.' });
                                return;
                            }
                            if (PRESET_LABELS[slug] || values.custom_presets[slug]) {
                                addFlash({ type: 'error', message: 'A preset with that name already exists.' });
                                return;
                            }

                            const preset = {
                                name,
                                primary: values.primary,
                                surface: values.surface,
                                glass: values.glass,
                                accent: values.accent,
                            };
                            setFieldValue('custom_presets', { ...values.custom_presets, [slug]: preset });
                            setFieldValue('presets', { ...values.presets, [slug]: preset });
                            setFieldValue('preset', slug);
                            addFlash({ type: 'success', message: 'Custom preset added. Save the theme to keep it.' });
                        };

                        const renameCustomPreset = () => {
                            const name = customPresetName.trim();
                            if (!values.custom_presets[values.preset] || !name) {
                                addFlash({ type: 'error', message: 'Select a custom preset and enter its new name.' });
                                return;
                            }

                            const renamed = { ...values.custom_presets[values.preset], name };
                            setFieldValue('custom_presets', { ...values.custom_presets, [values.preset]: renamed });
                            setFieldValue('presets', { ...values.presets, [values.preset]: renamed });
                            addFlash({ type: 'success', message: 'Custom preset renamed. Save the theme to keep it.' });
                        };

                        const deleteCustomPreset = () => {
                            const remaining = { ...values.custom_presets };
                            delete remaining[values.preset];
                            const presets = { ...values.presets };
                            delete presets[values.preset];
                            const fallback = 'sakura-bloom';
                            setFieldValue('custom_presets', remaining);
                            setFieldValue('presets', presets);
                            applyPreset(fallback);
                            addFlash({ type: 'success', message: 'Custom preset removed. Save the theme to apply the change.' });
                        };

                        const exportCustomPreset = () => {
                            const preset = values.custom_presets[values.preset];
                            if (!preset) return;
                            const file = new Blob(
                                [JSON.stringify({ format: 'petal-preset', version: 1, preset }, null, 2)],
                                { type: 'application/json' }
                            );
                            const url = URL.createObjectURL(file);
                            const link = document.createElement('a');
                            link.href = url;
                            link.download = `${values.preset}.petal.json`;
                            link.click();
                            window.setTimeout(() => URL.revokeObjectURL(url), 0);
                        };

                        const importCustomPreset = async (event: React.ChangeEvent<HTMLInputElement>) => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            if (!file) return;
                            try {
                                const imported = JSON.parse(await file.text());
                                const preset = imported?.format === 'petal-preset' && imported?.version === 1
                                    ? imported.preset
                                    : null;
                                if (
                                    typeof preset?.name !== 'string' ||
                                    preset.name.length > 64 ||
                                    !['primary', 'surface', 'glass', 'accent'].every(
                                        (key) => isValidColor(preset[key])
                                    )
                                ) {
                                    throw new Error('The selected file is not a valid Petal preset.');
                                }
                                setCustomPresetName(preset.name);
                                const slug = preset.name
                                    .toLowerCase()
                                    .replace(/[^a-z0-9]+/g, '-')
                                    .replace(/^-|-$/g, '')
                                    .slice(0, 64);
                                if (!slug || PRESET_LABELS[slug] || values.custom_presets[slug]) {
                                    throw new Error('The imported preset name is invalid or already in use.');
                                }
                                const custom = { ...values.custom_presets, [slug]: preset };
                                setFieldValue('custom_presets', custom);
                                setFieldValue('presets', { ...values.presets, [slug]: preset });
                                setFieldValue('preset', slug);
                                (['primary', 'surface', 'glass', 'accent'] as const).forEach((key) =>
                                    setFieldValue(key, preset[key])
                                );
                                addFlash({ type: 'success', message: 'Preset imported. Save the theme to keep it.' });
                            } catch (error) {
                                addFlash({
                                    type: 'error',
                                    message: error instanceof Error ? error.message : 'Could not import that preset.',
                                });
                            }
                        };

                        return (
                            <>
                                <FormPreviewHashSync
                                    prefix='petal-theme'
                                    initialValues={data}
                                    onHashChange={setPreviewHash}
                                />
                                <BorderedBox title='Brand identity' description='Set the panel display name and visual theme.'>
                                    <Field id='site_name' name='site_name' label='Panel name' />
                                    <label className='mt-4 block text-sm font-medium text-gray-100' htmlFor='preset'>
                                        Curated preset
                                    </label>
                                    <select
                                        id='preset'
                                        name='preset'
                                        value={values.preset}
                                        onChange={changePreset}
                                        className={SELECT_CLASS}
                                    >
                                        {Object.entries(values.presets).map(([id, preset]) => (
                                            <option key={id} value={id}>
                                                {PRESET_LABELS[id] || preset.name || id}
                                            </option>
                                        ))}
                                    </select>
                                    <div
                                        className='mt-4 flex items-center gap-3 rounded-box border p-4'
                                        style={{
                                            background: values.surface,
                                            borderColor: values.primary,
                                            borderRadius: `${values.border_radius}px`,
                                        }}
                                    >
                                        <span
                                            className='h-8 w-8 rounded-full'
                                            style={{ background: values.accent, boxShadow: `0 0 20px ${values.primary}` }}
                                        />
                                        <div>
                                            <div className='font-semibold text-gray-50'>{values.site_name}</div>
                                            <div className='text-sm text-gray-200'>
                                                {PRESET_LABELS[values.preset] ||
                                                    values.custom_presets[values.preset]?.name ||
                                                    values.preset}
                                            </div>
                                        </div>
                                    </div>
                                </BorderedBox>

                                <BorderedBox
                                    title='Custom presets'
                                    description='Create, duplicate, rename, import, and share your own Petal color presets.'
                                >
                                    <Field
                                        id='custom_preset_name'
                                        name='custom_preset_name'
                                        label='Preset name'
                                        value={customPresetName}
                                        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                                            setCustomPresetName(event.target.value)
                                        }
                                    />
                                    <div className='mt-3 grid grid-cols-2 gap-2'>
                                        <Button.Text onClick={saveCustomPreset}>Save as new</Button.Text>
                                        <Button.Text onClick={renameCustomPreset}>Rename selected</Button.Text>
                                        <Button.Text
                                            onClick={exportCustomPreset}
                                            disabled={!values.custom_presets[values.preset]}
                                        >
                                            Export to share
                                        </Button.Text>
                                        <label className='flex cursor-pointer items-center justify-center rounded-component border border-gray-500 px-3 py-2 text-sm text-gray-100 hover:bg-gray-600'>
                                            Import preset
                                            <input
                                                type='file'
                                                accept='application/json,.json'
                                                className='hidden'
                                                onChange={importCustomPreset}
                                            />
                                        </label>
                                    </div>
                                    {values.custom_presets[values.preset] && (
                                        <Button.Text className='mt-2 w-full' onClick={deleteCustomPreset}>
                                            Delete selected custom preset
                                        </Button.Text>
                                    )}
                                </BorderedBox>

                                <BorderedBox title='Color tokens' description='Override the selected preset with custom colors.'>
                                    {([
                                        ['primary', 'Primary'],
                                        ['surface', 'Surface'],
                                        ['glass', 'Glass surface'],
                                        ['accent', 'Accent'],
                                    ] as const).map(([name, label]) => (
                                        <div key={name} className='mb-4 flex items-center gap-3'>
                                            <input
                                                aria-label={`${label} color`}
                                                type='color'
                                                value={/^#[\da-f]{6}$/i.test(values[name]) ? values[name] : '#000000'}
                                                onChange={(event) => changeToken(name, event.target.value)}
                                                className='h-10 w-12 cursor-pointer rounded border-0 bg-transparent'
                                            />
                                            <Field
                                                id={name}
                                                name={name}
                                                label={label}
                                                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                                                    changeToken(name, event.target.value)
                                                }
                                            />
                                        </div>
                                    ))}
                                </BorderedBox>

                                <BorderedBox title='Shape and layout' description='Tune glass intensity and core layouts.'>
                                    <Field
                                        id='border_radius'
                                        name='border_radius'
                                        label='Corner radius'
                                        type='range'
                                        min='0'
                                        max='32'
                                    />
                                    <p className='mb-4 text-sm text-gray-300'>{values.border_radius}px</p>
                                    <Field
                                        id='glass_blur'
                                        name='glass_blur'
                                        label='Glass blur'
                                        type='range'
                                        min='0'
                                        max='40'
                                    />
                                    <p className='mb-4 text-sm text-gray-300'>{values.glass_blur}px</p>
                                    <label className='mt-3 block text-sm font-medium text-gray-100' htmlFor='font_family'>
                                        Font family
                                    </label>
                                    <select
                                        id='font_family'
                                        name='font_family'
                                        value={values.font_family}
                                        onChange={handleChange}
                                        className={SELECT_CLASS}
                                    >
                                        <option value='system'>System</option>
                                        <option value='serif'>Serif</option>
                                        <option value='monospace'>Monospace</option>
                                    </select>
                                    <label className='mt-4 block text-sm font-medium text-gray-100' htmlFor='ambient_effect'>
                                        Ambient background
                                    </label>
                                    <select
                                        id='ambient_effect'
                                        name='ambient_effect'
                                        value={values.ambient_effect}
                                        onChange={handleChange}
                                        className={SELECT_CLASS}
                                    >
                                        <option value='none'>None</option>
                                        <option value='aurora'>Aurora glow</option>
                                        <option value='petals'>Soft petal pattern</option>
                                    </select>
                                    <label className='mt-3 block text-sm font-medium text-gray-100' htmlFor='sidebar_style'>
                                        Navigation layout
                                    </label>
                                    <select
                                        id='sidebar_style'
                                        name='sidebar_style'
                                        value={values.sidebar_style}
                                        onChange={handleChange}
                                        className={SELECT_CLASS}
                                    >
                                        <option value='fixed'>Fixed sidebar</option>
                                        <option value='collapsible-mini'>Collapsible mini</option>
                                        <option value='floating-dock'>Floating dock</option>
                                        <option value='top-navbar'>Top navigation</option>
                                    </select>
                                    <label className='mt-4 block text-sm font-medium text-gray-100' htmlFor='login_layout'>
                                        Login layout
                                    </label>
                                    <select
                                        id='login_layout'
                                        name='login_layout'
                                        value={values.login_layout}
                                        onChange={handleChange}
                                        className={SELECT_CLASS}
                                    >
                                        <option value='split-showcase'>Split-screen showcase</option>
                                        <option value='frosted-glass'>Frosted glass</option>
                                        <option value='minimal-floating'>Minimal floating card</option>
                                    </select>
                                </BorderedBox>

                                <BorderedBox
                                    title='Background image'
                                    description='Use a public HTTPS image as a subtle page backdrop. It is validated before saving.'
                                >
                                    <label className='block text-sm font-medium text-gray-100' htmlFor='background_image'>
                                        Image URL
                                    </label>
                                    <input
                                        id='background_image'
                                        name='background_image'
                                        type='url'
                                        autoComplete='url'
                                        value={values.background_image || ''}
                                        onChange={(event) =>
                                            setFieldValue('background_image', event.target.value || null)
                                        }
                                        className={SELECT_CLASS}
                                        aria-describedby='background_image_help'
                                    />
                                    <p id='background_image_help' className='mt-2 text-sm text-gray-300'>
                                        Keep the image hosted on a trusted HTTPS site. The preview shows it at low opacity.
                                    </p>
                                    {values.background_image && (
                                        <Button.Text
                                            className='mt-2 w-full'
                                            onClick={() => setFieldValue('background_image', null)}
                                        >
                                            Remove background image
                                        </Button.Text>
                                    )}
                                </BorderedBox>

                                <div className='sticky bottom-0 z-20 mt-4 bg-gray-700 px-6 pb-5'>
                                    {dirty && (
                                        <Button.Text
                                            className='mb-2 w-full'
                                            onClick={() => resetForm({ values: data })}
                                        >
                                            Reset unsaved changes
                                        </Button.Text>
                                    )}
                                    <Button className='relative w-full' onClick={submitForm} disabled={isSubmitting}>
                                        Save Petal theme
                                        {isSubmitting && (
                                            <span className='absolute right-4'>
                                                <Spinner size='small' />
                                            </span>
                                        )}
                                    </Button>
                                </div>
                            </>
                        );
                    }}
                </Formik>
            )}
        </EditorWrapper>
    );
};
