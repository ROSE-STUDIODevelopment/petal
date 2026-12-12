import React, { FormEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderOpenIcon, PuzzleIcon } from '@heroicons/react/outline';
import { ServerContext } from '@/state/server';
import Can from '@/components/elements/Can';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import FlashMessageRender from '@/components/FlashMessageRender';
import { Button } from '@/components/elements/button';
import pullFile from '@/api/server/files/pullFile';
import useFlash from '@/plugins/useFlash';

type ProjectType = 'plugin' | 'mod' | 'modpack' | 'datapack';
type InstallerTarget =
    | 'minecraft-plugin'
    | 'minecraft-mod'
    | 'minecraft-modpack'
    | 'minecraft-datapack'
    | 'server-icon'
    | 'world'
    | 'hytale-mod'
    | 'hytale-prefab'
    | 'fivem-resource'
    | 'fivem-artifact'
    | 'dayz-mod'
    | 'rust-plugin'
    | 'palworld-mod'
    | 'manual';

interface ModrinthProject {
    project_id: string;
    title: string;
    description: string;
    slug: string;
    icon_url?: string;
    downloads: number;
    project_type: ProjectType;
}

interface ModrinthVersion {
    id: string;
    name: string;
    version_number: string;
    files: { filename: string; url: string; primary: boolean }[];
}

const INSTALL_TARGETS: Record<InstallerTarget, { label: string; directory: string; help: string }> = {
    'minecraft-plugin': {
        label: 'Minecraft plugin',
        directory: '/plugins',
        help: 'Plugin files are usually installed in the server’s plugins directory.',
    },
    'minecraft-mod': {
        label: 'Minecraft mod',
        directory: '/mods',
        help: 'Mod files are usually installed in the server’s mods directory.',
    },
    'minecraft-modpack': {
        label: 'Minecraft modpack archive',
        directory: '/',
        help: 'Downloads a Modrinth .mrpack file only. Importing it still requires compatible loaders and manual setup.',
    },
    'minecraft-datapack': {
        label: 'Minecraft datapack archive',
        directory: '/world/datapacks',
        help: 'Downloads a datapack archive only. Extract it into the active world’s datapacks directory and reload the world.',
    },
    'server-icon': {
        label: 'Minecraft server icon',
        directory: '/',
        help: 'Upload a 64×64 PNG image to the server root as server-icon.png.',
    },
    world: {
        label: 'World or map archive',
        directory: '/',
        help: 'Upload the archive, then extract it from the File Manager.',
    },
    'hytale-mod': {
        label: 'Hytale mod',
        directory: '/mods',
        help: 'Choose the target directory expected by your Hytale server.',
    },
    'hytale-prefab': {
        label: 'Hytale prefab',
        directory: '/prefabs',
        help: 'Choose the target directory expected by your Hytale server.',
    },
    'fivem-resource': {
        label: 'FiveM resource',
        directory: '/resources',
        help: 'Upload the resource archive, then extract it and configure server.cfg.',
    },
    'fivem-artifact': {
        label: 'FiveM artifact archive',
        directory: '/',
        help: 'Upload an artifact archive to the server root. Stop the server and follow your host’s update process.',
    },
    'dayz-mod': {
        label: 'DayZ mod archive',
        directory: '/',
        help: 'Download the archive, extract it, install any matching keys, and configure the server startup parameters manually.',
    },
    'rust-plugin': {
        label: 'Rust plugin',
        directory: '/oxide/plugins',
        help: 'Requires an Oxide/uMod-enabled server. Check the plugin requirements and restart or reload it manually.',
    },
    'palworld-mod': {
        label: 'Palworld mod file',
        directory: '/Pal/Content/Paks/LogicMods',
        help: 'Download the mod file, verify it matches your server version, and follow its installation instructions.',
    },
    manual: {
        label: 'Other server file',
        directory: '/',
        help: 'Choose a destination directory and a direct HTTPS download URL.',
    },
};

const inputClass =
    'w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50 placeholder-gray-300 focus:border-petal focus:outline-none';

const safeDirectory = (value: string): string | null => {
    const segments = value.trim().split('/').filter(Boolean);
    if (segments.some((segment) => segment === '.' || segment === '..' || /[\\\0-\x1f\x7f]/.test(segment))) {
        return null;
    }

    return `/${segments.join('/')}`;
};

const filenameFromUrl = (value: string): string => {
    try {
        return decodeURIComponent(new URL(value).pathname.split('/').filter(Boolean).pop() || '');
    } catch {
        return '';
    }
};

const isSafeFilename = (value: string): boolean =>
    value.length > 0 &&
    value.length <= 255 &&
    value !== '.' &&
    value !== '..' &&
    !/[\\/\u0000-\u001f\u007f]/.test(value);

const isModrinthIcon = (value: string | undefined): value is string => {
    if (!value) return false;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && url.hostname === 'cdn.modrinth.com';
    } catch {
        return false;
    }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

const fetchModrinthJson = async (url: string): Promise<unknown> => {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Modrinth request failed (${response.status}).`);
    }

    const result: unknown = await response.json();
    return result;
};

const parseProjects = (payload: unknown): ModrinthProject[] => {
    if (!isRecord(payload) || !Array.isArray(payload.hits)) {
        throw new Error('Modrinth returned an invalid project list.');
    }

    return payload.hits.filter(
        (project): project is ModrinthProject =>
            isRecord(project) &&
            typeof project.project_id === 'string' &&
            typeof project.title === 'string' &&
            typeof project.description === 'string' &&
            typeof project.slug === 'string' &&
            typeof project.downloads === 'number' &&
            Number.isFinite(project.downloads) &&
            (typeof project.icon_url === 'string' || typeof project.icon_url === 'undefined') &&
            (project.project_type === 'plugin' ||
                project.project_type === 'mod' ||
                project.project_type === 'modpack' ||
                project.project_type === 'datapack')
    );
};

const parseVersions = (payload: unknown): ModrinthVersion[] => {
    if (!Array.isArray(payload)) {
        throw new Error('Modrinth returned an invalid version list.');
    }

    return payload.filter(
        (version): version is ModrinthVersion =>
            isRecord(version) &&
            typeof version.id === 'string' &&
            typeof version.name === 'string' &&
            typeof version.version_number === 'string' &&
            Array.isArray(version.files) &&
            version.files.every(
                (file) =>
                    isRecord(file) &&
                    typeof file.filename === 'string' &&
                    typeof file.url === 'string' &&
                    typeof file.primary === 'boolean'
            )
    );
};

export default function AddonsContainer() {
    const serverId = ServerContext.useStoreState((state) => state.server.data!.id);
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [target, setTarget] = useState<InstallerTarget>('minecraft-plugin');
    const [sourceUrl, setSourceUrl] = useState('');
    const [filename, setFilename] = useState('');
    const [directory, setDirectory] = useState(INSTALL_TARGETS['minecraft-plugin'].directory);
    const [installing, setInstalling] = useState(false);
    const [query, setQuery] = useState('');
    const [projectType, setProjectType] = useState<ProjectType>('plugin');
    const [projects, setProjects] = useState<ModrinthProject[]>([]);
    const [searching, setSearching] = useState(false);
    const [searchComplete, setSearchComplete] = useState(false);
    const [selectedProject, setSelectedProject] = useState<ModrinthProject | null>(null);
    const [versions, setVersions] = useState<ModrinthVersion[]>([]);
    const [versionsLoading, setVersionsLoading] = useState(false);
    const [gameVersion, setGameVersion] = useState('');
    const [loader, setLoader] = useState('paper');
    const [selectedVersion, setSelectedVersion] = useState('');
    const searchRequest = useRef(0);
    const versionsRequest = useRef(0);

    useEffect(
        () => () => {
            searchRequest.current += 1;
            versionsRequest.current += 1;
        },
        []
    );

    const changeTarget = (value: InstallerTarget) => {
        setTarget(value);
        setDirectory(INSTALL_TARGETS[value].directory);
        setFilename(value === 'server-icon' ? 'server-icon.png' : '');
    };

    const searchProjects = async (event: FormEvent) => {
        event.preventDefault();
        if (!query.trim()) return;

        setSearching(true);
        setSearchComplete(false);
        setProjects([]);
        setSelectedProject(null);
        setVersions([]);
        setSelectedVersion('');
        const requestId = ++searchRequest.current;
        try {
            const params = new URLSearchParams({
                query: query.trim(),
                limit: '20',
                facets: JSON.stringify([[`project_type:${projectType}`]]),
            });
            const result = await fetchModrinthJson(`https://api.modrinth.com/v2/search?${params.toString()}`);
            const found = parseProjects(result);
            if (requestId === searchRequest.current) {
                setProjects(found);
                setSearchComplete(true);
            }
        } catch (error) {
            if (requestId === searchRequest.current) {
                addError({
                    message: error instanceof Error ? error.message : 'Could not search Modrinth.',
                    key: 'server-addons',
                });
            }
        } finally {
            if (requestId === searchRequest.current) setSearching(false);
        }
    };

    const loadVersions = async (project: ModrinthProject) => {
        setSelectedProject(project);
        setVersions([]);
        setSelectedVersion('');
        setVersionsLoading(true);
        const requestId = ++versionsRequest.current;
        try {
            const params = new URLSearchParams();
            if (projectType !== 'modpack') {
                params.set('loaders', JSON.stringify([loader]));
            }
            if (gameVersion.trim()) {
                params.set('game_versions', JSON.stringify([gameVersion.trim()]));
            }
            const result = await fetchModrinthJson(
                `https://api.modrinth.com/v2/project/${encodeURIComponent(project.project_id)}/version?` +
                    params.toString()
            );
            const compatibleVersions = parseVersions(result);
            if (requestId === versionsRequest.current) {
                setVersions(compatibleVersions);
                if (compatibleVersions.length > 0) setSelectedVersion(compatibleVersions[0].id);
            }
        } catch (error) {
            if (requestId === versionsRequest.current) {
                addError({
                    message: error instanceof Error ? error.message : 'Could not load project versions.',
                    key: 'server-addons',
                });
            }
        } finally {
            if (requestId === versionsRequest.current) setVersionsLoading(false);
        }
    };

    const installUrl = async (url: string, name: string, destination: string) => {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:') {
            throw new Error('For safety, downloads must use HTTPS.');
        }
        if (parsed.username || parsed.password) {
            throw new Error('Download URLs cannot contain embedded credentials.');
        }
        if (!isSafeFilename(name)) {
            throw new Error('Enter a filename without path separators or traversal segments.');
        }
        const normalizedDirectory = safeDirectory(destination);
        if (normalizedDirectory === null) {
            throw new Error('The destination directory cannot contain traversal segments.');
        }

        await pullFile(uuid, parsed.toString(), normalizedDirectory, name);
        addFlash({
            type: 'success',
            key: 'server-addons',
            message: `${name} was downloaded to ${normalizedDirectory}.`,
        });
    };

    const installManualFile = async (event: FormEvent) => {
        event.preventDefault();
        setInstalling(true);
        try {
            const inferredFilename = filename.trim() || filenameFromUrl(sourceUrl);
            if (target === 'server-icon' && inferredFilename.toLowerCase() !== 'server-icon.png') {
                throw new Error('Minecraft server icons must be named server-icon.png.');
            }
            await installUrl(sourceUrl.trim(), inferredFilename, directory);
            setSourceUrl('');
            setFilename('');
        } catch (error) {
            addError({
                message: error instanceof Error ? error.message : 'Could not install that file.',
                key: 'server-addons',
            });
        } finally {
            setInstalling(false);
        }
    };

    const installModrinthVersion = async () => {
        if (installing) return;
        const version = versions.find((entry) => entry.id === selectedVersion);
        const file = version?.files.find((entry) => entry.primary) || version?.files[0];
        if (!file) {
            addError({ message: 'Select a release that contains a downloadable file.', key: 'server-addons' });
            return;
        }
        if (projectType === 'modpack' && !file.filename.toLowerCase().endsWith('.mrpack')) {
            addError({ message: 'The selected release does not contain a Modrinth modpack archive.', key: 'server-addons' });
            return;
        }
        if (projectType === 'datapack' && !file.filename.toLowerCase().endsWith('.zip')) {
            addError({ message: 'The selected release does not contain a datapack ZIP archive.', key: 'server-addons' });
            return;
        }

        setInstalling(true);
        try {
            const parsed = new URL(file.url);
            if (parsed.protocol !== 'https:' || parsed.hostname !== 'cdn.modrinth.com') {
                throw new Error('Modrinth returned an unexpected download URL.');
            }
            await installUrl(
                parsed.toString(),
                file.filename,
                projectType === 'plugin'
                    ? '/plugins'
                    : projectType === 'mod'
                    ? '/mods'
                    : projectType === 'datapack'
                    ? directory
                    : '/'
            );
        } catch (error) {
            addError({
                message: error instanceof Error ? error.message : 'Could not install the selected release.',
                key: 'server-addons',
            });
        } finally {
            setInstalling(false);
        }
    };

    const title =
        projectType === 'plugin'
            ? 'Plugin'
            : projectType === 'mod'
            ? 'Mod'
            : projectType === 'modpack'
            ? 'Modpack'
            : 'Datapack';
    const selectedTarget = INSTALL_TARGETS[target];

    return (
        <ServerContentBlock title='Addons & installers' icon={PuzzleIcon} showFlashKey='server-addons'>
            <FlashMessageRender byKey='server-addons' />
            <div className='grid gap-4 xl:grid-cols-2'>
                <section className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                    <h2 className='text-lg font-semibold text-gray-50'>Find Minecraft {title.toLowerCase()}s</h2>
                    <p className='mt-1 text-sm text-gray-300'>
                        {projectType === 'modpack'
                            ? 'Search Modrinth and download a .mrpack archive. Dependency installation and server configuration are not automatic.'
                            : projectType === 'datapack'
                            ? 'Search Modrinth and download a datapack ZIP. Extraction into the active world and activation are manual.'
                            : 'Search Modrinth, choose a compatible release, and download it to this server. Review projects before installing; server files can affect worlds and server behavior.'}
                    </p>
                    <form onSubmit={searchProjects} className='mt-4 space-y-3'>
                        <label className='block text-sm text-gray-100' htmlFor='project-type'>
                            Project type
                        </label>
                        <select
                            id='project-type'
                            className={inputClass}
                            value={projectType}
                            onChange={(event) => {
                                const nextType = event.target.value as ProjectType;
                                setProjectType(nextType);
                                setLoader(
                                    nextType === 'plugin' ? 'paper' : nextType === 'datapack' ? 'datapack' : 'fabric'
                                );
                                changeTarget(
                                    nextType === 'plugin'
                                        ? 'minecraft-plugin'
                                        : nextType === 'mod'
                                        ? 'minecraft-mod'
                                        : nextType === 'modpack'
                                        ? 'minecraft-modpack'
                                        : 'minecraft-datapack'
                                );
                                searchRequest.current += 1;
                                setSearching(false);
                                setProjects([]);
                                setSearchComplete(false);
                                setSelectedProject(null);
                                setVersions([]);
                                setSelectedVersion('');
                                versionsRequest.current += 1;
                                setVersionsLoading(false);
                            }}
                        >
                            <option value='plugin'>Server plugin</option>
                            <option value='mod'>Minecraft mod</option>
                            <option value='modpack'>Minecraft modpack</option>
                            <option value='datapack'>Minecraft datapack</option>
                        </select>
                        {projectType === 'datapack' && (
                            <label
                                className='block text-sm text-gray-100'
                                htmlFor='modrinth-datapack-directory'
                            >
                                Datapack destination directory
                                <input
                                    id='modrinth-datapack-directory'
                                    className={`${inputClass} mt-1`}
                                    value={directory}
                                    onChange={(event) => setDirectory(event.target.value)}
                                    required
                                />
                            </label>
                        )}
                        <label className='block text-sm text-gray-100' htmlFor='modrinth-search'>
                            Search projects
                        </label>
                        <input
                            id='modrinth-search'
                            className={inputClass}
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder='e.g. performance, permissions, map'
                            maxLength={100}
                        />
                        <Button type='submit' disabled={searching || !query.trim()}>
                            {searching ? 'Searching...' : `Search ${title}s`}
                        </Button>
                    </form>

                    {projects.length > 0 && (
                        <div className='mt-4 max-h-80 space-y-2 overflow-y-auto'>
                            {projects.map((project) => (
                                <div key={project.project_id} className='rounded-component border border-gray-500 p-3'>
                                    <button
                                        type='button'
                                        onClick={() => void loadVersions(project)}
                                        className={`flex w-full items-center gap-3 rounded-component text-left ${
                                            selectedProject?.project_id === project.project_id
                                                ? 'text-petal'
                                                : 'text-gray-50'
                                        }`}
                                    >
                                        {isModrinthIcon(project.icon_url) ? (
                                            <img
                                                src={project.icon_url}
                                                alt=''
                                                className='h-10 w-10 rounded object-cover'
                                            />
                                        ) : (
                                            <PuzzleIcon className='h-8 w-8 shrink-0 text-gray-300' />
                                        )}
                                        <span className='min-w-0 flex-1'>
                                            <span className='block truncate font-medium'>{project.title}</span>
                                            <span className='block text-xs text-gray-300'>
                                                {project.downloads.toLocaleString()} downloads · {project.project_type}
                                            </span>
                                            <span className='mt-1 line-clamp-2 block text-sm text-gray-200'>
                                                {project.description}
                                            </span>
                                        </span>
                                    </button>
                                    <a
                                        className='mt-2 inline-block text-xs text-gray-300 underline hover:text-gray-50'
                                        href={`https://modrinth.com/${project.project_type}/${encodeURIComponent(
                                            project.slug
                                        )}`}
                                        target='_blank'
                                        rel='noreferrer'
                                    >
                                        View on Modrinth
                                    </a>
                                </div>
                            ))}
                        </div>
                    )}
                    {!searching && searchComplete && projects.length === 0 && (
                        <p className='mt-4 text-sm text-gray-300'>No matching projects. Try a broader search.</p>
                    )}

                    {selectedProject && (
                        <div className='mt-4 space-y-3 border-t border-gray-500 pt-4'>
                            <h3 className='font-medium text-gray-50'>{selectedProject.title} releases</h3>
                            <div className='grid gap-3 sm:grid-cols-2'>
                                {projectType !== 'modpack' && (
                                    <label className='block text-sm text-gray-200'>
                                        Loader
                                        <select
                                            className={`${inputClass} mt-1`}
                                            value={loader}
                                            onChange={(event) => {
                                                setLoader(event.target.value);
                                                versionsRequest.current += 1;
                                                setVersions([]);
                                                setSelectedVersion('');
                                                setVersionsLoading(false);
                                            }}
                                        >
                                            {(projectType === 'plugin'
                                                ? ['paper', 'purpur', 'spigot', 'velocity', 'bungeecord']
                                                : projectType === 'datapack'
                                                ? ['datapack']
                                                : ['fabric', 'forge', 'neoforge', 'quilt']
                                            ).map((value) => (
                                                <option key={value} value={value}>
                                                    {value}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                )}
                                <label className='block text-sm text-gray-200'>
                                    Game version (optional)
                                    <input
                                        className={`${inputClass} mt-1`}
                                        value={gameVersion}
                                        onChange={(event) => {
                                            setGameVersion(event.target.value);
                                            versionsRequest.current += 1;
                                            setVersions([]);
                                            setSelectedVersion('');
                                            setVersionsLoading(false);
                                        }}
                                        placeholder='e.g. 1.21.1'
                                        maxLength={20}
                                    />
                                </label>
                            </div>
                            <Button.Text onClick={() => void loadVersions(selectedProject)} disabled={versionsLoading}>
                                {versionsLoading ? 'Loading releases...' : 'Load compatible releases'}
                            </Button.Text>
                            {versions.length > 0 && (
                                <div className='flex flex-wrap gap-2'>
                                    <select
                                        className={`${inputClass} min-w-48 flex-1`}
                                        value={selectedVersion}
                                        onChange={(event) => setSelectedVersion(event.target.value)}
                                    >
                                        {versions.map((version) => (
                                            <option key={version.id} value={version.id}>
                                                {version.name} ({version.version_number})
                                            </option>
                                        ))}
                                    </select>
                                    <Button onClick={() => void installModrinthVersion()} disabled={installing}>
                                        {installing
                                            ? 'Downloading...'
                                            : projectType === 'modpack'
                                            ? 'Download modpack file'
                                            : projectType === 'datapack'
                                            ? 'Download datapack archive'
                                            : 'Install release'}
                                    </Button>
                                </div>
                            )}
                            {!versionsLoading && versions.length === 0 && (
                                <p className='text-sm text-gray-300'>
                                    {projectType === 'modpack'
                                        ? 'No releases loaded. Check the game version, then reload.'
                                        : 'No compatible releases loaded. Check the loader and game version, then reload.'}
                                </p>
                            )}
                        </div>
                    )}
                </section>

                <section className='rounded-box border border-gray-500 bg-gray-700 p-5'>
                    <h2 className='text-lg font-semibold text-gray-50'>Install a file from HTTPS</h2>
                    <p className='mt-1 text-sm text-gray-300'>
                        Use a trusted direct download link for worlds, DayZ mods, Rust plugins, Palworld mods, Hytale
                        mods or prefabs, FiveM resources, and other server files. You can edit or remove the file
                        later in the File Manager.
                    </p>
                    <form onSubmit={(event) => void installManualFile(event)} className='mt-4 space-y-3'>
                        <label className='block text-sm text-gray-100' htmlFor='install-target'>
                            File type
                        </label>
                        <select
                            id='install-target'
                            className={inputClass}
                            value={target}
                            onChange={(event) => {
                                const value = event.target.value as InstallerTarget;
                                changeTarget(value);
                            }}
                        >
                            {Object.entries(INSTALL_TARGETS).map(([key, value]) => (
                                <option key={key} value={key}>
                                    {value.label}
                                </option>
                            ))}
                        </select>
                        <p className='text-xs text-gray-300'>{selectedTarget.help}</p>
                        <label className='block text-sm text-gray-100' htmlFor='source-url'>
                            Direct HTTPS download URL
                        </label>
                        <input
                            id='source-url'
                            type='url'
                            className={inputClass}
                            value={sourceUrl}
                            onChange={(event) => setSourceUrl(event.target.value)}
                            placeholder='https://example.com/download.zip'
                            required
                            maxLength={2048}
                        />
                        <label className='block text-sm text-gray-100' htmlFor='install-filename'>
                            Filename (optional)
                        </label>
                        <input
                            id='install-filename'
                            className={inputClass}
                            value={filename}
                            onChange={(event) => setFilename(event.target.value)}
                            placeholder={sourceUrl ? filenameFromUrl(sourceUrl) || 'archive.zip' : 'archive.zip'}
                            maxLength={255}
                        />
                        <label className='block text-sm text-gray-100' htmlFor='install-directory'>
                            Destination directory
                        </label>
                        <input
                            id='install-directory'
                            className={inputClass}
                            value={directory}
                            onChange={(event) => setDirectory(event.target.value)}
                            placeholder='/'
                            required
                        />
                        <Button type='submit' disabled={installing || !sourceUrl.trim()}>
                            {installing ? 'Downloading...' : 'Download to server'}
                        </Button>
                    </form>
                    <p className='mt-3 text-xs text-gray-300'>
                        Only use downloads from sources you trust. Files with the same name may be replaced. Archives
                        are uploaded as-is and are not extracted automatically.
                    </p>
                </section>

                <section className='rounded-box border border-gray-500 bg-gray-700 p-5 xl:col-span-2'>
                    <h2 className='text-lg font-semibold text-gray-50'>Petal server tools</h2>
                    <p className='mt-1 text-sm text-gray-300'>
                        These built-in panel features are already available for this server.
                    </p>
                    <div className='mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>
                        <Can action={'file.*'}>
                            <Link
                                className='rounded-component border border-gray-500 p-3 hover:bg-gray-600'
                                to={`/server/${serverId}/files`}
                            >
                                <FolderOpenIcon className='mb-2 h-5 w-5' />
                                <span className='block font-medium'>File Manager</span>
                                <span className='text-xs text-gray-300'>Upload, extract, move, and manage files.</span>
                            </Link>
                            <Link
                                className='rounded-component border border-gray-500 p-3 hover:bg-gray-600'
                                to={`/server/${serverId}/files/code-editor`}
                            >
                                <span className='mb-2 block text-lg font-semibold' aria-hidden='true'>
                                    {'</>'}
                                </span>
                                <span className='block font-medium'>Code Editor</span>
                                <span className='text-xs text-gray-300'>Edit configuration and server files.</span>
                            </Link>
                        </Can>
                        <Can action={'startup.*'}>
                            <Link
                                className='rounded-component border border-gray-500 p-3 hover:bg-gray-600'
                                to={`/server/${serverId}/startup`}
                            >
                                <span className='mb-2 block text-lg font-semibold' aria-hidden='true'>
                                    {'>_'}
                                </span>
                                <span className='block font-medium'>Startup settings</span>
                                <span className='text-xs text-gray-300'>Manage server startup variables.</span>
                            </Link>
                        </Can>
                        <Can action={'allocation.*'}>
                            <Link
                                className='rounded-component border border-gray-500 p-3 hover:bg-gray-600'
                                to={`/server/${serverId}/network`}
                            >
                                <span className='mb-2 block text-lg font-semibold' aria-hidden='true'>
                                    {'<->'}
                                </span>
                                <span className='block font-medium'>Allocations</span>
                                <span className='text-xs text-gray-300'>Review server network allocations.</span>
                            </Link>
                        </Can>
                    </div>
                </section>
            </div>
        </ServerContentBlock>
    );
}
