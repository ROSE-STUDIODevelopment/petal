import React, { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { GlobeIcon, TrashIcon } from '@heroicons/react/outline';
import { Button } from '@/components/elements/button';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { ServerContext } from '@/state/server';
import {
    getMinecraftWorldFiles,
    getServerAddon,
    MinecraftWorldFile,
    MinecraftWorldProject,
    searchMinecraftWorlds,
} from '@/api/server/addons';
import createDirectory from '@/api/server/files/createDirectory';
import decompressFiles from '@/api/server/files/decompressFiles';
import deleteFiles from '@/api/server/files/deleteFiles';
import getFileContents from '@/api/server/files/getFileContents';
import loadDirectory from '@/api/server/files/loadDirectory';
import pullFile from '@/api/server/files/pullFile';
import saveFileContents from '@/api/server/files/saveFileContents';
import { httpErrorToHuman } from '@/api/http';
import { isAxiosError } from 'axios';

interface InstalledWorld {
    name: string;
    active: boolean;
}

const inputClass =
    'w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50 placeholder-gray-300 focus:border-petal focus:outline-none';
const ignoredDirectories = new Set([
    'backups',
    'cache',
    'config',
    'crash-reports',
    'libraries',
    'logs',
    'mods',
    'plugins',
    'versions',
]);

const isSafeWorldName = (value: string): boolean =>
    value.length > 0 &&
    value.length <= 48 &&
    value !== '.' &&
    value !== '..' &&
    /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/.test(value);

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export default function MinecraftWorldInstallerContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const [available, setAvailable] = useState<boolean | null>(null);
    const [loading, setLoading] = useState(true);
    const [searching, setSearching] = useState(false);
    const [loadingReleases, setLoadingReleases] = useState(false);
    const [installing, setInstalling] = useState(false);
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [projects, setProjects] = useState<MinecraftWorldProject[]>([]);
    const [selectedProject, setSelectedProject] = useState<MinecraftWorldProject | null>(null);
    const [releases, setReleases] = useState<MinecraftWorldFile[]>([]);
    const [selectedRelease, setSelectedRelease] = useState<MinecraftWorldFile | null>(null);
    const [worldName, setWorldName] = useState('');
    const [worlds, setWorlds] = useState<InstalledWorld[]>([]);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const searchRequestRef = useRef(0);
    const installedRequestRef = useRef(0);

    const search = useCallback(async (term: string, nextPage = 1) => {
        const requestId = ++searchRequestRef.current;
        setSearching(true);
        setError('');
        try {
            const result = await searchMinecraftWorlds(uuid, term, nextPage);
            if (requestId !== searchRequestRef.current) return;
            setProjects(result.projects);
            setPage(result.pagination.page);
            setTotal(result.pagination.total);
        } catch (reason) {
            if (requestId === searchRequestRef.current) {
                setProjects([]);
                setError(httpErrorToHuman(reason));
            }
        } finally {
            if (requestId === searchRequestRef.current) setSearching(false);
        }
    }, [uuid]);

    const loadInstalled = useCallback(async () => {
        const requestId = ++installedRequestRef.current;
        try {
            const root = await loadDirectory(uuid, '/');
            const candidates = root
                .filter(
                    (entry) =>
                        !entry.isFile &&
                        !entry.isSymlink &&
                        isSafeWorldName(entry.name) &&
                        !ignoredDirectories.has(entry.name.toLowerCase())
                )
                .slice(0, 60);
            const installed: string[] = [];
            for (const directory of candidates) {
                try {
                    const contents = await loadDirectory(uuid, `/${directory.name}`);
                    if (contents.some((entry) => entry.isFile && entry.name === 'level.dat')) {
                        installed.push(directory.name);
                    }
                } catch (reason) {
                    if (isAxiosError(reason) && reason.response?.status === 404) continue;
                    throw reason;
                }
            }

            let activeName = 'world';
            try {
                const properties = await getFileContents(uuid, 'server.properties');
                const match = properties.match(/^level-name=(.*)$/m);
                if (match?.[1] && isSafeWorldName(match[1].trim())) activeName = match[1].trim();
            } catch (reason) {
                if (!(isAxiosError(reason) && reason.response?.status === 404)) {
                    setError(httpErrorToHuman(reason));
                }
            }

            if (requestId === installedRequestRef.current) {
                setWorlds(installed.sort((left, right) => left.localeCompare(right)).map((name) => ({
                    name,
                    active: name === activeName,
                })));
            }
        } catch (reason) {
            if (requestId === installedRequestRef.current) setError(httpErrorToHuman(reason));
        }
    }, [uuid]);

    useEffect(() => {
        let mounted = true;
        setLoading(true);
        getServerAddon(uuid, 'minecraft-world-installer')
            .then(() => {
                if (!mounted) return;
                setAvailable(true);
                void search('', 1);
                void loadInstalled();
            })
            .catch((reason) => {
                if (mounted) {
                    setAvailable(false);
                    setError(httpErrorToHuman(reason));
                }
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });

        return () => {
            mounted = false;
            searchRequestRef.current += 1;
            installedRequestRef.current += 1;
        };
    }, [uuid, search, loadInstalled]);

    const selectProject = async (project: MinecraftWorldProject) => {
        setSelectedProject(project);
        setSelectedRelease(null);
        setReleases([]);
        setError('');
        setMessage('');
        const proposedName = project.slug.replace(/[^A-Za-z0-9 _.-]/g, '').trim().slice(0, 48);
        setWorldName(isSafeWorldName(proposedName) ? proposedName : `world-${project.id}`);
        setLoadingReleases(true);
        try {
            setReleases(await getMinecraftWorldFiles(uuid, project.id));
        } catch (reason) {
            setError(httpErrorToHuman(reason));
        } finally {
            setLoadingReleases(false);
        }
    };

    const waitForDownload = async (directory: string, release: MinecraftWorldFile) => {
        const startedAt = Date.now();
        while (Date.now() - startedAt < 5 * 60 * 1000) {
            const files = await loadDirectory(uuid, directory);
            const archive = files.find((entry) => entry.isFile && entry.name === release.filename);
            if (archive && archive.size >= release.size) return;
            await wait(2000);
        }

        throw new Error('The world archive did not finish downloading. Check the server node and try again.');
    };

    const install = async () => {
        if (!selectedProject || !selectedRelease) return;
        if (!isSafeWorldName(worldName)) {
            setError('Choose a world folder name using letters, numbers, spaces, dots, underscores, or hyphens.');
            return;
        }
        let downloadUrl: URL;
        try {
            downloadUrl = new URL(selectedRelease.download_url);
        } catch {
            setError('CurseForge returned an invalid download URL.');
            return;
        }
        const allowedHosts = ['www.curseforge.com', 'edge.forgecdn.net', 'mediafilez.forgecdn.net', 'media.forgecdn.net'];
        if (downloadUrl.protocol !== 'https:' || !allowedHosts.includes(downloadUrl.hostname.toLowerCase())) {
            setError('CurseForge returned an unexpected download URL.');
            return;
        }
        if (!window.confirm(`Install ${selectedRelease.name} into the new folder "${worldName}"?`)) return;

        setInstalling(true);
        setError('');
        setMessage('');
        try {
            const root = await loadDirectory(uuid, '/');
            if (root.some((entry) => entry.name === worldName)) {
                throw new Error('A file or folder with that world name already exists.');
            }
            await createDirectory(uuid, '/', worldName);
            const directory = `/${worldName}`;
            await pullFile(uuid, selectedRelease.download_url, directory, selectedRelease.filename);
            await waitForDownload(directory, selectedRelease);
            await decompressFiles(uuid, directory, selectedRelease.filename);

            const contents = await loadDirectory(uuid, directory);
            if (!contents.some((entry) => entry.isFile && entry.name === 'level.dat')) {
                throw new Error(
                    'The archive was extracted, but level.dat was not found at its top level. The extracted files were left in the new folder for inspection.'
                );
            }
            try {
                await deleteFiles(uuid, directory, [selectedRelease.filename]);
            } catch {
                setMessage('World installed. The downloaded ZIP is still in the world folder and can be removed from Files.');
            }
            await loadInstalled();
            setMessage((current) => current || `${selectedRelease.name} was installed in "${worldName}".`);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : httpErrorToHuman(reason));
        } finally {
            setInstalling(false);
        }
    };

    const setActiveWorld = async (name: string) => {
        setError('');
        setMessage('');
        try {
            let properties = '';
            try {
                properties = await getFileContents(uuid, 'server.properties');
            } catch (reason) {
                if (!(isAxiosError(reason) && reason.response?.status === 404)) throw reason;
            }
            const lines = properties.split(/\r?\n/).filter((line) => !/^level-name=/.test(line));
            lines.push(`level-name=${name}`);
            await saveFileContents(uuid, 'server.properties', lines.join('\n'));
            setMessage(`"${name}" is now the selected world. Restart the server to apply the change.`);
            await loadInstalled();
        } catch (reason) {
            setError(httpErrorToHuman(reason));
        }
    };

    const removeWorld = async (name: string) => {
        if (worlds.find((world) => world.name === name)?.active) {
            setError('Select a different active world before deleting this one.');
            return;
        }
        if (!window.confirm(`Permanently delete the world folder "${name}"? This cannot be undone.`)) return;
        setError('');
        setMessage('');
        try {
            await deleteFiles(uuid, '/', [name]);
            setMessage(`"${name}" was deleted.`);
            await loadInstalled();
        } catch (reason) {
            setError(httpErrorToHuman(reason));
        }
    };

    const submitSearch = (event: FormEvent) => {
        event.preventDefault();
        setSelectedProject(null);
        setSelectedRelease(null);
        void search(query, 1);
    };

    if (loading) return <Spinner centered />;

    return (
        <ServerContentBlock title='World Installer' icon={GlobeIcon}>
            {available !== true ? (
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    {error || 'This addon is disabled or incompatible with this server.'}
                </div>
            ) : (
                <div className='grid gap-5 p-6 xl:grid-cols-[minmax(0,1fr)_360px]'>
                    <section>
                        <form onSubmit={submitSearch} className='grid gap-3 sm:grid-cols-[1fr_auto]'>
                            <input
                                className={inputClass}
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder='Search CurseForge Minecraft worlds'
                                maxLength={100}
                            />
                            <Button type='submit' disabled={searching}>
                                {searching ? 'Searching...' : 'Search'}
                            </Button>
                        </form>

                        <div
                            role={error ? 'alert' : 'status'}
                            aria-live='polite'
                            className={`mt-3 h-16 overflow-y-auto rounded-box ${
                                error
                                    ? 'border border-red-500/40 bg-red-900/20 p-3 text-sm text-red-100'
                                    : message
                                      ? 'border border-green-500/40 bg-green-900/20 p-3 text-sm text-green-100'
                                      : ''
                            }`}
                        >
                            {error || message}
                        </div>

                        <div className='mt-4 grid gap-3 md:grid-cols-2'>
                            {projects.map((project) => (
                                <button
                                    key={project.id}
                                    type='button'
                                    onClick={() => void selectProject(project)}
                                    className={`flex gap-3 rounded-box border p-4 text-left ${
                                        selectedProject?.id === project.id
                                            ? 'border-petal bg-gray-600'
                                            : 'border-gray-500 bg-gray-700 hover:border-petal'
                                    }`}
                                >
                                    {project.icon_url ? (
                                        <img src={project.icon_url} alt='' className='h-12 w-12 rounded object-cover' />
                                    ) : (
                                        <GlobeIcon className='h-12 w-12 rounded bg-gray-600 p-3 text-gray-300' />
                                    )}
                                    <span className='min-w-0'>
                                        <span className='block truncate font-semibold text-gray-50'>{project.name}</span>
                                        <span className='mt-1 line-clamp-2 block text-sm text-gray-300'>
                                            {project.summary || 'No description available.'}
                                        </span>
                                        <span className='mt-2 block text-xs text-gray-400'>
                                            {project.downloads.toLocaleString()} downloads
                                        </span>
                                    </span>
                                </button>
                            ))}
                            {!searching && projects.length === 0 && !error && (
                                <div className='col-span-full rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                                    No Minecraft worlds matched this search.
                                </div>
                            )}
                        </div>
                        <div className='mt-4 flex justify-between'>
                            <Button
                                type='button'
                                disabled={searching || page <= 1}
                                onClick={() => void search(query, page - 1)}
                            >
                                Previous
                            </Button>
                            <span className='self-center text-sm text-gray-400'>
                                Page {page} · {total.toLocaleString()} worlds
                            </span>
                            <Button
                                type='button'
                                disabled={searching || page * 20 >= total}
                                onClick={() => void search(query, page + 1)}
                            >
                                Next
                            </Button>
                        </div>
                    </section>

                    <aside className='space-y-5'>
                        <section className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                            <h2 className='font-semibold text-gray-50'>Install world</h2>
                            {!selectedProject ? (
                                <p className='mt-2 text-sm text-gray-300'>Select a project to view available versions.</p>
                            ) : (
                                <>
                                    <p className='mt-2 text-sm text-gray-300'>{selectedProject.name}</p>
                                    <label className='mt-4 block text-sm text-gray-200'>
                                        New world folder
                                        <input
                                            className={`${inputClass} mt-2`}
                                            value={worldName}
                                            onChange={(event) => setWorldName(event.target.value)}
                                            maxLength={48}
                                        />
                                    </label>
                                    <label className='mt-4 block text-sm text-gray-200'>
                                        Version
                                        <select
                                            className={`${inputClass} mt-2`}
                                            value={selectedRelease?.id ?? ''}
                                            onChange={(event) =>
                                                setSelectedRelease(
                                                    releases.find((release) => String(release.id) === event.target.value) ?? null
                                                )
                                            }
                                        >
                                            <option value=''>
                                                {loadingReleases ? 'Loading versions...' : 'Select a version'}
                                            </option>
                                            {releases.map((release) => (
                                                <option key={release.id} value={release.id}>
                                                    {release.name} ({(release.size / (1024 * 1024)).toFixed(1)} MB)
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    {selectedRelease?.game_versions.length ? (
                                        <p className='mt-2 text-xs text-gray-400'>
                                            Game versions: {selectedRelease.game_versions.slice(0, 8).join(', ')}
                                        </p>
                                    ) : null}
                                    <Button
                                        className='mt-4 w-full'
                                        onClick={() => void install()}
                                        disabled={installing || !selectedRelease || !isSafeWorldName(worldName)}
                                    >
                                        {installing ? 'Downloading and extracting...' : 'Install world'}
                                    </Button>
                                </>
                            )}
                        </section>

                        <section className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                            <div className='flex items-center justify-between gap-3'>
                                <h2 className='font-semibold text-gray-50'>Installed worlds</h2>
                                <Button type='button' onClick={() => void loadInstalled()} disabled={installing}>
                                    Refresh
                                </Button>
                            </div>
                            <p className='mt-1 text-xs text-gray-400'>
                                Set a world as active before deleting the currently active world.
                            </p>
                            <div className='mt-3 space-y-2'>
                                {worlds.map((world) => (
                                    <div key={world.name} className='flex items-center justify-between gap-3 rounded-component border border-gray-500 p-3'>
                                        <div className='min-w-0'>
                                            <span className='block truncate text-sm text-gray-100'>{world.name}</span>
                                            {world.active && <span className='text-xs text-green-300'>Active</span>}
                                        </div>
                                        <div className='flex gap-2'>
                                            {!world.active && (
                                                <Button type='button' onClick={() => void setActiveWorld(world.name)}>
                                                    Set active
                                                </Button>
                                            )}
                                            <Button.Danger
                                                type='button'
                                                disabled={world.active}
                                                aria-label={`Delete world ${world.name}`}
                                                onClick={() => void removeWorld(world.name)}
                                            >
                                                <TrashIcon className='h-4 w-4' />
                                            </Button.Danger>
                                        </div>
                                    </div>
                                ))}
                                {worlds.length === 0 && (
                                    <p className='text-sm text-gray-400'>No installed worlds were detected.</p>
                                )}
                            </div>
                        </section>
                    </aside>
                </div>
            )}
        </ServerContentBlock>
    );
}
