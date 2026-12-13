import React, { useEffect, useMemo, useState } from 'react';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { Button } from '@/components/elements/button';
import { CubeIcon, DownloadIcon, SearchIcon } from '@heroicons/react/outline';
import { ServerContext } from '@/state/server';
import {
    getMinecraftBuilds,
    getMinecraftSoftware,
    getMinecraftVersions,
    MinecraftBuild,
    MinecraftSoftware,
} from '@/api/server/addons';
import { getServerAddon } from '@/api/server/addons';
import pullFile from '@/api/server/files/pullFile';
import useFlash from '@/plugins/useFlash';
import { httpErrorToHuman } from '@/api/http';

const inputClass =
    'w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50 placeholder-gray-300 focus:border-petal focus:outline-none';

export default function MinecraftVersionChangerContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [available, setAvailable] = useState<boolean | null>(null);
    const [software, setSoftware] = useState<MinecraftSoftware[]>([]);
    const [versions, setVersions] = useState<string[]>([]);
    const [builds, setBuilds] = useState<MinecraftBuild[]>([]);
    const [jarFilename, setJarFilename] = useState('server.jar');
    const [softwareWarning, setSoftwareWarning] = useState('');
    const [selectedSoftware, setSelectedSoftware] = useState('');
    const [selectedVersion, setSelectedVersion] = useState('');
    const [filter, setFilter] = useState('');
    const [loadingSoftware, setLoadingSoftware] = useState(true);
    const [loadingVersions, setLoadingVersions] = useState(false);
    const [loadingBuilds, setLoadingBuilds] = useState(false);
    const [installing, setInstalling] = useState<string | null>(null);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        Promise.all([getServerAddon(uuid, 'minecraft-version-changer'), getMinecraftSoftware(uuid)])
            .then(([, result]) => {
                if (!active) return;
                setSoftware(result.software);
                setJarFilename(result.jarFilename);
                setSoftwareWarning(result.warning || '');
                setSelectedSoftware(result.software.find((item) => item.id === 'paper')?.id || result.software[0]?.id || '');
                setAvailable(true);
            })
            .catch((reason) => {
                if (active) {
                    setAvailable(false);
                    setError(httpErrorToHuman(reason));
                }
            })
            .finally(() => {
                if (active) setLoadingSoftware(false);
            });

        return () => {
            active = false;
        };
    }, [uuid]);

    useEffect(() => {
        if (!selectedSoftware || available !== true) return;
        let active = true;
        setLoadingVersions(true);
        setError('');
        setVersions([]);
        setBuilds([]);
        setSelectedVersion('');
        getMinecraftVersions(uuid, selectedSoftware)
            .then((items) => {
                if (!active) return;
                setVersions(items);
                setSelectedVersion(items[0] || '');
            })
            .catch((reason) => {
                if (active) setError(httpErrorToHuman(reason));
            })
            .finally(() => {
                if (active) setLoadingVersions(false);
            });

        return () => {
            active = false;
        };
    }, [uuid, available, selectedSoftware]);

    useEffect(() => {
        if (!selectedSoftware || !selectedVersion || available !== true) return;
        let active = true;
        setLoadingBuilds(true);
        setError('');
        setBuilds([]);
        getMinecraftBuilds(uuid, selectedSoftware, selectedVersion)
            .then((items) => {
                if (active) setBuilds(items);
            })
            .catch((reason) => {
                if (active) setError(httpErrorToHuman(reason));
            })
            .finally(() => {
                if (active) setLoadingBuilds(false);
            });

        return () => {
            active = false;
        };
    }, [uuid, available, selectedSoftware, selectedVersion]);

    const visibleSoftware = useMemo(
        () => software.filter((item) => item.name.toLowerCase().includes(filter.trim().toLowerCase())),
        [filter, software]
    );

    const install = async (build: MinecraftBuild) => {
        if (!/^[A-Za-z0-9._-]{1,128}\.jar$/i.test(jarFilename)) {
            addError({ key: 'server-addons', message: 'The egg does not define a safe server JAR filename.' });
            return;
        }
        let url: string;
        if (selectedSoftware.startsWith('mcjars-')) {
            try {
                const download = new URL(build.download_url || '');
                if (
                    download.protocol !== 'https:' ||
                    (download.hostname !== 'mcjars.app' && !download.hostname.endsWith('.mcjars.app'))
                ) {
                    throw new Error('The selected build does not have a verified MCJars JAR URL.');
                }
                url = download.toString();
            } catch (reason) {
                addError({
                    key: 'server-addons',
                    message: reason instanceof Error ? reason.message : 'The selected build has an invalid download URL.',
                });
                return;
            }
        } else {
            url = `https://api.papermc.io/v2/projects/${encodeURIComponent(selectedSoftware)}/versions/${encodeURIComponent(selectedVersion)}/builds/${build.build}/downloads/${encodeURIComponent(build.filename)}`;
        }
        if (
            !window.confirm(
                `Replace ${jarFilename} with ${build.filename} (${selectedSoftware} ${selectedVersion}, build ${build.build})? Stop the server before installing. The server.properties file, worlds, and other data are not changed.`
            )
        ) {
            return;
        }

        setInstalling(String(build.build));
        try {
            await pullFile(uuid, url, '/', jarFilename);
            addFlash({
                key: 'server-addons',
                type: 'success',
                message: `${selectedSoftware} ${selectedVersion} build ${build.build} was downloaded as ${jarFilename}. Start the server to apply it.`,
            });
        } catch (reason) {
            addError({ key: 'server-addons', message: httpErrorToHuman(reason) });
        } finally {
            setInstalling(null);
        }
    };

    if (loadingSoftware) return <Spinner centered />;

    return (
        <ServerContentBlock title='Minecraft Version Changer' icon={CubeIcon} showFlashKey='server-addons'>
            {available !== true ? (
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    {error || 'This addon is disabled or incompatible with this server.'}
                </div>
            ) : (
                <div className='space-y-5 p-6'>
                    <div className='rounded-box border border-petal/50 bg-gray-700 p-5'>
                        <div className='flex items-center gap-3'>
                            <CubeIcon className='h-7 w-7 text-petal' />
                            <div>
                                <h2 className='font-semibold text-gray-50'>Install a server build</h2>
                                <p className='text-sm text-gray-300'>
                                    Select software, a Minecraft version, and an available build from PaperMC or
                                    MCJars.
                                </p>
                            </div>
                        </div>
                        <p className='mt-4 text-sm text-gray-300'>
                            Install target: <code>{jarFilename}</code>. Stop the server first. Existing worlds and
                            configuration files are left untouched; the target JAR is replaced.
                        </p>
                    </div>

                    {softwareWarning && (
                        <div className='rounded-box border border-yellow-500/40 bg-yellow-900/20 p-3 text-sm text-yellow-100'>
                            {softwareWarning}
                        </div>
                    )}

                    <label className='relative block'>
                        <SearchIcon className='absolute left-3 top-3 h-4 w-4 text-gray-400' />
                        <input
                            className={`${inputClass} pl-10`}
                            value={filter}
                            onChange={(event) => setFilter(event.target.value)}
                            placeholder='Filter available software'
                            maxLength={60}
                        />
                    </label>

                    {software.length === 0 ? (
                        <div className='rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                            No server software is currently listed by the software source.
                        </div>
                    ) : (
                        <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                            {visibleSoftware.map((item) => (
                                <button
                                    key={item.id}
                                    type='button'
                                    onClick={() => setSelectedSoftware(item.id)}
                                    className={`flex items-center justify-between rounded-box border p-4 text-left transition ${
                                        selectedSoftware === item.id
                                            ? 'border-petal bg-gray-600'
                                            : 'border-gray-500 bg-gray-700 hover:border-petal'
                                    }`}
                                >
                                    <span className='font-semibold text-gray-50'>{item.name}</span>
                                    <span className='text-xs uppercase text-gray-400'>{item.id}</span>
                                </button>
                            ))}
                        </div>
                    )}

                    <div className='grid gap-4 md:grid-cols-[minmax(0,240px)_1fr]'>
                        <label className='block text-sm text-gray-200'>
                            Minecraft version
                            <select
                                className={`${inputClass} mt-2`}
                                value={selectedVersion}
                                onChange={(event) => setSelectedVersion(event.target.value)}
                                disabled={loadingVersions || versions.length === 0}
                            >
                                {loadingVersions ? (
                                    <option>Loading versions...</option>
                                ) : versions.length === 0 ? (
                                    <option value=''>No versions available</option>
                                ) : (
                                    versions.map((version) => (
                                        <option key={version} value={version}>
                                            {version}
                                        </option>
                                    ))
                                )}
                            </select>
                        </label>

                        <section>
                            <h3 className='mb-2 text-sm font-semibold uppercase tracking-wide text-gray-300'>
                                Available builds
                            </h3>
                            {error && (
                                <div className='mb-3 rounded-box border border-red-500/40 bg-red-900/20 p-3 text-sm text-red-100'>
                                    {error}
                                </div>
                            )}
                            {loadingBuilds || loadingVersions ? (
                                <Spinner centered />
                            ) : builds.length === 0 ? (
                                <div className='rounded-box border border-dashed border-gray-500 p-6 text-sm text-gray-300'>
                                    {selectedSoftware.startsWith('mcjars-')
                                        ? 'No downloadable JAR builds are available for this software and version.'
                                        : 'Choose software and a version with published builds.'}
                                </div>
                            ) : (
                                <div className='space-y-2'>
                                    {builds.map((build) => (
                                        <div
                                            key={build.build}
                                            className='flex flex-wrap items-center justify-between gap-3 rounded-box border border-gray-500 bg-gray-700 p-4'
                                        >
                                            <div>
                                                <div className='font-medium text-gray-50'>
                                                    Build #{build.build}
                                                    {build.promoted && (
                                                        <span className='ml-2 rounded-full bg-green-500/10 px-2 py-1 text-xs text-green-300'>
                                                            Recommended
                                                        </span>
                                                    )}
                                                </div>
                                                <div className='text-xs text-gray-400'>
                                                    {build.channel}
                                                    {build.time ? ` · ${new Date(build.time).toLocaleString()}` : ''}
                                                </div>
                                                <div className='text-xs text-gray-500'>{build.filename}</div>
                                            </div>
                                            <Button
                                                onClick={() => void install(build)}
                                                disabled={installing !== null}
                                            >
                                                <DownloadIcon className='h-4 w-4' />
                                                {installing === String(build.build) ? 'Installing...' : 'Install build'}
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </div>
                </div>
            )}
        </ServerContentBlock>
    );
}
