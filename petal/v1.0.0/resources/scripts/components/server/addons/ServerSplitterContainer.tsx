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
    syncServerSplitSubusers,
    updateServerSplit,
    ServerSplitChild,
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
    const [description, setDescription] = useState('');
    const [eggId, setEggId] = useState<number | ''>('');
    const [environment, setEnvironment] = useState<Record<string, string>>({});
    const [memory, setMemory] = useState(1024);
    const [cpu, setCpu] = useState(100);
    const [disk, setDisk] = useState(4096);
    const [featureLimits, setFeatureLimits] = useState({ databases: 0, allocations: 1, backups: 0 });
    const [syncSubusers, setSyncSubusers] = useState(true);
    const [editingChild, setEditingChild] = useState<ServerSplitChild | null>(null);
    const [editName, setEditName] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [editMemory, setEditMemory] = useState(0);
    const [editCpu, setEditCpu] = useState(0);
    const [editDisk, setEditDisk] = useState(0);
    const [editFeatureLimits, setEditFeatureLimits] = useState({ databases: 0, allocations: 1, backups: 0 });

    const refresh = useCallback(async () => {
        setError('');
        try {
            const result = await getServerSplits(uuid);
            setData(result);
            setEggId((current) => current || result.child_eggs[0]?.id || '');
            const available = result.resources.remaining;
            setMemory(Math.max(result.resources.reserved.memory, Math.floor(available.memory / 2)));
            setCpu(available.cpu < 0 ? 10 : Math.max(result.resources.reserved.cpu, Math.floor(available.cpu / 2)));
            setDisk(available.disk < 0 ? 1024 : Math.max(result.resources.reserved.disk, Math.floor(available.disk / 2)));
            setFeatureLimits({
                databases: available.feature_limits.databases < 0
                    ? 0
                    : Math.floor(available.feature_limits.databases / 2),
                allocations: available.feature_limits.allocations < 0
                    ? 1
                    : Math.max(1, Math.floor(available.feature_limits.allocations / 2)),
                backups: available.feature_limits.backups < 0
                    ? 0
                    : Math.floor(available.feature_limits.backups / 2),
            });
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
            await createServerSplit(uuid, {
                name: name.trim(),
                description: description.trim(),
                egg_id: eggId,
                memory,
                cpu,
                disk,
                feature_limits: featureLimits,
                sync_subusers: syncSubusers,
                environment,
            });
            setName('');
            setDescription('');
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

    const startEditing = (child: ServerSplitChild) => {
        setEditingChild(child);
        setEditName(child.name);
        setEditDescription(child.description ?? '');
        setEditMemory(child.memory);
        setEditCpu(child.cpu);
        setEditDisk(child.disk);
        setEditFeatureLimits({
            databases: child.database_limit,
            allocations: child.allocation_limit,
            backups: child.backup_limit,
        });
    };

    const saveEdit = async (event: FormEvent) => {
        event.preventDefault();
        if (!editingChild) return;
        setWorking(true);
        setError('');
        try {
            await updateServerSplit(uuid, editingChild.id, {
                name: editName.trim(),
                description: editDescription,
                memory: editMemory,
                cpu: editCpu,
                disk: editDisk,
                feature_limits: editFeatureLimits,
            });
            setEditingChild(null);
            await refresh();
            addFlash({ key: 'server-splitter', type: 'success', message: `${editName.trim()} was updated.` });
        } catch (reason) {
            const message = httpErrorToHuman(reason);
            setError(message);
            addError({ key: 'server-splitter', message });
        } finally {
            setWorking(false);
        }
    };

    const syncChildUsers = async (child: ServerSplitChild) => {
        setWorking(true);
        setError('');
        try {
            await syncServerSplitSubusers(uuid, child.id);
            addFlash({ key: 'server-splitter', type: 'success', message: `Users synchronized to ${child.name}.` });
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
    const available = data?.resources.remaining;
    const reserved = data?.resources.reserved;
    const hasResourcePool =
        data !== null &&
        available !== undefined &&
        reserved !== undefined &&
        available.memory >= reserved.memory &&
        (available.cpu < 0 || available.cpu >= reserved.cpu) &&
        (available.disk < 0 || available.disk >= reserved.disk);
    const resourceSelectionValid =
        data !== null &&
        hasResourcePool &&
        memory >= (reserved?.memory ?? 128) &&
        memory <= (available?.memory ?? 0) &&
        cpu >= (available?.cpu === -1 ? 0 : reserved?.cpu ?? 10) &&
        (available?.cpu === -1 || cpu <= (available?.cpu ?? 0)) &&
        disk >= (available?.disk === -1 ? 0 : reserved?.disk ?? 256) &&
        (available?.disk === -1 || disk <= (available?.disk ?? 0)) &&
        featureLimits.allocations >= 1 &&
        (available?.feature_limits.databases === -1 ||
            featureLimits.databases <= (available?.feature_limits.databases ?? 0)) &&
        (available?.feature_limits.allocations === -1 ||
            featureLimits.allocations <= (available?.feature_limits.allocations ?? 0)) &&
        (available?.feature_limits.backups === -1 ||
            featureLimits.backups <= (available?.feature_limits.backups ?? 0));

    return (
        <ServerContentBlock title='Server Splitter' icon={PuzzleIcon} showFlashKey='server-splitter'>
            {!data ? (
                <div className='m-6 rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                    {error || 'Unable to load server split settings.'}
                </div>
            ) : (
                <div className='space-y-6 p-6'>
                    <div className='rounded-box border border-petal/50 bg-gray-700 p-5'>
                        <h2 className='font-semibold text-gray-50'>Parent resource balance</h2>
                        <p className='mt-2 text-sm text-gray-300'>
                            Memory: {data.resources.remaining_display.memory.toLocaleString()} MB · CPU:{' '}
                            {data.resources.remaining_display.cpu < 0
                                ? 'Unlimited'
                                : `${data.resources.remaining_display.cpu.toLocaleString()}%`}{' '}
                            · Disk:{' '}
                            {data.resources.remaining_display.disk < 0
                                ? 'Unlimited'
                                : `${data.resources.remaining_display.disk.toLocaleString()} MB`}
                        </p>
                        <p className='mt-2 text-sm text-gray-300'>
                            Combined capacity: {data.resources.total.memory.toLocaleString()} MB memory · CPU{' '}
                            {data.resources.total.cpu < 0
                                ? 'unlimited'
                                : `${data.resources.total.cpu.toLocaleString()}%`}{' '}
                            · Disk{' '}
                            {data.resources.total.disk < 0
                                ? 'unlimited'
                                : `${data.resources.total.disk.toLocaleString()} MB`}
                        </p>
                        <p className='mt-2 text-sm text-gray-300'>
                            Available to split now: {data.resources.remaining.memory.toLocaleString()} MB memory · CPU{' '}
                            {data.resources.remaining.cpu < 0
                                ? 'unlimited'
                                : `${data.resources.remaining.cpu.toLocaleString()}%`}{' '}
                            · Disk{' '}
                            {data.resources.remaining.disk < 0
                                ? 'unlimited'
                                : `${data.resources.remaining.disk.toLocaleString()} MB`}
                        </p>
                        <p className='mt-2 text-sm text-gray-400'>
                            Minimum protected on the parent: {data.resources.reserved.memory.toLocaleString()} MB
                            memory, {data.resources.reserved.cpu.toLocaleString()}% CPU, and{' '}
                            {data.resources.reserved.disk.toLocaleString()} MB disk. Disk already used by the parent
                            is included in the available total when enabled. Each child receives a free allocation on
                            the same node and eggs selected by the panel owner.
                        </p>
                        <p className='mt-2 text-sm text-gray-300'>
                            Available features: {data.resources.remaining.feature_limits.databases < 0
                                ? 'unlimited databases'
                                : `${data.resources.remaining.feature_limits.databases} databases`}
                            {' · '}
                            {data.resources.remaining.feature_limits.allocations < 0
                                ? 'unlimited allocations'
                                : `${data.resources.remaining.feature_limits.allocations} allocations`}
                            {' · '}
                            {data.resources.remaining.feature_limits.backups < 0
                                ? 'unlimited backups'
                                : `${data.resources.remaining.feature_limits.backups} backups`}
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
                                Description
                                <input
                                    className={fieldClass}
                                    value={description}
                                    onChange={(event) => setDescription(event.target.value)}
                                    maxLength={1000}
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
                                        min={data.resources.reserved.memory}
                                        max={Math.max(data.resources.reserved.memory, data.resources.remaining.memory)}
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
                                        min={data.resources.remaining.cpu < 0 ? 0 : data.resources.reserved.cpu}
                                        max={data.resources.remaining.cpu < 0 ? undefined : data.resources.remaining.cpu}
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
                                        min={data.resources.remaining.disk < 0 ? 0 : data.resources.reserved.disk}
                                        max={data.resources.remaining.disk < 0 ? undefined : data.resources.remaining.disk}
                                        value={disk}
                                        onChange={(event) => setDisk(Number(event.target.value))}
                                        required
                                    />
                                </label>
                            </div>
                            <div className='grid gap-4 md:grid-cols-3'>
                                {(['databases', 'allocations', 'backups'] as const).map((feature) => (
                                    <label key={feature} className='block text-sm text-gray-200'>
                                        {feature[0].toUpperCase() + feature.slice(1)}
                                        <input
                                            className={fieldClass}
                                            type='number'
                                            min={feature === 'allocations' ? 1 : 0}
                                            max={
                                                data.resources.remaining.feature_limits[feature] < 0
                                                    ? undefined
                                                    : data.resources.remaining.feature_limits[feature]
                                            }
                                            value={featureLimits[feature]}
                                            onChange={(event) =>
                                                setFeatureLimits((current) => ({
                                                    ...current,
                                                    [feature]: Number(event.target.value),
                                                }))
                                            }
                                            required
                                        />
                                    </label>
                                ))}
                            </div>
                            <label className='flex items-center gap-3 text-sm text-gray-200'>
                                <input
                                    type='checkbox'
                                    checked={syncSubusers}
                                    onChange={(event) => setSyncSubusers(event.target.checked)}
                                />
                                Copy the parent server’s subusers and permissions
                            </label>
                            {!hasResourcePool ? (
                                <p className='text-sm text-yellow-200'>
                                    The parent does not have enough resources available after protected minimums.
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
                                            · {child.cpu === 0 ? 'Unlimited' : `${child.cpu.toLocaleString()}% CPU`} ·{' '}
                                            {child.disk === 0 ? 'Unlimited disk' : `${child.disk.toLocaleString()} MB disk`}
                                            {' · '}
                                            {child.database_limit} databases · {child.allocation_limit} allocations ·{' '}
                                            {child.backup_limit} backups
                                        </p>
                                    </div>
                                    {data.can_manage && (
                                        <div className='flex flex-wrap gap-2'>
                                            <Button
                                                type='button'
                                                disabled={working}
                                                onClick={() =>
                                                    editingChild?.id === child.id
                                                        ? setEditingChild(null)
                                                        : startEditing(child)
                                                }
                                            >
                                                {editingChild?.id === child.id ? 'Close editor' : 'Edit'}
                                            </Button>
                                            <Button
                                                type='button'
                                                disabled={working}
                                                onClick={() => void syncChildUsers(child)}
                                            >
                                                Sync users
                                            </Button>
                                            <Button.Danger
                                                type='button'
                                                disabled={working || child.uuid === uuid}
                                                onClick={() => void remove(child.id, child.name)}
                                            >
                                                <TrashIcon className='h-4 w-4' />
                                                {child.uuid === uuid ? 'Open parent to delete' : 'Delete child'}
                                            </Button.Danger>
                                        </div>
                                    )}
                                    {editingChild?.id === child.id && (
                                        <form
                                            onSubmit={(event) => void saveEdit(event)}
                                            className='basis-full space-y-4 border-t border-gray-500 pt-4'
                                        >
                                            <div className='grid gap-4 md:grid-cols-2'>
                                                <label className='block text-sm text-gray-200'>
                                                    Server name
                                                    <input
                                                        className={fieldClass}
                                                        value={editName}
                                                        onChange={(event) => setEditName(event.target.value)}
                                                        maxLength={191}
                                                        required
                                                    />
                                                </label>
                                                <label className='block text-sm text-gray-200'>
                                                    Description
                                                    <input
                                                        className={fieldClass}
                                                        value={editDescription}
                                                        onChange={(event) => setEditDescription(event.target.value)}
                                                        maxLength={1000}
                                                    />
                                                </label>
                                            </div>
                                            <div className='grid gap-4 md:grid-cols-3'>
                                                <label className='block text-sm text-gray-200'>
                                                    Memory (MB)
                                                    <input
                                                        className={fieldClass}
                                                        type='number'
                                                        min={data.resources.reserved.memory}
                                                        max={data.resources.remaining.memory + child.memory}
                                                        value={editMemory}
                                                        onChange={(event) => setEditMemory(Number(event.target.value))}
                                                        required
                                                    />
                                                </label>
                                                <label className='block text-sm text-gray-200'>
                                                    CPU (%; zero means unlimited)
                                                    <input
                                                        className={fieldClass}
                                                        type='number'
                                                        min={data.resources.remaining.cpu < 0 ? 0 : data.resources.reserved.cpu}
                                                        max={
                                                            data.resources.remaining.cpu < 0
                                                                ? undefined
                                                                : data.resources.remaining.cpu + child.cpu
                                                        }
                                                        value={editCpu}
                                                        onChange={(event) => setEditCpu(Number(event.target.value))}
                                                        required
                                                    />
                                                </label>
                                                <label className='block text-sm text-gray-200'>
                                                    Disk (MB; zero means unlimited)
                                                    <input
                                                        className={fieldClass}
                                                        type='number'
                                                        min={data.resources.remaining.disk < 0 ? 0 : data.resources.reserved.disk}
                                                        max={
                                                            data.resources.remaining.disk < 0
                                                                ? undefined
                                                                : data.resources.remaining.disk + child.disk
                                                        }
                                                        value={editDisk}
                                                        onChange={(event) => setEditDisk(Number(event.target.value))}
                                                        required
                                                    />
                                                </label>
                                            </div>
                                            <div className='grid gap-4 md:grid-cols-3'>
                                                {([
                                                    ['databases', 'database_limit'],
                                                    ['allocations', 'allocation_limit'],
                                                    ['backups', 'backup_limit'],
                                                ] as const).map(([feature, limitField]) => (
                                                    <label key={feature} className='block text-sm text-gray-200'>
                                                        {feature[0].toUpperCase() + feature.slice(1)}
                                                        <input
                                                            className={fieldClass}
                                                            type='number'
                                                            min={feature === 'allocations' ? 1 : 0}
                                                            max={
                                                                data.resources.remaining.feature_limits[feature] < 0
                                                                    ? undefined
                                                                    : data.resources.remaining.feature_limits[feature] +
                                                                      child[limitField]
                                                            }
                                                            value={editFeatureLimits[feature]}
                                                            onChange={(event) =>
                                                                setEditFeatureLimits((current) => ({
                                                                    ...current,
                                                                    [feature]: Number(event.target.value),
                                                                }))
                                                            }
                                                            required
                                                        />
                                                    </label>
                                                ))}
                                            </div>
                                            <div className='flex justify-end gap-2'>
                                                <Button type='button' disabled={working} onClick={() => setEditingChild(null)}>
                                                    Cancel
                                                </Button>
                                                <Button type='submit' disabled={working || !editName.trim()}>
                                                    {working ? 'Saving...' : 'Save changes'}
                                                </Button>
                                            </div>
                                        </form>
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
