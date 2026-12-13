import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { PuzzleIcon, TrashIcon } from '@heroicons/react/outline';
import { Button } from '@/components/elements/button';
import Spinner from '@/components/elements/Spinner';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import { ServerContext } from '@/state/server';
import {
    createServerSplit,
    deleteServerSplit,
    getServerSplits,
    ServerSplitterData,
} from '@/api/server/addons';
import useFlash from '@/plugins/useFlash';
import { httpErrorToHuman } from '@/api/http';

const fieldClass =
    'mt-2 w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50 focus:border-petal focus:outline-none';

export default function ServerSplitterContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [data, setData] = useState<ServerSplitterData | null>(null);
    const [loading, setLoading] = useState(true);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState('');
    const [name, setName] = useState('');
    const [eggId, setEggId] = useState<number | ''>('');
    const [environment, setEnvironment] = useState<Record<string, string>>({});
    const [memory, setMemory] = useState(1024);
    const [cpu, setCpu] = useState(100);
    const [disk, setDisk] = useState(4096);

    const refresh = useCallback(async () => {
        setError('');
        try {
            const result = await getServerSplits(uuid);
            setData(result);
            setEggId((current) => current || result.child_eggs[0]?.id || '');
        } catch (reason) {
            setError(httpErrorToHuman(reason));
        } finally {
            setLoading(false);
        }
    }, [uuid]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        if (!data || eggId === '') return;
        const egg = data.child_eggs.find((item) => item.id === eggId);
        if (!egg) return;
        setEnvironment(
            Object.fromEntries(
                egg.variables
                    .filter((variable) => variable.user_editable)
                    .map((variable) => [variable.env_variable, variable.default_value])
            )
        );
    }, [data, eggId]);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!data || eggId === '') return;
        setWorking(true);
        setError('');
        try {
            await createServerSplit(uuid, { name: name.trim(), egg_id: eggId, memory, cpu, disk, environment });
            setName('');
            await refresh();
            addFlash({
                key: 'server-splitter',
                type: 'success',
                message: 'Child server creation started. The child will appear after the panel finishes provisioning it.',
            });
        } catch (reason) {
            const message = httpErrorToHuman(reason);
            setError(message);
            addError({ key: 'server-splitter', message });
        } finally {
            setWorking(false);
        }
    };

    const remove = async (childId: number, childName: string) => {
        if (!window.confirm(`Permanently delete child server "${childName}" and return its allocated resources?`)) {
            return;
        }

        setWorking(true);
        setError('');
        try {
            await deleteServerSplit(uuid, childId);
            await refresh();
            addFlash({ key: 'server-splitter', type: 'success', message: `${childName} was deleted.` });
        } catch (reason) {
            const message = httpErrorToHuman(reason);
            setError(message);
            addError({ key: 'server-splitter', message });
        } finally {
            setWorking(false);
        }
    };

    if (loading) return <Spinner centered />;
    const selectedEgg = data?.child_eggs.find((egg) => egg.id === eggId);
    const hasResourcePool =
        data !== null &&
        data.limits.memory > 128 &&
        data.limits.cpu > 1 &&
        data.limits.disk > 256;
    const resourceSelectionValid =
        data !== null &&
        hasResourcePool &&
        memory >= 128 &&
        memory < data.limits.memory &&
        cpu >= 1 &&
        cpu < data.limits.cpu &&
        disk >= 256 &&
        disk < data.limits.disk;

    return (
        <ServerContentBlock title='Server Splitter' icon={PuzzleIcon} showFlashKey='server-splitter'>
            {!data ? (
                <div className='m-6 rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                    {error || 'Unable to load server split settings.'}
                </div>
            ) : (
                <div className='space-y-6 p-6'>
                    <div className='rounded-box border border-petal/50 bg-gray-700 p-5'>
                        <h2 className='font-semibold text-gray-50'>Available parent resources</h2>
                        <p className='mt-2 text-sm text-gray-300'>
                            Memory: {data.limits.memory.toLocaleString()} MB · CPU: {data.limits.cpu.toLocaleString()}% ·
                            Disk: {data.limits.disk.toLocaleString()} MB
                        </p>
                        <p className='mt-2 text-sm text-gray-400'>
                            Creating a child reserves resources from this server and assigns it a free allocation on
                            the same node. A child can only use eggs allowed by the panel owner.
                        </p>
                    </div>

                    {error && (
                        <div className='rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                            {error}
                        </div>
                    )}

                    {data.can_manage && data.max_splits > 0 && data.split_count < data.max_splits && (
                        <form onSubmit={(event) => void submit(event)} className='space-y-4 rounded-box border border-gray-500 bg-gray-700 p-5'>
                            <h2 className='text-lg font-semibold text-gray-50'>Create a child server</h2>
                            <label className='block text-sm text-gray-200'>
                                Server name
                                <input
                                    className={fieldClass}
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                    maxLength={191}
                                    required
                                />
                            </label>
                            <label className='block text-sm text-gray-200'>
                                Egg
                                <select
                                    className={fieldClass}
                                    value={eggId}
                                    onChange={(event) => setEggId(Number(event.target.value))}
                                    required
                                    disabled={data.child_eggs.length === 0}
                                >
                                    {data.child_eggs.length === 0 && <option value=''>No eggs configured</option>}
                                    {data.child_eggs.map((egg) => (
                                        <option key={egg.id} value={egg.id}>
                                            {egg.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            {selectedEgg?.variables.map((variable) => (
                                <label key={variable.env_variable} className='block text-sm text-gray-200'>
                                    {variable.name}
                                    {variable.required && variable.user_editable ? ' (required)' : ''}
                                    <input
                                        className={fieldClass}
                                        value={
                                            variable.user_editable
                                                ? environment[variable.env_variable] ?? variable.default_value
                                                : variable.default_value
                                        }
                                        onChange={(event) =>
                                            setEnvironment((current) => ({
                                                ...current,
                                                [variable.env_variable]: event.target.value,
                                            }))
                                        }
                                        disabled={!variable.user_editable}
                                        required={variable.required && variable.user_editable}
                                        maxLength={1000}
                                    />
                                    {variable.description && (
                                        <span className='mt-1 block text-xs text-gray-400'>{variable.description}</span>
                                    )}
                                </label>
                            ))}
                            <div className='grid gap-4 md:grid-cols-3'>
                                <label className='block text-sm text-gray-200'>
                                    Memory (MB)
                                    <input
                                        className={fieldClass}
                                        type='number'
                                        min={128}
                                        max={Math.max(127, data.limits.memory - 1)}
                                        value={memory}
                                        onChange={(event) => setMemory(Number(event.target.value))}
                                        required
                                    />
                                </label>
                                <label className='block text-sm text-gray-200'>
                                    CPU (%)
                                    <input
                                        className={fieldClass}
                                        type='number'
                                        min={1}
                                        max={Math.max(0, data.limits.cpu - 1)}
                                        value={cpu}
                                        onChange={(event) => setCpu(Number(event.target.value))}
                                        required
                                    />
                                </label>
                                <label className='block text-sm text-gray-200'>
                                    Disk (MB)
                                    <input
                                        className={fieldClass}
                                        type='number'
                                        min={256}
                                        max={Math.max(255, data.limits.disk - 1)}
                                        value={disk}
                                        onChange={(event) => setDisk(Number(event.target.value))}
                                        required
                                    />
                                </label>
                            </div>
                            {!hasResourcePool ? (
                                <p className='text-sm text-yellow-200'>
                                    The parent needs at least 129 MB memory, 2% CPU, and 257 MB disk before it can
                                    share resources.
                                </p>
                            ) : null}
                            <div className='flex justify-end'>
                                <Button
                                    type='submit'
                                    disabled={
                                        working ||
                                        data.child_eggs.length === 0 ||
                                        !name.trim() ||
                                        !resourceSelectionValid
                                    }
                                >
                                    {working ? 'Provisioning...' : 'Create child server'}
                                </Button>
                            </div>
                        </form>
                    )}

                    {!data.can_manage && (
                        <p className='rounded-box border border-gray-500 bg-gray-700 p-4 text-sm text-gray-300'>
                            Only the server owner can create or remove child servers.
                        </p>
                    )}
                    {data.max_splits === 0 && (
                        <p className='rounded-box border border-gray-500 bg-gray-700 p-4 text-sm text-gray-300'>
                            Server splitting is disabled by the panel owner.
                        </p>
                    )}
                    {data.can_manage && data.max_splits > 0 && data.split_count >= data.max_splits && (
                        <p className='rounded-box border border-gray-500 bg-gray-700 p-4 text-sm text-gray-300'>
                            The panel owner’s maximum of {data.max_splits} child servers has been reached.
                        </p>
                    )}
                    {data.child_eggs.length === 0 && data.can_manage && data.max_splits > 0 && (
                        <p className='rounded-box border border-gray-500 bg-gray-700 p-4 text-sm text-gray-300'>
                            No child-server eggs are allowed for this server. Ask the panel owner to configure allowed
                            eggs in the egg settings.
                        </p>
                    )}

                    <section className='space-y-3'>
                        <h2 className='text-lg font-semibold text-gray-50'>Child servers ({data.split_count}/{data.max_splits})</h2>
                        {data.pending_count > 0 && (
                            <p className='text-sm text-gray-300'>
                                {data.pending_count} child server{data.pending_count === 1 ? ' is' : 's are'} being provisioned.
                            </p>
                        )}
                        {data.children.length === 0 ? (
                            <div className='rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                                {data.pending_count > 0
                                    ? 'Child servers are still being provisioned.'
                                    : 'No child servers have been created.'}
                            </div>
                        ) : (
                            data.children.map((child) => (
                                <div
                                    key={child.id}
                                    className='flex flex-wrap items-center justify-between gap-4 rounded-box border border-gray-500 bg-gray-700 p-4'
                                >
                                    <div>
                                        <h3 className='font-medium text-gray-50'>{child.name}</h3>
                                        <p className='text-sm text-gray-400'>
                                            {child.status || 'Provisioning'} · {child.memory.toLocaleString()} MB memory
                                            · {child.cpu.toLocaleString()}% CPU · {child.disk.toLocaleString()} MB disk
                                        </p>
                                    </div>
                                    {data.can_manage && (
                                        <Button.Danger
                                            type='button'
                                            disabled={working}
                                            onClick={() => void remove(child.id, child.name)}
                                        >
                                            <TrashIcon className='h-4 w-4' />
                                            Delete child
                                        </Button.Danger>
                                    )}
                                </div>
                            ))
                        )}
                    </section>
                </div>
            )}
        </ServerContentBlock>
    );
}
