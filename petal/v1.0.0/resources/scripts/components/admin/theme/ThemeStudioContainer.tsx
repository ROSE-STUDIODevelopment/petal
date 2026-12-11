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

const PRESET_LABELS: Record<string, string> = {
    'sakura-bloom': 'Sakura Bloom',
    'midnight-orchid': 'Midnight Orchid',
    'matcha-moss': 'Matcha Moss',
    'frost-lotus': 'Frost Lotus',
    'solar-flare': 'Solar Flare',
    'cyber-petal': 'Cyber Petal',
};

const SELECT_CLASS =
    'w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50 focus:border-petal focus:outline-none';

export default () => {
    const [data, setData] = useState<ThemeStudioSettings | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const { clearFlashes, addFlash } = useFlash();

    useEffect(() => {
        getThemeStudioSettings()
            .then(setData)
            .catch((error) => addFlash({ type: 'error', message: httpErrorToHuman(error) }))
            .finally(() => setIsLoading(false));
    }, []);

    const save = (values: ThemeStudioSettings) => {
        clearFlashes();
        return updateThemeStudioSettings(values)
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
                store.getActions().settings.updateSetting({ key: 'name', value: updated.site_name });
                addFlash({ type: 'success', message: 'Petal Theme Studio settings saved.' });
            })
            .catch((error) => addFlash({ type: 'error', message: httpErrorToHuman(error) }));
    };

    return (
        <EditorWrapper title='Petal Theme Studio'>
            <FlashMessageRender />
            {isLoading || !data ? (
                <Spinner size='large' centered />
            ) : (
                <Formik<ThemeStudioSettings> initialValues={data} enableReinitialize onSubmit={save}>
                    {({ values, isSubmitting, handleChange, setFieldValue, submitForm }) => {
                        const changePreset = (event: React.ChangeEvent<HTMLSelectElement>) => {
                            const preset = event.target.value;
                            const tokens = values.presets[preset];
                            setFieldValue('preset', preset);
                            if (tokens) {
                                Object.entries(tokens).forEach(([key, value]) => setFieldValue(key, value));
                            }
                        };

                        return (
                            <>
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
                                        {Object.entries(PRESET_LABELS).map(([id, label]) => (
                                            <option key={id} value={id}>
                                                {label}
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
                                            <div className='text-sm text-gray-200'>{PRESET_LABELS[values.preset]}</div>
                                        </div>
                                    </div>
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
                                                onChange={(event) => setFieldValue(name, event.target.value)}
                                                className='h-10 w-12 cursor-pointer rounded border-0 bg-transparent'
                                            />
                                            <Field id={name} name={name} label={label} />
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

                                <div className='sticky bottom-0 z-20 mt-4 bg-gray-700 px-6 pb-5'>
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
