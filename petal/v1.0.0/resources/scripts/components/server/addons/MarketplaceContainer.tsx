import React, { FormEvent, useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { ServerContext } from '@/state/server';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { Button } from '@/components/elements/button';
import { PuzzleIcon, TrashIcon } from '@heroicons/react/outline';
import loadDirectory from '@/api/server/files/loadDirectory';
import createDirectory from '@/api/server/files/createDirectory';
import pullFile from '@/api/server/files/pullFile';
import deleteFiles from '@/api/server/files/deleteFiles';
import getFileContents from '@/api/server/files/getFileContents';
import saveFileContents from '@/api/server/files/saveFileContents';
import useFlash from '@/plugins/useFlash';
import { httpErrorToHuman } from '@/api/http';
import {
    getMarketplaceReleases,
    getServerAddon,
    MarketplaceProject,
    MarketplaceRelease,
    searchMarketplace,
} from '@/api/server/addons';

type ProjectType = 'plugin' | 'mod' | 'modpack' | 'datapack';

interface Props {
    addonId: string;
    title: string;
    projectType: ProjectType;
    directory: string;
    allowedExtension: string;
    editableDirectory?: boolean;
}

const inputClass =
    'w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50 placeholder-gray-300 focus:border-petal focus:outline-none';

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

const normalizeDirectory = (value: string): string | null => {
    const segments = value.trim().split('/').filter(Boolean);
    if (segments.some((segment) => segment === '.' || segment === '..' || /[\\\0-\x1f\x7f]/.test(segment))) {
        return null;
    }

    return `/${segments.join('/')}`;
};

const isSafeFilename = (value: unknown): value is string =>
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 255 &&
    value !== '.' &&
    value !== '..' &&
    !/[\\/\0-\x1f\x7f]/.test(value);

export default function MarketplaceContainer({
    addonId,
    title,
    projectType,
    directory,
    allowedExtension,
    editableDirectory = false,
}: Props) {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addFlash } = useFlash();
    const [available, setAvailable] = useState<boolean | null>(null);
    const [availabilityError, setAvailabilityError] = useState('');
    const [loading, setLoading] = useState(false);
    const [installing, setInstalling] = useState('');
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [targetDirectory, setTargetDirectory] = useState(directory);
    const [marketplaceError, setMarketplaceError] = useState('');
    const [releaseError, setReleaseError] = useState('');
    const [installedError, setInstalledError] = useState('');
    const [projects, setProjects] = useState<MarketplaceProject[]>([]);
    const [selected, setSelected] = useState<MarketplaceProject | null>(null);
    const [versions, setVersions] = useState<MarketplaceRelease[]>([]);
    const [installed, setInstalled] = useState<Record<string, string>>({});

    const categories: string[] =
        projectType === 'plugin'
            ? [
                  'adventure',
                  'decoration',
                  'economy',
                  'game-mechanics',
                  'library',
                  'management',
                  'minigame',
                  'misc',
                  'social',
                  'storage',
                  'technology',
                  'transportation',
                  'utility',
                  'worldgen',
              ]
            : projectType === 'modpack'
                ? [
                      'adventure',
                      'challenging',
                      'combat',
                      'exploration',
                      'extra-large',
                      'lightweight',
                      'magic',
                      'management',
                      'medium',
                      'minigame',
                      'multiplayer',
                      'optimization',
                      'quests',
                      'technology',
                      'vanilla+',
                      'worldgen',
                  ]
                : [
                      'adventure',
                      'combat',
                      'decoration',
                      'economy',
                      'equipment',
                      'food',
                      'game-mechanics',
                      'library',
                      'magic',
                      'management',
                      'minigame',
                      'misc',
                      'mobs',
                      'optimization',
                      'social',
                      'storage',
                      'technology',
                      'transportation',
                      'utility',
                      'worldgen',
                  ];

    const manifestName =
        targetDirectory === '/' ? '/.petal-addon-manifest.json' : `${targetDirectory}/.petal-addon-manifest.json`;

    const loadInstalled = async () => {
        setInstalledError('');
        try {
            const safePath = normalizeDirectory(targetDirectory);
            if (safePath === null || safePath !== targetDirectory) {
                throw new Error('Enter a valid server directory path.');
            }

            const segments = safePath.split('/').filter(Boolean);
            let currentDirectory = '/';
            let files = await loadDirectory(uuid, currentDirectory);
            for (const segment of segments) {
                const directory = files.find(
                    (entry) => !entry.isFile && !entry.isSymlink && entry.name === segment
                );
                if (!directory) {
                    setInstalled({});
                    return;
                }
                currentDirectory = currentDirectory === '/' ? `/${segment}` : `${currentDirectory}/${segment}`;
                files = await loadDirectory(uuid, currentDirectory);
            }
            const manifestFiles = new Set(
                files
                    .filter((file) => file.isFile)
                    .map((file) => file.name)
                    .filter((name) => name.toLowerCase().endsWith(allowedExtension))
            );
            if (manifestFiles.size === 0) {
                setInstalled({});
                return;
            }
            let raw: string;
            try {
                raw = await getFileContents(uuid, manifestName);
            } catch (reason) {
                if (isAxiosError(reason) && reason.response?.status === 404) {
                    setInstalled({});
                    return;
                }
                throw reason;
            }
            let parsed: unknown;
            try {
                parsed = JSON.parse(raw);
            } catch {
                throw new Error('The Petal install manifest is invalid JSON.');
            }
            if (!isRecord(parsed)) {
                throw new Error('The Petal install manifest has an invalid format.');
            }
            const presentFiles = new Set(files.filter((file) => file.isFile).map((file) => file.name));
            const mapped: Record<string, string> = {};
            Object.entries(parsed).forEach(([id, filename]) => {
                if (
                    isSafeFilename(filename) &&
                    filename.toLowerCase().endsWith(allowedExtension) &&
                    presentFiles.has(filename)
                ) {
                    mapped[id] = filename;
                }
            });
            setInstalled(mapped);
        } catch (reason) {
            setInstalled({});
            setInstalledError(
                isAxiosError(reason) && (reason.response?.status ?? 0) >= 500
                    ? 'The server node could not be reached. Marketplace search still works, but installed-file status is unavailable until file access recovers.'
                    : reason instanceof Error
                      ? reason.message
                      : 'Could not inspect installed files.'
            );
        }
    };

    const search = async (event?: FormEvent) => {
        event?.preventDefault();
        setLoading(true);
        setMarketplaceError('');
        setReleaseError('');
        setSelected(null);
        setVersions([]);
        try {
            setProjects(await searchMarketplace(uuid, addonId, query, category));
        } catch (reason) {
            setProjects([]);
            setMarketplaceError(reason instanceof Error ? reason.message : 'Could not search Modrinth.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        getServerAddon(uuid, addonId)
            .then(() => {
                setAvailable(true);
                void search();
            })
            .catch((reason) => {
                setAvailable(false);
                setAvailabilityError(httpErrorToHuman(reason));
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uuid, addonId]);

    const ensureTargetDirectory = async () => {
        const safePath = normalizeDirectory(targetDirectory);
        if (safePath === null || safePath !== targetDirectory) {
            throw new Error('Enter a valid server directory path.');
        }

        let parent = '/';
        for (const segment of safePath.split('/').filter(Boolean)) {
            const children = await loadDirectory(uuid, parent);
            if (!children.some((entry) => !entry.isFile && entry.name === segment)) {
                await createDirectory(uuid, parent, segment);
            }
            parent = parent === '/' ? `/${segment}` : `${parent}/${segment}`;
        }
    };

    const loadVersions = async (project: MarketplaceProject) => {
        setSelected(project);
        setVersions([]);
        setMarketplaceError('');
        setReleaseError('');
        setLoading(true);
        try {
            setVersions(await getMarketplaceReleases(uuid, addonId, project.project_id));
        } catch (reason) {
            const message = reason instanceof Error ? reason.message : 'Could not load releases.';
            setReleaseError(message);
            setMarketplaceError(`Could not load releases: ${message}`);
        } finally {
            setLoading(false);
        }
    };

    const install = async (release: MarketplaceRelease) => {
        if (!selected) return;
        const file = release.files.find((entry) => entry.primary) || release.files[0];
        if (!file) {
            setMarketplaceError('This release has no downloadable file.');
            return;
        }
        if (!isSafeFilename(file.filename) || !file.filename.toLowerCase().endsWith(allowedExtension)) {
            setMarketplaceError(`This release does not contain a safe ${allowedExtension} filename.`);
            return;
        }
        let url: URL;
        try {
            url = new URL(file.url);
        } catch {
            setMarketplaceError('Modrinth returned an invalid download URL.');
            return;
        }
        if (url.protocol !== 'https:' || url.hostname !== 'cdn.modrinth.com') {
            setMarketplaceError('Modrinth returned an unexpected download host.');
            return;
        }
        setInstalling(release.id);
        setMarketplaceError('');
        const previousFilename = installed[selected.project_id];
        try {
            await ensureTargetDirectory();
            await pullFile(uuid, url.toString(), targetDirectory, file.filename);
            const manifest = { ...installed, [selected.project_id]: file.filename };
            try {
                await saveFileContents(uuid, manifestName, JSON.stringify(manifest, null, 2));
            } catch (reason) {
                if (previousFilename !== file.filename) {
                    try {
                        await deleteFiles(uuid, targetDirectory, [file.filename]);
                    } catch (cleanupReason) {
                        throw new Error(
                            `Could not save the install record or remove the downloaded file: ${
                                cleanupReason instanceof Error ? cleanupReason.message : 'cleanup failed'
                            }`
                        );
                    }
                }
                throw reason;
            }
            setInstalled(manifest);
            if (previousFilename && previousFilename !== file.filename) {
                await deleteFiles(uuid, targetDirectory, [previousFilename]);
            }
            addFlash({
                type: 'success',
                key: 'server-addons',
                message: `${selected.title} was downloaded to ${targetDirectory}.`,
            });
        } catch (reason) {
            setMarketplaceError(reason instanceof Error ? reason.message : 'Could not download this release.');
        } finally {
            setInstalling('');
        }
    };

    const remove = async (project: MarketplaceProject) => {
        const filename = installed[project.project_id];
        if (!filename) return;
        if (!window.confirm(`Remove ${project.title} from ${targetDirectory}?`)) return;
        setMarketplaceError('');
        try {
            await deleteFiles(uuid, targetDirectory, [filename]);
            const manifest = { ...installed };
            delete manifest[project.project_id];
            await saveFileContents(uuid, manifestName, JSON.stringify(manifest, null, 2));
            setInstalled(manifest);
            addFlash({
                type: 'success',
                key: 'server-addons',
                message: `${project.title} was removed.`,
            });
        } catch (reason) {
            setMarketplaceError(reason instanceof Error ? reason.message : 'Could not remove this addon.');
        }
    };

    if (available === false) {
        return (
            <ServerContentBlock title={title} icon={PuzzleIcon} showFlashKey='server-addons'>
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    {availabilityError || 'This addon is disabled or incompatible with this server.'}
                </div>
            </ServerContentBlock>
        );
    }
    if (available === null) return <Spinner centered />;

    return (
        <ServerContentBlock title={title} icon={PuzzleIcon} showFlashKey='server-addons'>
            <div className='grid gap-5 p-6 xl:grid-cols-[minmax(0,1fr)_360px]'>
                <section>
                    {editableDirectory && (
                        <label className='mb-3 block text-sm text-gray-200'>
                            Datapack directory
                            <input
                                className={`${inputClass} mt-1`}
                                value={targetDirectory}
                                onChange={(event) => setTargetDirectory(event.target.value)}
                                onBlur={() => void loadInstalled()}
                                maxLength={255}
                                spellCheck={false}
                            />
                            <span className='mt-1 block text-xs text-gray-400'>
                                Use the datapacks folder inside the world your server currently uses.
                            </span>
                        </label>
                    )}
                    <form onSubmit={(event) => void search(event)} className='grid gap-3 sm:grid-cols-[1fr_220px_auto]'>
                        <input
                            className={inputClass}
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder='Search Modrinth projects'
                            maxLength={100}
                        />
                        <select
                            className={inputClass}
                            value={category}
                            onChange={(event) => setCategory(event.target.value)}
                        >
                            <option value=''>All categories</option>
                            {categories.map((value) => (
                                <option key={value || 'all'} value={value}>
                                    {value}
                                </option>
                            ))}
                        </select>
                        <Button type='submit' disabled={loading}>
                            {loading ? 'Loading...' : 'Search'}
                        </Button>
                    </form>
                    <Button type='button' className='mt-3' onClick={() => void loadInstalled()}>
                        Check installed files
                    </Button>

                    <div
                        role={marketplaceError || installedError ? 'alert' : 'status'}
                        aria-live='polite'
                        className={`mt-3 h-12 overflow-y-auto rounded-box ${
                            marketplaceError
                                ? 'border border-red-500/40 bg-red-900/20 p-2 text-sm text-red-100'
                                : installedError
                                  ? 'border border-yellow-500/40 bg-yellow-900/20 p-2 text-sm text-yellow-100'
                                  : ''
                        }`}
                    >
                        {marketplaceError && <p className='text-sm text-red-100'>{marketplaceError}</p>}
                        {installedError && (
                                <p className='text-sm text-yellow-100'>
                                    Installed files could not be verified: {installedError}
                                </p>
                        )}
                    </div>

                    {loading && projects.length === 0 ? (
                        <Spinner centered />
                    ) : projects.length === 0 && !marketplaceError ? (
                        <div className='mt-5 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                            No Modrinth projects matched this search.
                        </div>
                    ) : projects.length > 0 ? (
                        <div className='mt-5 grid gap-3 md:grid-cols-2'>
                            {projects.map((project) => {
                                const isInstalled = Boolean(installed[project.project_id]);
                                return (
                                    <div
                                        key={project.project_id}
                                        className='rounded-box border border-gray-500 bg-gray-700 p-4'
                                    >
                                        <button
                                            type='button'
                                            onClick={() => void loadVersions(project)}
                                            className='w-full text-left'
                                        >
                                            <div className='flex items-start justify-between gap-3'>
                                                <span className='font-semibold text-gray-50'>{project.title}</span>
                                                {isInstalled && (
                                                    <span className='rounded-full bg-green-500/10 px-2 py-1 text-xs text-green-300'>
                                                        Installed
                                                    </span>
                                                )}
                                            </div>
                                            <span className='mt-1 line-clamp-2 block text-sm text-gray-300'>
                                                {project.description}
                                            </span>
                                            {project.categories && project.categories.length > 0 && (
                                                <span className='mt-2 flex flex-wrap gap-1'>
                                                    {project.categories.slice(0, 4).map((value) => (
                                                        <span
                                                            key={value}
                                                            className='rounded-full bg-gray-600 px-2 py-1 text-xs text-gray-200'
                                                        >
                                                            {value}
                                                        </span>
                                                    ))}
                                                </span>
                                            )}
                                            <span className='mt-3 block text-xs text-gray-400'>
                                                {project.downloads.toLocaleString()} downloads
                                            </span>
                                        </button>
                                        {isInstalled && (
                                            <Button.Danger
                                                onClick={() => void remove(project)}
                                                className='mt-3'
                                            >
                                                <TrashIcon className='h-4 w-4' /> Remove
                                            </Button.Danger>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ) : null}
                </section>

                <aside className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                    {selected ? (
                        <>
                            <h2 className='text-lg font-semibold text-gray-50'>{selected.title} releases</h2>
                            <p className='mt-1 text-sm text-gray-300'>
                                Destination: <code>{targetDirectory}</code>
                            </p>
                            {loading ? (
                                <Spinner centered />
                            ) : versions.length === 0 && !releaseError ? (
                                <p className='mt-5 text-sm text-gray-300'>No releases are available.</p>
                            ) : releaseError ? (
                                <p className='mt-5 text-sm text-gray-300'>Release lookup failed; see the message below the search bar.</p>
                            ) : (
                                <div className='mt-4 space-y-2'>
                                    {versions.map((release) => (
                                        <div
                                            key={release.id}
                                            className='flex items-center justify-between gap-3 rounded-component border border-gray-500 p-3'
                                        >
                                            <div className='min-w-0'>
                                                <div className='truncate text-sm font-medium text-gray-50'>
                                                    {release.name}
                                                </div>
                                                <div className='text-xs text-gray-400'>{release.version_number}</div>
                                            </div>
                                            <Button
                                                onClick={() => void install(release)}
                                                disabled={installing === release.id}
                                            >
                                                {installed[selected.project_id] ? 'Update' : 'Install'}
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <div className='text-sm text-gray-300'>
                            Select a project to view real available releases.
                        </div>
                    )}
                </aside>
            </div>
        </ServerContentBlock>
    );
}
