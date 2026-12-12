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

const textareaClass =
    'min-h-[28rem] w-full rounded-component border border-gray-500 bg-gray-900 p-4 font-mono text-sm text-gray-100 focus:border-petal focus:outline-none';

export default function ServerPropertiesContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [content, setContent] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        Promise.all([getServerAddon(uuid, 'server-properties'), getFileContents(uuid, '/server.properties')])
            .then(([, file]) => {
                if (active) setContent(file);
            })
            .catch((reason) => {
                if (active) setError(reason instanceof Error ? reason.message : 'Could not load server.properties.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [uuid]);

    const save = async (event: FormEvent) => {
        event.preventDefault();
        setSaving(true);
        setError('');
        try {
            await saveFileContents(uuid, '/server.properties', content);
            addFlash({
                type: 'success',
                key: 'server-properties',
                message: 'server.properties was saved. Restart the server for changes to take effect.',
            });
        } catch (reason) {
            const message = reason instanceof Error ? reason.message : 'Could not save server.properties.';
            setError(message);
            addError({ key: 'server-properties', message });
        } finally {
            setSaving(false);
        }
    };

    return (
        <ServerContentBlock title='Server Properties' icon={PuzzleIcon} showFlashKey='server-properties'>
            {loading ? (
                <Spinner centered />
            ) : error && !content ? (
                <div className='m-6 rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                    {error}
                </div>
            ) : (
                <form onSubmit={(event) => void save(event)} className='relative space-y-4 p-6'>
                    <SpinnerOverlay visible={saving} />
                    <p className='text-sm text-gray-300'>
                        Edit the server.properties file directly. Preserve the Java properties format; restart the
                        server after saving for changes to take effect.
                    </p>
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
