import React, { FormEvent, useEffect, useState } from 'react';
import { ServerContext } from '@/state/server';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { Button } from '@/components/elements/button';
import { PuzzleIcon, TrashIcon } from '@heroicons/react/outline';
import loadDirectory from '@/api/server/files/loadDirectory';
import pullFile from '@/api/server/files/pullFile';
import deleteFiles from '@/api/server/files/deleteFiles';
import getFileContents from '@/api/server/files/getFileContents';
import saveFileContents from '@/api/server/files/saveFileContents';
import useFlash from '@/plugins/useFlash';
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
}

const inputClass =
    'w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50 placeholder-gray-300 focus:border-petal focus:outline-none';

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

export default function MarketplaceContainer({ addonId, title, projectType, directory, allowedExtension }: Props) {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [available, setAvailable] = useState<boolean | null>(null);
    const [loading, setLoading] = useState(false);
    const [installing, setInstalling] = useState('');
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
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
        directory === '/' ? '/.petal-addon-manifest.json' : `${directory}/.petal-addon-manifest.json`;

    const loadInstalled = async () => {
        try {
            const files = await loadDirectory(uuid, directory);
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
            try {
                const raw = await getFileContents(uuid, manifestName);
                const parsed: unknown = JSON.parse(raw);
                if (isRecord(parsed)) {
                    const mapped: Record<string, string> = {};
                    Object.entries(parsed).forEach(([id, filename]) => {
                        if (typeof filename === 'string') mapped[id] = filename;
                    });
                    setInstalled(mapped);
                    return;
                }
            } catch {
                // No manifest is normal for files installed outside Petal.
            }
            setInstalled({});
        } catch {
            setInstalled({});
        }
    };

    const search = async (event?: FormEvent) => {
        event?.preventDefault();
        setLoading(true);
        setSelected(null);
        setVersions([]);
        try {
            setProjects(await searchMarketplace(uuid, addonId, query, category));
        } catch (reason) {
            setProjects([]);
            addError({
                message: reason instanceof Error ? reason.message : 'Could not search Modrinth.',
                key: 'server-addons',
            });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        getServerAddon(uuid, addonId)
            .then(() => {
                setAvailable(true);
                void loadInstalled();
                void search();
            })
            .catch(() => setAvailable(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uuid, addonId]);

    const loadVersions = async (project: MarketplaceProject) => {
        setSelected(project);
        setVersions([]);
        setLoading(true);
        try {
            setVersions(await getMarketplaceReleases(uuid, addonId, project.project_id));
        } catch (reason) {
            addError({
                message: reason instanceof Error ? reason.message : 'Could not load releases.',
                key: 'server-addons',
            });
        } finally {
            setLoading(false);
        }
    };

    const install = async (release: MarketplaceRelease) => {
        if (!selected) return;
        const file = release.files.find((entry) => entry.primary) || release.files[0];
        if (!file) {
            addError({ message: 'This release has no downloadable file.', key: 'server-addons' });
            return;
        }
        if (!file.filename.toLowerCase().endsWith(allowedExtension)) {
            addError({
                message: `This release does not contain a ${allowedExtension} file.`,
                key: 'server-addons',
            });
            return;
        }
        let url: URL;
        try {
            url = new URL(file.url);
        } catch {
            addError({ message: 'Modrinth returned an invalid download URL.', key: 'server-addons' });
            return;
        }
        if (url.protocol !== 'https:' || url.hostname !== 'cdn.modrinth.com') {
            addError({ message: 'Modrinth returned an unexpected download host.', key: 'server-addons' });
            return;
        }
        setInstalling(release.id);
        try {
            await pullFile(uuid, url.toString(), directory, file.filename);
            const manifest = { ...installed, [selected.project_id]: file.filename };
            await saveFileContents(uuid, manifestName, JSON.stringify(manifest, null, 2));
            setInstalled(manifest);
            await loadInstalled();
            addFlash({
                type: 'success',
                key: 'server-addons',
                message: `${selected.title} was downloaded to ${directory}.`,
            });
        } catch (reason) {
            addError({
                message: reason instanceof Error ? reason.message : 'Could not download this release.',
                key: 'server-addons',
            });
        } finally {
            setInstalling('');
        }
    };

    const remove = async (project: MarketplaceProject) => {
        const filename = installed[project.project_id];
        if (!filename) return;
        if (!window.confirm(`Remove ${project.title} from ${directory}?`)) return;
        try {
            await deleteFiles(uuid, directory, [filename]);
            const manifest = { ...installed };
            delete manifest[project.project_id];
            await saveFileContents(uuid, manifestName, JSON.stringify(manifest, null, 2));
            setInstalled(manifest);
            await loadInstalled();
            addFlash({
                type: 'success',
                key: 'server-addons',
                message: `${project.title} was removed.`,
            });
        } catch (reason) {
            addError({
                message: reason instanceof Error ? reason.message : 'Could not remove this addon.',
                key: 'server-addons',
            });
        }
    };

    if (available === false) {
        return (
            <ServerContentBlock title={title} icon={PuzzleIcon} showFlashKey='server-addons'>
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    This addon is disabled or incompatible with this server.
                </div>
            </ServerContentBlock>
        );
    }
    if (available === null) return <Spinner centered />;

    return (
        <ServerContentBlock title={title} icon={PuzzleIcon} showFlashKey='server-addons'>
            <div className='grid gap-5 p-6 xl:grid-cols-[minmax(0,1fr)_360px]'>
                <section>
                    <form onSubmit={(event) => void search(event)} className='grid gap-3 sm:grid-cols-[1fr_220px_auto]'>
                        <input
                            className={inputClass}
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder='Search real Modrinth projects'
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

                    {loading && projects.length === 0 ? (
                        <Spinner centered />
                    ) : projects.length === 0 ? (
                        <div className='mt-5 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                            No projects matched this search.
                        </div>
                    ) : (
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
                    )}
                </section>

                <aside className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                    {selected ? (
                        <>
                            <h2 className='text-lg font-semibold text-gray-50'>{selected.title} releases</h2>
                            <p className='mt-1 text-sm text-gray-300'>
                                Destination: <code>{directory}</code>
                            </p>
                            {loading ? (
                                <Spinner centered />
                            ) : versions.length === 0 ? (
                                <p className='mt-5 text-sm text-gray-300'>No releases are available.</p>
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
