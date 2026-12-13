import React, { FormEvent, useEffect, useState } from 'react';
import { PuzzleIcon } from '@heroicons/react/outline';
import { Button } from '@/components/elements/button';
import Spinner from '@/components/elements/Spinner';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import { ServerContext } from '@/state/server';
import getFileContents from '@/api/server/files/getFileContents';
import saveFileContents from '@/api/server/files/saveFileContents';
import { getServerAddon } from '@/api/server/addons';
import useFlash from '@/plugins/useFlash';
import { httpErrorToHuman } from '@/api/http';
import { isAxiosError } from 'axios';

const textareaClass =
    'min-h-[28rem] w-full rounded-component border border-gray-500 bg-gray-900 p-4 font-mono text-sm text-gray-100 focus:border-petal focus:outline-none';

const propertiesError = (reason: unknown): string => {
    if (isAxiosError(reason) && (reason.response?.status ?? 0) >= 500) {
        return 'The server node could not read server.properties. Check that Wings is running and connected to this panel, then retry.';
    }

    return httpErrorToHuman(reason);
};

export default function ServerPropertiesContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [content, setContent] = useState('');
    const [loading, setLoading] = useState(true);
    const [available, setAvailable] = useState<boolean | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [fileMissing, setFileMissing] = useState(false);

    useEffect(() => {
        let active = true;
        let addonAvailable = false;
        getServerAddon(uuid, 'server-properties')
            .then(() => {
                addonAvailable = true;
                if (active) setAvailable(true);
                return getFileContents(uuid, 'server.properties');
            })
            .then((file) => {
                if (active) setContent(file);
            })
            .catch((reason) => {
                if (!active) return;
                if (!addonAvailable) {
                    setAvailable(false);
                    setError(httpErrorToHuman(reason));
                    return;
                }
                if (isAxiosError(reason) && reason.response?.status === 404) {
                    setFileMissing(true);
                    setContent('');
                    return;
                }
                setError(propertiesError(reason));
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [uuid]);

    const retryLoad = async () => {
        setLoading(true);
        setError('');
        try {
            setContent(await getFileContents(uuid, 'server.properties'));
            setFileMissing(false);
        } catch (reason) {
            if (isAxiosError(reason) && reason.response?.status === 404) {
                setFileMissing(true);
                setContent('');
            } else {
                setError(propertiesError(reason));
            }
        } finally {
            setLoading(false);
        }
    };

    const save = async (event: FormEvent) => {
        event.preventDefault();
        setSaving(true);
        setError('');
        try {
            await saveFileContents(uuid, 'server.properties', content);
            setFileMissing(false);
            addFlash({
                type: 'success',
                key: 'server-properties',
                message: `server.properties was ${fileMissing ? 'created' : 'saved'}. Restart the server for changes to take effect.`,
            });
        } catch (reason) {
            const message = propertiesError(reason);
            setError(message);
            addError({ key: 'server-properties', message });
        } finally {
            setSaving(false);
        }
    };

    return (
        <ServerContentBlock title='Server Properties' icon={PuzzleIcon} showFlashKey='server-properties'>
            {loading || available === null ? (
                <Spinner centered />
            ) : !available ? (
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    {error || 'This addon is disabled or incompatible with this server.'}
                </div>
            ) : error && !content ? (
                <div className='m-6 space-y-3 rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                    <p>{error}</p>
                    <Button type='button' onClick={() => void retryLoad()} disabled={loading}>
                        Retry file access
                    </Button>
                </div>
            ) : (
                <form onSubmit={(event) => void save(event)} className='relative space-y-4 p-6'>
                    <SpinnerOverlay visible={saving} />
                    <p className='text-sm text-gray-300'>
                        Edit the server.properties file directly. Preserve the Java properties format; restart the
                        server after saving for changes to take effect.
                    </p>
                    {fileMissing && (
                        <div className='rounded-box border border-yellow-500/40 bg-yellow-900/20 p-4 text-sm text-yellow-100'>
                            This server does not have a <code>server.properties</code> file yet. Saving will create it.
                        </div>
                    )}
                    {error && (
                        <div className='rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                            {error}
                        </div>
                    )}
                    <textarea
                        aria-label='server.properties contents'
                        className={textareaClass}
                        value={content}
                        onChange={(event) => setContent(event.target.value)}
                        spellCheck={false}
                    />
                    <div className='flex justify-end'>
                        <Button type='submit' disabled={saving}>
                            {saving ? 'Saving...' : 'Save properties'}
                        </Button>
                    </div>
                </form>
            )}
        </ServerContentBlock>
    );
}
