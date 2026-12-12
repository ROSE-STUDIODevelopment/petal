import React, { useEffect, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/outline';
import EditorWrapper from '../elements/EditorWrapper';
import Spinner from '@/components/elements/Spinner';
import Switch from '@/components/elements/Switch';
import { Button } from '@/components/elements/button';
import NestSelector from '@/components/admin/link/NestSelector';
import { AdminAddon, getAdminAddon, updateAdminAddon } from '@/api/admin/Addons';

export default function AddonDetailContainer() {
    const { addon: addonId } = useParams<{ addon: string }>();
    const history = useHistory();
    const [addon, setAddon] = useState<AdminAddon | null>(null);
    const [enabled, setEnabled] = useState(true);
    const [eggIds, setEggIds] = useState<number[]>([]);
    const [nestIds, setNestIds] = useState<number[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        getAdminAddon(addonId)
            .then((value) => {
                setAddon(value);
                setEnabled(value.enabled);
                setEggIds(value.egg_ids);
                setNestIds(value.nest_ids);
            })
            .catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load this addon.'))
            .finally(() => setLoading(false));
    }, [addonId]);

    const save = async () => {
        if (!addon) return;
        setSaving(true);
        setError('');
        try {
            const value = await updateAdminAddon(addon.id, {
                enabled,
                egg_ids: eggIds,
                nest_ids: nestIds,
                settings: addon.settings,
            });
            setAddon(value);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Could not save addon settings.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <EditorWrapper title='Addon settings'>
            {loading ? (
                <Spinner centered />
            ) : addon ? (
                <div className='px-6 pb-6 space-y-5'>
                    <button
                        type='button'
                        onClick={() => history.push('/admin/petal/addons')}
                        className='inline-flex items-center gap-2 text-sm text-gray-300 hover:text-gray-50'
                    >
                        <ArrowLeftIcon className='h-4 w-4' /> Back to addons
                    </button>

                    <div>
                        <h2 className='text-xl font-semibold text-gray-50'>{addon.name}</h2>
                        <p className='mt-1 text-sm text-gray-300'>{addon.description}</p>
                    </div>

                    {error && (
                        <div className='rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                            {error}
                        </div>
                    )}

                    <div className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                        <Switch
                            name='addon-enabled'
                            label='Addon enabled'
                            description={
                                enabled
                                    ? 'The addon is available to compatible servers.'
                                    : 'The addon is hidden and all server functionality is blocked.'
                            }
                            checked={enabled}
                            onChange={(event) => setEnabled(event.target.checked)}
                        />
                    </div>

                    <div className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                        <h3 className='text-lg font-semibold text-gray-50'>Egg compatibility</h3>
                        <p className='mt-1 mb-4 text-sm text-gray-300'>
                            Select nothing to make this addon available everywhere it is supported. Selecting eggs or
                            nests restricts the addon to those server types.
                        </p>
                        <NestSelector
                            selectedNests={nestIds}
                            setSelectedNests={setNestIds}
                            selectedEggs={eggIds}
                            setSelectedEggs={setEggIds}
                        />
                    </div>

                    <Button onClick={() => void save()} disabled={saving}>
                        {saving ? 'Saving...' : 'Save addon settings'}
                    </Button>
                </div>
            ) : (
                <div className='px-6 pb-6 text-sm text-red-100'>{error || 'Addon not found.'}</div>
            )}
        </EditorWrapper>
    );
}
