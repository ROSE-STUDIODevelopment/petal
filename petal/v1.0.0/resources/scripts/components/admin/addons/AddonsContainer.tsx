import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PuzzleIcon, CheckCircleIcon, XCircleIcon } from '@heroicons/react/outline';
import EditorWrapper from '../elements/EditorWrapper';
import Spinner from '@/components/elements/Spinner';
import Badge from '@/components/elements/Badge';
import Switch from '@/components/elements/Switch';
import { AdminAddon, getAdminAddons, updateAdminAddon } from '@/api/admin/Addons';

export default function AddonsContainer() {
    const [addons, setAddons] = useState<AdminAddon[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [savingAddon, setSavingAddon] = useState('');

    useEffect(() => {
        getAdminAddons()
            .then(setAddons)
            .catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load addons.'))
            .finally(() => setLoading(false));
    }, []);

    const toggleAddon = async (addon: AdminAddon, enabled: boolean) => {
        setSavingAddon(addon.id);
        setError('');
        try {
            const updated = await updateAdminAddon(addon.id, {
                enabled,
                egg_ids: addon.egg_ids,
                nest_ids: addon.nest_ids,
                settings: addon.settings,
            });
            setAddons((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : `Could not update ${addon.name}.`);
        } finally {
            setSavingAddon('');
        }
    };

    return (
        <EditorWrapper title='Addons'>
            <div className='px-6 pb-6 space-y-5'>
                <div>
                    <h2 className='text-xl font-semibold text-gray-50'>Addon overview</h2>
                    <p className='mt-1 text-sm text-gray-300'>
                        Enable addon functionality and limit it to compatible nests or eggs.
                    </p>
                </div>

                {loading ? (
                    <Spinner centered />
                ) : error && addons.length === 0 ? (
                    <div className='rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                        {error}
                    </div>
                ) : addons.length === 0 ? (
                    <div className='rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                        No addons are registered.
                    </div>
                ) : (
                    <>
                        {error && (
                            <div className='rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                                {error}
                            </div>
                        )}
                        <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
                            {addons.map((addon) => (
                                <div
                                    key={addon.id}
                                    className='rounded-box border border-gray-500 bg-gray-700 p-5 transition hover:border-petal'
                                >
                                    <Link to={`/admin/petal/addons/${addon.id}`} className='block'>
                                        <div className='flex items-start justify-between gap-3'>
                                            <PuzzleIcon className='h-6 w-6 shrink-0 text-petal' />
                                            {addon.enabled ? (
                                                <Badge color='success'>
                                                    <span className='inline-flex items-center gap-1'>
                                                        <CheckCircleIcon className='h-4 w-4' /> Enabled
                                                    </span>
                                                </Badge>
                                            ) : (
                                                <Badge color='danger'>
                                                    <span className='inline-flex items-center gap-1'>
                                                        <XCircleIcon className='h-4 w-4' /> Disabled
                                                    </span>
                                                </Badge>
                                            )}
                                        </div>
                                        <h3 className='mt-4 text-lg font-semibold text-gray-50'>{addon.name}</h3>
                                        <p className='mt-2 min-h-12 text-sm text-gray-300'>{addon.description}</p>
                                        <p className='mt-4 text-xs text-gray-400'>
                                            {addon.egg_ids.length > 0
                                                ? `Limited to ${addon.egg_ids.length} egg${addon.egg_ids.length === 1 ? '' : 's'}`
                                                : addon.nest_ids.length > 0
                                                ? `Limited to ${addon.nest_ids.length} nest${addon.nest_ids.length === 1 ? '' : 's'}`
                                                : 'Available on every compatible server'}
                                        </p>
                                    </Link>
                                    <div className='mt-4 border-t border-gray-600 pt-4'>
                                        <Switch
                                            name={`${addon.id}-enabled`}
                                            label='Enabled'
                                            checked={addon.enabled}
                                            readOnly={savingAddon === addon.id}
                                            onChange={(event) => void toggleAddon(addon, event.currentTarget.checked)}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </EditorWrapper>
    );
}
