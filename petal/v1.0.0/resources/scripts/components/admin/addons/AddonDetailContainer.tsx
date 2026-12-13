import React, { useEffect, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/outline';
import EditorWrapper from '../elements/EditorWrapper';
import Spinner from '@/components/elements/Spinner';
import Switch from '@/components/elements/Switch';
import { Button } from '@/components/elements/button';
import NestSelector from '@/components/admin/link/NestSelector';
import { AdminAddon, getAdminAddon, updateAdminAddon } from '@/api/admin/Addons';
import { httpErrorToHuman } from '@/api/http';

export default function AddonDetailContainer() {
    const { addon: addonId } = useParams<{ addon: string }>();
    const history = useHistory();
    const [addon, setAddon] = useState<AdminAddon | null>(null);
    const [enabled, setEnabled] = useState(true);
    const [eggIds, setEggIds] = useState<number[]>([]);
    const [nestIds, setNestIds] = useState<number[]>([]);
    const [sidebarName, setSidebarName] = useState('');
    const [sidebarIcon, setSidebarIcon] = useState('PuzzleIcon');
    const [maxSplits, setMaxSplits] = useState(4);
    const [reservedCpu, setReservedCpu] = useState(10);
    const [reservedMemory, setReservedMemory] = useState(128);
    const [reservedDisk, setReservedDisk] = useState(256);
    const [includeDiskUsage, setIncludeDiskUsage] = useState(true);
    const [displayReservedLimits, setDisplayReservedLimits] = useState(true);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        getAdminAddon(addonId)
            .then((value) => {
                setAddon(value);
                setEnabled(value.enabled);
                setEggIds(value.egg_ids);
                setNestIds(value.nest_ids);
                setSidebarName(typeof value.settings.sidebar_name === 'string' ? value.settings.sidebar_name : '');
                setSidebarIcon(
                    typeof value.settings.sidebar_icon === 'string' ? value.settings.sidebar_icon : 'PuzzleIcon'
                );
                setMaxSplits(
                    typeof value.settings.max_splits === 'number' ? value.settings.max_splits : 4
                );
                setReservedCpu(
                    typeof value.settings.reserved_cpu === 'number' ? value.settings.reserved_cpu : 10
                );
                setReservedMemory(
                    typeof value.settings.reserved_memory === 'number' ? value.settings.reserved_memory : 128
                );
                setReservedDisk(
                    typeof value.settings.reserved_disk === 'number' ? value.settings.reserved_disk : 256
                );
                setIncludeDiskUsage(value.settings.include_disk_usage !== false);
                setDisplayReservedLimits(value.settings.display_reserved_limits !== false);
            })
            .catch((reason) => setError(httpErrorToHuman(reason)))
            .finally(() => setLoading(false));
    }, [addonId]);

    const save = async () => {
        if (!addon) return;
        setSaving(true);
        setError('');
        setSaved(false);
        try {
            const value = await updateAdminAddon(addon.id, {
                enabled,
                egg_ids: eggIds,
                nest_ids: nestIds,
                settings: {
                    ...addon.settings,
                    sidebar_name: sidebarName,
                    sidebar_icon: sidebarIcon,
                    ...(addon.id === 'server-splitter'
                        ? {
                              max_splits: maxSplits,
                              reserved_cpu: reservedCpu,
                              reserved_memory: reservedMemory,
                              reserved_disk: reservedDisk,
                              include_disk_usage: includeDiskUsage,
                              display_reserved_limits: displayReservedLimits,
                          }
                        : {}),
                },
            });
            setAddon(value);
            setSaved(true);
        } catch (reason) {
            setError(httpErrorToHuman(reason));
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
                    {saved && (
                        <div className='rounded-box border border-green-500/40 bg-green-900/20 p-4 text-sm text-green-100'>
                            Addon settings saved.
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

                    <div className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                        <h3 className='text-lg font-semibold text-gray-50'>Server sidebar</h3>
                        <p className='mt-1 mb-4 text-sm text-gray-300'>
                            Customize this addon’s label and icon in the server sidebar. Leave the label blank to use
                            the default name.
                        </p>
                        <label className='mb-4 block text-sm text-gray-200'>
                            Sidebar name
                            <input
                                className='mt-2 w-full rounded-component border border-gray-500 bg-gray-800 px-3 py-2 text-gray-50'
                                value={sidebarName}
                                onChange={(event) => setSidebarName(event.target.value)}
                                maxLength={40}
                            />
                        </label>
                        <label className='block text-sm text-gray-200'>
                            Sidebar icon
                            <select
                                className='mt-2 w-full rounded-component border border-gray-500 bg-gray-800 px-3 py-2 text-gray-50'
                                value={sidebarIcon}
                                onChange={(event) => setSidebarIcon(event.target.value)}
                            >
                                <option value='PuzzleIcon'>Puzzle</option>
                                <option value='AdjustmentsIcon'>Adjustments</option>
                                <option value='CubeIcon'>Cube</option>
                                <option value='DownloadIcon'>Download</option>
                                <option value='TerminalIcon'>Terminal</option>
                                <option value='CogIcon'>Settings</option>
                                <option value='GlobeIcon'>Globe</option>
                                <option value='ServerIcon'>Server</option>
                                <option value='DatabaseIcon'>Database</option>
                                <option value='CodeIcon'>Code</option>
                                <option value='ShieldCheckIcon'>Shield</option>
                                <option value='PhotographIcon'>Image</option>
                                <option value='CloudDownloadIcon'>Cloud download</option>
                                <option value='LightningBoltIcon'>Lightning</option>
                            </select>
                        </label>
                    </div>

                    {addon.id === 'server-splitter' && (
                        <div className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                            <h3 className='text-lg font-semibold text-gray-50'>Split limits</h3>
                            <p className='mt-1 mb-4 text-sm text-gray-300'>
                                Default maximum number of child servers per parent server. Set to zero to disable
                                splitting for every server.
                            </p>
                            <label className='block text-sm text-gray-200'>
                                Default maximum splits
                                <input
                                    type='number'
                                    min={0}
                                    max={20}
                                    className='mt-2 w-full rounded-component border border-gray-500 bg-gray-800 px-3 py-2 text-gray-50'
                                    value={maxSplits}
                                    onChange={(event) => setMaxSplits(Math.max(0, Math.min(20, Number(event.target.value))))}
                                />
                            </label>
                            <div className='mt-5 grid gap-4 md:grid-cols-3'>
                                <label className='block text-sm text-gray-200'>
                                    Minimum CPU per split (%)
                                    <input
                                        type='number'
                                        min={1}
                                        max={100000}
                                        className='mt-2 w-full rounded-component border border-gray-500 bg-gray-800 px-3 py-2 text-gray-50'
                                        value={reservedCpu}
                                        onChange={(event) => setReservedCpu(Math.max(1, Number(event.target.value)))}
                                    />
                                </label>
                                <label className='block text-sm text-gray-200'>
                                    Minimum memory per split (MiB)
                                    <input
                                        type='number'
                                        min={1}
                                        className='mt-2 w-full rounded-component border border-gray-500 bg-gray-800 px-3 py-2 text-gray-50'
                                        value={reservedMemory}
                                        onChange={(event) => setReservedMemory(Math.max(1, Number(event.target.value)))}
                                    />
                                </label>
                                <label className='block text-sm text-gray-200'>
                                    Minimum disk per split (MiB)
                                    <input
                                        type='number'
                                        min={1}
                                        className='mt-2 w-full rounded-component border border-gray-500 bg-gray-800 px-3 py-2 text-gray-50'
                                        value={reservedDisk}
                                        onChange={(event) => setReservedDisk(Math.max(1, Number(event.target.value)))}
                                    />
                                </label>
                            </div>
                            <div className='mt-5 space-y-4'>
                                <Switch
                                    name='splitter-disk-usage'
                                    label='Include current disk usage'
                                    description='Subtract disk already used by the parent before offering it to child servers.'
                                    checked={includeDiskUsage}
                                    onChange={(event) => setIncludeDiskUsage(event.target.checked)}
                                />
                                <Switch
                                    name='splitter-display-reserved'
                                    label='Display reserved resources as assigned'
                                    description='Include the protected minimums in the dashboard’s assigned resource totals.'
                                    checked={displayReservedLimits}
                                    onChange={(event) => setDisplayReservedLimits(event.target.checked)}
                                />
                            </div>
                        </div>
                    )}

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
