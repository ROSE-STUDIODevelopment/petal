import React, { useEffect, useState } from 'react';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { CollectionIcon } from '@heroicons/react/outline';
import { Button } from '@/components/elements/button';
import { ServerContext } from '@/state/server';
import http from '@/api/http';
import useFlash from '@/plugins/useFlash';
import { getServerAddon } from '@/api/server/addons';

interface EggTarget {
    id: number;
    uuid: string;
    name: string;
    description: string;
}

export default function EggSwitcherContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [available, setAvailable] = useState<boolean | null>(null);
    const [targets, setTargets] = useState<EggTarget[]>([]);
    const [current, setCurrent] = useState('');
    const [selected, setSelected] = useState('');
    const [reinstall, setReinstall] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        getServerAddon(uuid, 'egg-switcher')
            .then(async () => {
                setAvailable(true);
                const { data } = await http.get(`/api/client/servers/${uuid}/addons/egg-switcher/eggs`);
                setCurrent(data.current?.name || '');
                setTargets(Array.isArray(data.targets) ? data.targets : []);
            })
            .catch(() => setAvailable(false))
            .finally(() => setLoading(false));
    }, [uuid]);

    const save = async () => {
        if (!selected) return;
        if (reinstall && !window.confirm('Reinstall this server with the selected egg? Existing files may be replaced.')) {
            return;
        }
        setSaving(true);
        try {
            const { data } = await http.put(`/api/client/servers/${uuid}/addons/egg-switcher/eggs`, {
                egg_id: Number(selected),
                reinstall,
            });
            addFlash({ type: 'success', key: 'server-addons', message: data.message });
        } catch (reason: any) {
            addError({
                message: reason?.response?.data?.errors?.[0]?.detail || reason?.message || 'Could not switch eggs.',
                key: 'server-addons',
            });
        } finally {
            setSaving(false);
        }
    };

    if (available === null || loading) return <Spinner centered />;
    if (!available) {
        return (
            <ServerContentBlock title='Egg Switcher' icon={CollectionIcon} showFlashKey='server-addons'>
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    This addon is disabled or incompatible with this server.
                </div>
            </ServerContentBlock>
        );
    }

    return (
        <ServerContentBlock title='Egg Switcher' icon={CollectionIcon} showFlashKey='server-addons'>
            <div className='m-6 max-w-2xl space-y-4'>
                <p className='text-sm text-gray-300'>
                    Current egg: <strong className='text-gray-100'>{current || 'Unknown'}</strong>
                </p>
                {targets.length === 0 ? (
                    <div className='rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                        No compatible egg targets are configured.
                    </div>
                ) : (
                    <>
                        <label className='block text-sm text-gray-200'>
                            Target egg
                            <select
                                className='mt-2 w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50'
                                value={selected}
                                onChange={(event) => setSelected(event.target.value)}
                            >
                                <option value=''>Select an egg</option>
                                {targets.map((egg) => (
                                    <option key={egg.id} value={egg.id}>
                                        {egg.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        {selected && (
                            <p className='text-sm text-gray-300'>
                                {targets.find((egg) => egg.id === Number(selected))?.description ||
                                    'No egg description.'}
                            </p>
                        )}
                        <label className='flex items-center gap-2 text-sm text-gray-200'>
                            <input
                                type='checkbox'
                                checked={reinstall}
                                onChange={(event) => setReinstall(event.target.checked)}
                            />
                            Reinstall after switching
                        </label>
                        <Button onClick={() => void save()} disabled={!selected || saving}>
                            {saving ? 'Switching...' : 'Switch egg'}
                        </Button>
                    </>
                )}
            </div>
        </ServerContentBlock>
    );
}
