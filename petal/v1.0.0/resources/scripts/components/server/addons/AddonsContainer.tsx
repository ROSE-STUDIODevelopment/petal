import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { PuzzleIcon, CheckCircleIcon } from '@heroicons/react/outline';
import { ServerContext } from '@/state/server';
import { getServerAddons, ServerAddon } from '@/api/server/addons';
import { addonLinks } from '@/routers/addonLinks';

export default function AddonsContainer() {
    const serverId = ServerContext.useStoreState((state) => state.server.data!.id);
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const [addons, setAddons] = useState<ServerAddon[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        getServerAddons(uuid)
            .then(setAddons)
            .catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load addons.'))
            .finally(() => setLoading(false));
    }, [uuid]);

    return (
        <ServerContentBlock title='Addons' icon={PuzzleIcon} showFlashKey='server-addons'>
            {loading ? (
                <Spinner centered />
            ) : error ? (
                <div className='m-6 rounded-box border border-red-500/40 bg-red-900/20 p-4 text-sm text-red-100'>
                    {error}
                </div>
            ) : addons.length === 0 ? (
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    No addons are enabled for this server.
                </div>
            ) : (
                <div className='grid gap-4 p-6 md:grid-cols-2 xl:grid-cols-3'>
                    {addons.map((addon) => {
                        const link = addonLinks.find((item) => item.id === addon.id);
                        if (!link) return null;

                        return (
                            <Link
                                key={addon.id}
                                to={`/server/${serverId}${link.path}`}
                                className='rounded-box border border-gray-500 bg-gray-700 p-5 transition hover:border-petal'
                            >
                                <div className='flex items-start justify-between gap-3'>
                                    <PuzzleIcon className='h-6 w-6 text-petal' />
                                    <span className='inline-flex items-center gap-1 rounded-full bg-green-500/10 px-2 py-1 text-xs text-green-300'>
                                        <CheckCircleIcon className='h-4 w-4' /> Enabled
                                    </span>
                                </div>
                                <h2 className='mt-4 text-lg font-semibold text-gray-50'>{addon.name}</h2>
                                <p className='mt-2 text-sm text-gray-300'>{addon.description}</p>
                            </Link>
                        );
                    })}
                </div>
            )}
        </ServerContentBlock>
    );
}
