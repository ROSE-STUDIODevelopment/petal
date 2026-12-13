import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { ChipIcon, PlusIcon, PuzzleIcon, ServerIcon, TrashIcon } from '@heroicons/react/outline';
import { Link } from 'react-router-dom';
import { Button } from '@/components/elements/button';
import Spinner from '@/components/elements/Spinner';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import { Dialog } from '@/components/elements/dialog';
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

type ResourceUnit = 'cpu' | 'memory' | 'disk';

export default function ServerSplitterContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [data, setData] = useState<ServerSplitterData | null>(null);
    const [loading, setLoading] = useState(true);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState('');
    const [createOpen, setCreateOpen] = useState(false);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [eggId, setEggId] = useState<number | ''>('');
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
                databases: available.feature_limits.databases < 0 ? 0 : Math.floor(available.feature_limits.databases / 2),
                allocations: available.feature_limits.allocations < 0
                    ? 1
                    : Math.max(1, Math.floor(available.feature_limits.allocations / 2)),
                backups: available.feature_limits.backups < 0 ? 0 : Math.floor(available.feature_limits.backups / 2),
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
            });
            setName('');
            setDescription('');
            setCreateOpen(false);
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

    const remove = async (child: ServerSplitChild) => {
        if (!window.confirm(`Permanently delete child server "${child.name}" and return its allocated resources?`)) {
            return;
        }

        setWorking(true);
        setError('');
        try {
            await deleteServerSplit(uuid, child.id);
            await refresh();
            addFlash({ key: 'server-splitter', type: 'success', message: `${child.name} was deleted.` });
        } catch (reason) {
            const message = httpErrorToHuman(reason);
            setError(message);
            addError({ key: 'server-splitter', message });
        } finally {
            setWorking(false);
        }
    };

    if (loading) return <Spinner centered />;
    if (!data) {
        return (
            <ServerContentBlock title='Server Splitter' icon={PuzzleIcon} showFlashKey='server-splitter'>
                <div className='m-6 rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                    {error || 'Unable to load server split settings.'}
                </div>
            </ServerContentBlock>
        );
    }

    const childAssigned = data.children.reduce(
        (total, child) => ({
            cpu: total.cpu === -1 || child.cpu === 0 ? -1 : total.cpu + child.cpu,
            memory: total.memory + child.memory,
            disk: total.disk === -1 || child.disk === 0 ? -1 : total.disk + child.disk,
        }),
        { cpu: 0, memory: 0, disk: 0 }
    );
    const formatMemory = (value: number) =>
        value >= 1024 ? `${(value / 1024).toFixed(value % 1024 === 0 ? 0 : 1)} GiB` : `${value} MiB`;
    const formatLimit = (value: number, unit: ResourceUnit) => {
        if (value < 0) return 'Unlimited';
        return unit === 'cpu' ? `${value.toLocaleString()}%` : formatMemory(value);
    };
    const formatDisk = (value: number) => {
        if (value <= 0) return 'Unlimited';
        return value >= 1024 ? `${(value / 1024).toFixed(value % 1024 === 0 ? 0 : 1)} GiB` : `${value} MiB`;
    };
    const address = (allocation: { ip: string; port: number } | null) =>
        allocation ? `${allocation.ip}:${allocation.port}` : 'No allocation';
    const available = data.resources.remaining;
    const reserved = data.resources.reserved;
    const hasResourcePool =
        available.memory >= reserved.memory &&
        (available.cpu < 0 || available.cpu >= reserved.cpu) &&
        (available.disk < 0 || available.disk >= reserved.disk);
    const resourceSelectionValid =
        hasResourcePool &&
        memory >= reserved.memory &&
        memory <= available.memory &&
        cpu >= (available.cpu < 0 ? 0 : reserved.cpu) &&
        (available.cpu < 0 || cpu <= available.cpu) &&
        disk >= (available.disk < 0 ? 0 : reserved.disk) &&
        (available.disk < 0 || disk <= available.disk) &&
        featureLimits.allocations >= 1 &&
        (available.feature_limits.databases < 0 || featureLimits.databases <= available.feature_limits.databases) &&
        (available.feature_limits.allocations < 0 || featureLimits.allocations <= available.feature_limits.allocations) &&
        (available.feature_limits.backups < 0 || featureLimits.backups <= available.feature_limits.backups);

    return (
        <ServerContentBlock title='Server Splitter' icon={PuzzleIcon} showFlashKey='server-splitter'>
            <div className='space-y-5 p-4 md:p-6'>
                {error && (
                    <div className='rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                        {error}
                    </div>
                )}

                <div className='grid gap-3 md:grid-cols-3'>
                    {([
                        ['Assigned CPU', childAssigned.cpu, data.resources.total.cpu, 'cpu'],
                        ['Assigned Memory', childAssigned.memory, data.resources.total.memory, 'memory'],
                        ['Assigned Disk', childAssigned.disk, data.resources.total.disk, 'disk'],
                    ] as const).map(([title, assigned, capacity, unit]) => (
                        <div
                            key={title}
                            className='flex items-center gap-4 rounded-box border-l-4 border-gray-500 bg-gray-700 p-4'
                        >
                            {unit === 'cpu' ? (
                                <ChipIcon className='h-10 w-10 shrink-0 text-gray-200' />
                            ) : (
                                <ServerIcon className='h-10 w-10 shrink-0 text-gray-200' />
                            )}
                            <div>
                                <div className='text-sm text-gray-200'>{title}</div>
                                <div className='text-sm text-gray-300'>
                                    {formatLimit(assigned, unit)} / {formatLimit(capacity, unit)}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                <ServerTile
                    name={data.parent.name}
                    description={data.parent.description}
                    address={address(data.parent.allocation)}
                    memory={data.limits.memory}
                    cpu={data.limits.cpu}
                    disk={data.limits.disk}
                    formatMemory={formatMemory}
                    formatDisk={formatDisk}
                    isParent
                />

                <div className='flex items-center gap-3 text-xs text-gray-400'>
                    <span className='h-px flex-1 bg-gray-600' />
                    <span>Splits</span>
                    <span className='h-px flex-1 bg-gray-600' />
                </div>

                <div className='grid gap-2 sm:grid-cols-2'>
                    {data.children.map((child) => (
                        <div key={child.id} className='relative'>
                            <Link to={`/server/${child.identifier}`} className='block'>
                                <ServerTile
                                    name={child.name}
                                    description={child.description}
                                    address={address(child.allocation)}
                                    memory={child.memory}
                                    cpu={child.cpu}
                                    disk={child.disk}
                                    formatMemory={formatMemory}
                                    formatDisk={formatDisk}
                                />
                            </Link>
                            {data.can_manage && (
                                <div className='absolute right-2 top-2 flex gap-1'>
                                    <Button type='button' size={Button.Sizes.Small} onClick={() => startEditing(child)} disabled={working}>
                                        Edit
                                    </Button>
                                    <Button type='button' size={Button.Sizes.Small} onClick={() => void syncChildUsers(child)} disabled={working}>
                                        Sync
                                    </Button>
                                    <Button.Danger type='button' size={Button.Sizes.Small} onClick={() => void remove(child)} disabled={working}>
                                        <TrashIcon className='h-4 w-4' />
                                    </Button.Danger>
                                </div>
                            )}
                        </div>
                    ))}
                    {data.can_manage && data.max_splits > data.split_count && data.max_splits > 0 && (
                        <button
                            type='button'
                            className='flex min-h-[72px] items-center justify-center rounded-box border-l-4 border-gray-500 bg-gray-700 text-gray-200 transition-colors hover:bg-gray-600 disabled:cursor-not-allowed disabled:opacity-50'
                            onClick={() => setCreateOpen(true)}
                            disabled={data.child_eggs.length === 0}
                            aria-label='Create a child server'
                        >
                            <PlusIcon className='h-6 w-6' />
                        </button>
                    )}
                </div>

                <p className='text-xs text-gray-400'>
                    {data.split_count} of {data.max_splits} splits have been created on this server.
                    {data.pending_count > 0 && ` ${data.pending_count} are still provisioning.`}
                </p>
                {data.max_splits === 0 && <p className='text-sm text-gray-300'>Server splitting is disabled by the panel owner.</p>}
                {data.child_eggs.length === 0 && <p className='text-sm text-gray-300'>No child-server eggs are enabled for this egg.</p>}

                <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title='Create new split' extraWidth>
                    <form id='split-create-form' onSubmit={(event) => void submit(event)} className='space-y-4'>
                        <div className='rounded-component border-l-4 border-yellow-400 bg-yellow-900/30 p-3 text-sm text-yellow-100'>
                            Creating this split will restart the parent server. Startup settings are taken from the selected egg and cannot be changed here.
                        </div>
                        {error && <div className='rounded-component border border-red-500/40 bg-red-900/20 p-3 text-sm text-red-100'>{error}</div>}
                        <div className='grid gap-4 sm:grid-cols-2'>
                            <TextField label='Name' value={name} onChange={setName} maxLength={191} required />
                            <TextField label='Description' value={description} onChange={setDescription} maxLength={1000} />
                            <LimitField
                                label={`CPU limit (${formatLimit(available.cpu, 'cpu')} max, ${formatLimit(reserved.cpu, 'cpu')} min)`}
                                value={cpu}
                                min={available.cpu < 0 ? 0 : reserved.cpu}
                                max={available.cpu < 0 ? undefined : available.cpu}
                                unit='cpu'
                                onChange={setCpu}
                            />
                            <LimitField
                                label={`Memory limit (${formatMemory(available.memory)} max, ${formatMemory(reserved.memory)} min)`}
                                value={memory}
                                min={reserved.memory}
                                max={available.memory}
                                unit='memory'
                                onChange={setMemory}
                            />
                            <LimitField
                                label={`Disk limit (${formatDisk(available.disk)} max, ${formatDisk(reserved.disk)} min)`}
                                value={disk}
                                min={available.disk < 0 ? 0 : reserved.disk}
                                max={available.disk < 0 ? undefined : available.disk}
                                unit='disk'
                                onChange={setDisk}
                            />
                            {(['databases', 'allocations', 'backups'] as const).map((feature) => (
                                <label key={feature} className='block text-[11px] uppercase tracking-wide text-gray-300'>
                                    {feature} (max {available.feature_limits[feature] < 0 ? 'Unlimited' : available.feature_limits[feature]})
                                    <input
                                        className={fieldClass}
                                        type='number'
                                        min={feature === 'allocations' ? 1 : 0}
                                        max={available.feature_limits[feature] < 0 ? undefined : available.feature_limits[feature]}
                                        value={featureLimits[feature]}
                                        onChange={(event) => setFeatureLimits((current) => ({ ...current, [feature]: Number(event.target.value) }))}
                                    />
                                </label>
                            ))}
                        </div>
                        <label className='block text-[11px] uppercase tracking-wide text-gray-300'>
                            Egg
                            <select className={fieldClass} value={eggId} onChange={(event) => setEggId(Number(event.target.value))} required>
                                {data.child_eggs.map((egg) => <option key={egg.id} value={egg.id}>{egg.name}</option>)}
                            </select>
                        </label>
                        <label className='flex items-center gap-3 rounded-box border border-gray-500 bg-gray-700 p-4 text-sm text-gray-200'>
                            <input type='checkbox' checked={syncSubusers} onChange={(event) => setSyncSubusers(event.target.checked)} />
                            Sync subusers from the parent server
                        </label>
                        <Dialog.Footer>
                            <Button.Text type='button' disabled={working} onClick={() => setCreateOpen(false)}>Cancel</Button.Text>
                            <Button type='submit' form='split-create-form' disabled={working || !name.trim() || !resourceSelectionValid || data.child_eggs.length === 0}>
                                {working ? 'Creating...' : 'Split server'}
                            </Button>
                        </Dialog.Footer>
                    </form>
                </Dialog>

                <Dialog
                    open={editingChild !== null}
                    onClose={() => setEditingChild(null)}
                    title={editingChild?.name ?? 'Edit child server'}
                    extraWidth
                >
                    {editingChild && (
                        <form id={`split-edit-form-${editingChild.id}`} onSubmit={(event) => void saveEdit(event)} className='space-y-4'>
                            <div className='rounded-component border-l-4 border-yellow-400 bg-yellow-900/30 p-3 text-sm text-yellow-100'>
                                Updating resource limits will restart the parent and child servers. Startup settings cannot be changed here.
                            </div>
                            {error && <div className='rounded-component border border-red-500/40 bg-red-900/20 p-3 text-sm text-red-100'>{error}</div>}
                            <div className='grid gap-4 sm:grid-cols-2'>
                                <TextField label='Name' value={editName} onChange={setEditName} maxLength={191} required />
                                <TextField label='Description' value={editDescription} onChange={setEditDescription} maxLength={1000} />
                                <LimitField label='Memory limit (MiB)' value={editMemory} min={reserved.memory} max={available.memory + editingChild.memory} unit='memory' onChange={setEditMemory} />
                                <LimitField
                                    label='CPU limit (%)'
                                    value={editCpu}
                                    min={available.cpu < 0 ? 0 : reserved.cpu}
                                    max={available.cpu < 0 ? undefined : available.cpu + editingChild.cpu}
                                    unit='cpu'
                                    onChange={setEditCpu}
                                />
                                <LimitField
                                    label='Disk limit (MiB)'
                                    value={editDisk}
                                    min={available.disk < 0 ? 0 : reserved.disk}
                                    max={available.disk < 0 ? undefined : available.disk + editingChild.disk}
                                    unit='disk'
                                    onChange={setEditDisk}
                                />
                                {([
                                    ['databases', 'database_limit'],
                                    ['allocations', 'allocation_limit'],
                                    ['backups', 'backup_limit'],
                                ] as const).map(([feature, limitField]) => (
                                    <label key={feature} className='block text-[11px] uppercase tracking-wide text-gray-300'>
                                        {feature}
                                        <input
                                            className={fieldClass}
                                            type='number'
                                            min={feature === 'allocations' ? 1 : 0}
                                            max={available.feature_limits[feature] < 0 ? undefined : available.feature_limits[feature] + editingChild[limitField]}
                                            value={editFeatureLimits[feature]}
                                            onChange={(event) => setEditFeatureLimits((current) => ({ ...current, [feature]: Number(event.target.value) }))}
                                            required
                                        />
                                    </label>
                                ))}
                            </div>
                            <Dialog.Footer>
                                <Button.Text type='button' disabled={working} onClick={() => setEditingChild(null)}>Cancel</Button.Text>
                                <Button type='submit' form={`split-edit-form-${editingChild.id}`} disabled={working || !editName.trim()}>{working ? 'Saving...' : 'Save changes'}</Button>
                            </Dialog.Footer>
                        </form>
                    )}
                </Dialog>
            </div>
        </ServerContentBlock>
    );
}

interface TextFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    maxLength: number;
    required?: boolean;
}

const TextField = ({ label, value, onChange, maxLength, required = false }: TextFieldProps) => (
    <label className='block text-[11px] uppercase tracking-wide text-gray-300'>
        {label}
        <input
            className={fieldClass}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            maxLength={maxLength}
            required={required}
        />
    </label>
);

interface LimitFieldProps {
    label: string;
    value: number;
    min: number;
    max?: number;
    unit: ResourceUnit;
    onChange: (value: number) => void;
}

const LimitField = ({ label, value, min, max, unit, onChange }: LimitFieldProps) => (
    <label className='block text-[11px] uppercase tracking-wide text-gray-300'>
        {label}
        <input
            className={fieldClass}
            type='number'
            min={min}
            max={max}
            value={value}
            onChange={(event) => onChange(Number(event.target.value))}
            required
        />
        {unit === 'cpu' && <span className='mt-1 block normal-case text-gray-400'>Percentage</span>}
        {unit === 'memory' && <span className='mt-1 block normal-case text-gray-400'>MiB</span>}
        {unit === 'disk' && <span className='mt-1 block normal-case text-gray-400'>MiB</span>}
    </label>
);

interface ServerTileProps {
    name: string;
    description: string | null;
    address: string;
    memory: number;
    cpu: number;
    disk: number;
    formatMemory: (value: number) => string;
    formatDisk: (value: number) => string;
    isParent?: boolean;
}

const ServerTile = ({
    name,
    description,
    address,
    memory,
    cpu,
    disk,
    formatMemory,
    formatDisk,
    isParent = false,
}: ServerTileProps) => (
    <div className='flex min-h-[72px] items-center gap-3 rounded-box border-l-4 border-gray-500 bg-gray-700 p-3 text-gray-200 transition-colors hover:bg-gray-600'>
        <ServerIcon className='h-9 w-9 shrink-0' />
        <div className='min-w-0'>
            <div className='truncate text-sm font-medium'>{name}{isParent ? ' (Parent)' : ''}</div>
            <div className='truncate text-xs text-gray-300'>
                {address} · {cpu === 0 ? 'Unlimited CPU' : `${cpu}% CPU`} · {formatMemory(memory)} · {formatDisk(disk)}
            </div>
            {description && <div className='truncate text-xs text-gray-400'>{description}</div>}
        </div>
    </div>
);
