import React, { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { CodeIcon, RefreshIcon } from '@heroicons/react/outline';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { Button } from '@/components/elements/button';
import { ServerContext } from '@/state/server';
import getFileContents from '@/api/server/files/getFileContents';
import loadDirectory from '@/api/server/files/loadDirectory';
import saveFileContents from '@/api/server/files/saveFileContents';
import { getServerAddon } from '@/api/server/addons';
import { httpErrorToHuman } from '@/api/http';
import { isAxiosError } from 'axios';

interface ConfigFile {
    path: string;
    format: string;
}

const CONFIG_FILES: ConfigFile[] = [
    { path: 'server.properties', format: 'Java properties' },
    { path: 'bukkit.yml', format: 'YAML' },
    { path: 'spigot.yml', format: 'YAML' },
    { path: 'paper.yml', format: 'YAML' },
    { path: 'pufferfish.yml', format: 'YAML' },
    { path: 'purpur.yml', format: 'YAML' },
    { path: 'leaves.yml', format: 'YAML' },
    { path: 'canvas.yml', format: 'YAML' },
    { path: 'divinemc.yml', format: 'YAML' },
    { path: 'arclight.conf', format: 'CONF' },
    { path: 'velocity.toml', format: 'TOML' },
    { path: 'config.yml', format: 'YAML' },
    { path: 'waterfall.yml', format: 'YAML' },
    { path: 'settings.yml', format: 'YAML' },
    { path: 'magma.yml', format: 'YAML' },
    { path: 'config/canvas-server.json5', format: 'JSON5' },
    { path: 'config/sponge/global.conf', format: 'CONF' },
    { path: 'config/sponge/sponge.conf', format: 'CONF' },
    { path: 'config/sponge/tracker.conf', format: 'CONF' },
    { path: 'config/neoforge-server.toml', format: 'TOML' },
    { path: 'config/neoforge-common.toml', format: 'TOML' },
    { path: 'config/paper-global.yml', format: 'YAML' },
    { path: 'config/paper-world-defaults.yml', format: 'YAML' },
    { path: 'mohist-config/mohist.yml', format: 'YAML' },
    { path: 'config/leaf-global.yml', format: 'YAML' },
    { path: 'config/gale-global.yml', format: 'YAML' },
    { path: 'config/gale-world-defaults.yml', format: 'YAML' },
];

const textareaClass =
    'min-h-[28rem] w-full rounded-component border border-gray-500 bg-gray-900 p-4 font-mono text-sm text-gray-100 focus:border-petal focus:outline-none';

export default function MinecraftConfigEditorContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const [available, setAvailable] = useState<boolean | null>(null);
    const [files, setFiles] = useState<ConfigFile[]>([]);
    const [selectedPath, setSelectedPath] = useState('');
    const [content, setContent] = useState('');
    const [savedContent, setSavedContent] = useState('');
    const [loading, setLoading] = useState(true);
    const [loadingFile, setLoadingFile] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const selectedPathRef = useRef('');
    const loadRequestRef = useRef(0);
    const selectRequestRef = useRef(0);

    const loadConfigs = useCallback(async () => {
        const requestId = ++loadRequestRef.current;
        selectRequestRef.current += 1;
        setLoading(true);
        setError('');
        setMessage('');
        try {
            await getServerAddon(uuid, 'minecraft-config-editor');
            const root = await loadDirectory(uuid, '/');
            const directories = new Map<string, Awaited<ReturnType<typeof loadDirectory>>>();

            for (const directory of ['config', 'config/sponge', 'mohist-config']) {
                const segments = directory.split('/');
                const parent = segments.length > 1 ? segments.slice(0, -1).join('/') : '';
                const name = segments[segments.length - 1];
                const parentEntries = parent ? directories.get(parent) : root;
                const parentEntry = parentEntries?.find((entry) => entry.name === name);
                if (!parentEntry || parentEntry.isFile || parentEntry.isSymlink) continue;
                const entries = await loadDirectory(uuid, `/${directory}`);
                directories.set(directory, entries);
            }

            const present = CONFIG_FILES.filter((file) => {
                const segments = file.path.split('/');
                const parentEntries =
                    segments.length === 1 ? root : directories.get(segments.slice(0, -1).join('/'));
                const parent = segments.slice(0, -1).join('/');
                return parentEntries?.some(
                    (entry) =>
                        entry.name === segments[segments.length - 1] && entry.isFile && !entry.isSymlink
                ) === true;
            });
            const loaded: Array<ConfigFile & { content: string }> = [];
            for (const file of present) {
                try {
                    loaded.push({ ...file, content: await getFileContents(uuid, file.path) });
                } catch (reason) {
                    if (!(isAxiosError(reason) && reason.response?.status === 404)) throw reason;
                }
            }
            if (requestId !== loadRequestRef.current) return;

            setFiles(loaded);
            setAvailable(true);
            const selected = loaded.find((file) => file.path === selectedPathRef.current) ?? loaded[0];
            selectedPathRef.current = selected?.path ?? '';
            setSelectedPath(selected?.path ?? '');
            setContent(selected?.content ?? '');
            setSavedContent(selected?.content ?? '');
        } catch (reason) {
            if (requestId !== loadRequestRef.current) return;
            setAvailable(false);
            setError(httpErrorToHuman(reason));
        } finally {
            if (requestId === loadRequestRef.current) setLoading(false);
        }
    }, [uuid]);

    useEffect(() => {
        void loadConfigs();
        return () => {
            loadRequestRef.current += 1;
        };
    }, [loadConfigs]);

    const selectFile = async (path: string) => {
        if (content !== savedContent && !window.confirm('Discard unsaved changes and open another file?')) return;
        const requestId = ++selectRequestRef.current;
        setLoadingFile(true);
        setError('');
        setMessage('');
        try {
            const value = await getFileContents(uuid, path);
            if (requestId !== selectRequestRef.current) return;
            selectedPathRef.current = path;
            setSelectedPath(path);
            setContent(value);
            setSavedContent(value);
        } catch (reason) {
            if (requestId !== selectRequestRef.current) return;
            setError(httpErrorToHuman(reason));
        } finally {
            if (requestId === selectRequestRef.current) setLoadingFile(false);
        }
    };

    const save = async (event: FormEvent) => {
        event.preventDefault();
        if (!selectedPath) return;
        setSaving(true);
        setError('');
        setMessage('');
        try {
            await saveFileContents(uuid, selectedPath, content);
            setSavedContent(content);
            setMessage(`${selectedPath} was saved. Restart the server if the settings require it.`);
        } catch (reason) {
            setError(httpErrorToHuman(reason));
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <Spinner centered />;

    return (
        <ServerContentBlock title='Minecraft Config Editor' icon={CodeIcon}>
            {available !== true ? (
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    {error || 'This addon is disabled or incompatible with this server.'}
                </div>
            ) : (
                <div className='space-y-4 p-6'>
                    <p className='text-sm text-gray-300'>
                        Edit supported configuration files in their original format. Changes are saved only when you
                        press Save; keep a backup before making advanced changes.
                    </p>
                    <div className='flex flex-wrap items-end gap-3'>
                        <label className='min-w-[16rem] flex-1 text-sm text-gray-200'>
                            Configuration file
                            <select
                                className='mt-2 w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50'
                                value={selectedPath}
                                onChange={(event) => void selectFile(event.target.value)}
                                disabled={files.length === 0 || saving || loadingFile}
                            >
                                {files.length === 0 && <option value=''>No supported files found</option>}
                                {files.map((file) => (
                                    <option key={file.path} value={file.path}>
                                        {file.path} ({file.format})
                                    </option>
                                ))}
                            </select>
                        </label>
                        <Button type='button' onClick={() => void loadConfigs()} disabled={saving}>
                            <RefreshIcon className='h-4 w-4' />
                            Reload files
                        </Button>
                    </div>
                    {error && (
                        <div role='alert' className='rounded-box border border-red-500/40 bg-red-900/20 p-3 text-sm text-red-100'>
                            {error}
                        </div>
                    )}
                    {message && (
                        <div role='status' className='rounded-box border border-green-500/40 bg-green-900/20 p-3 text-sm text-green-100'>
                            {message}
                        </div>
                    )}
                    {files.length === 0 ? (
                        <div className='rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                            No supported configuration files are present in this server.
                        </div>
                    ) : (
                        <form onSubmit={(event) => void save(event)} className='space-y-3'>
                            <textarea
                                aria-label={`${selectedPath} contents`}
                                className={textareaClass}
                                value={content}
                                onChange={(event) => setContent(event.target.value)}
                                spellCheck={false}
                            />
                            <div className='flex items-center justify-between gap-3'>
                                <span className='text-xs text-gray-400'>
                                    {content === savedContent ? 'No unsaved changes' : 'Unsaved changes'}
                                </span>
                                <Button type='submit' disabled={saving || loadingFile || content === savedContent}>
                                    {saving ? 'Saving...' : 'Save configuration'}
                                </Button>
                            </div>
                        </form>
                    )}
                </div>
            )}
        </ServerContentBlock>
    );
}
