import React, { FormEvent, useEffect, useState } from 'react';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { DuplicateIcon } from '@heroicons/react/outline';
import { Button } from '@/components/elements/button';
import { ServerContext } from '@/state/server';
import http from '@/api/http';
import useFlash from '@/plugins/useFlash';
import { getServerAddon } from '@/api/server/addons';

export default function ServerDuplicatorContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [available, setAvailable] = useState<boolean | null>(null);
    const [name, setName] = useState('');
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        getServerAddon(uuid, 'server-duplicator')
            .then(() => setAvailable(true))
            .catch(() => setAvailable(false));
    }, [uuid]);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!window.confirm('Create a new server with the same egg, Docker image, and resource limits?')) return;
        setCreating(true);
        try {
            const { data } = await http.post(`/api/client/servers/${uuid}/addons/server-duplicator`, { name });
            addFlash({
                type: 'success',
                key: 'server-addons',
                message: `${data.name} was created.`,
            });
            setName('');
        } catch (reason: any) {
            addError({
                message: reason?.response?.data?.message || reason?.message || 'Could not create the duplicate server.',
                key: 'server-addons',
            });
        } finally {
            setCreating(false);
        }
    };

    if (available === null) return <Spinner centered />;
    if (!available) {
        return (
            <ServerContentBlock title='Server Duplicator' icon={DuplicateIcon} showFlashKey='server-addons'>
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    This addon is disabled or incompatible with this server.
                </div>
            </ServerContentBlock>
        );
    }

    return (
        <ServerContentBlock title='Server Duplicator' icon={DuplicateIcon} showFlashKey='server-addons'>
            <form onSubmit={(event) => void submit(event)} className='m-6 max-w-xl space-y-4'>
                <p className='text-sm text-gray-300'>
                    Create a separate server with the same egg, startup, Docker image, environment variables,
                    and resource limits. Existing files and databases are not copied.
                </p>
                <label className='block text-sm text-gray-200'>
                    New server name
                    <input
                        className='mt-2 w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50'
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        maxLength={40}
                        pattern='[A-Za-z0-9 _.-]+'
                        required
                    />
                </label>
                <Button type='submit' disabled={creating || !name.trim()}>
                    {creating ? 'Creating...' : 'Create duplicate'}
                </Button>
            </form>
        </ServerContentBlock>
    );
}
