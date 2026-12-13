import React, { FormEvent, useEffect, useState } from 'react';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { CloudDownloadIcon } from '@heroicons/react/outline';
import { Button } from '@/components/elements/button';
import { ServerContext } from '@/state/server';
import pullFile from '@/api/server/files/pullFile';
import useFlash from '@/plugins/useFlash';
import { getServerAddon } from '@/api/server/addons';
import { httpErrorToHuman } from '@/api/http';

const inputClass =
    'w-full rounded-component border border-gray-500 bg-gray-700 px-3 py-2 text-gray-50 placeholder-gray-300 focus:border-petal focus:outline-none';

const safeDirectory = (value: string): string | null => {
    const segments = value.trim().split('/').filter(Boolean);
    if (segments.some((segment) => segment === '.' || segment === '..' || /[\\\0-\x1f\x7f]/.test(segment))) {
        return null;
    }
    return `/${segments.join('/')}`;
};

const isSafeFilename = (value: string): boolean =>
    value.length > 0 &&
    value.length <= 255 &&
    value !== '.' &&
    value !== '..' &&
    !/[\\/\u0000-\u001f\u007f]/.test(value);

interface Props {
    addonId: string;
    title: string;
    defaultDirectory: string;
    description: string;
    filenamePlaceholder: string;
    forcedFilename?: string;
}

export default function FileDownloaderContainer({
    addonId,
    title,
    defaultDirectory,
    description,
    filenamePlaceholder,
    forcedFilename,
}: Props) {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [available, setAvailable] = useState<boolean | null>(null);
    const [availabilityError, setAvailabilityError] = useState('');
    const [url, setUrl] = useState('');
    const [directory, setDirectory] = useState(defaultDirectory);
    const [filename, setFilename] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        getServerAddon(uuid, addonId)
            .then(() => setAvailable(true))
            .catch((reason) => {
                setAvailable(false);
                setAvailabilityError(httpErrorToHuman(reason));
            });
    }, [uuid, addonId]);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setSubmitting(true);
        try {
            const parsed = new URL(url.trim());
            if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
                throw new Error('Downloads must use HTTPS and cannot contain embedded credentials.');
            }
            const safeName =
                forcedFilename || filename.trim() || parsed.pathname.split('/').filter(Boolean).pop() || '';
            if (!isSafeFilename(safeName)) {
                throw new Error('Enter a safe filename without path separators.');
            }
            const safeDestination = safeDirectory(directory);
            if (safeDestination === null) {
                throw new Error('The destination directory cannot contain traversal segments.');
            }
            await pullFile(uuid, parsed.toString(), safeDestination, safeName);
            addFlash({
                type: 'success',
                key: 'server-addons',
                message: `${safeName} was downloaded to ${safeDestination}.`,
            });
            setUrl('');
            setFilename('');
        } catch (reason) {
            addError({
                message: reason instanceof Error ? reason.message : 'Could not download this file.',
                key: 'server-addons',
            });
        } finally {
            setSubmitting(false);
        }
    };

    if (available === null) return <Spinner centered />;
    if (!available) {
        return (
            <ServerContentBlock title={title} icon={CloudDownloadIcon} showFlashKey='server-addons'>
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    {availabilityError || 'This addon is disabled or incompatible with this server.'}
                </div>
            </ServerContentBlock>
        );
    }

    return (
        <ServerContentBlock title={title} icon={CloudDownloadIcon} showFlashKey='server-addons'>
            <form onSubmit={(event) => void submit(event)} className='m-6 max-w-2xl space-y-4'>
                <p className='text-sm text-gray-300'>{description}</p>
                <label className='block text-sm text-gray-200'>
                    Direct HTTPS URL
                    <input
                        type='url'
                        className={`${inputClass} mt-1`}
                        value={url}
                        onChange={(event) => setUrl(event.target.value)}
                        placeholder='https://example.com/file.zip'
                        required
                        maxLength={2048}
                    />
                </label>
                <label className='block text-sm text-gray-200'>
                    Filename (optional)
                    <input
                        className={`${inputClass} mt-1`}
                        value={filename}
                        onChange={(event) => setFilename(event.target.value)}
                        placeholder={filenamePlaceholder}
                        maxLength={255}
                    />
                </label>
                <label className='block text-sm text-gray-200'>
                    Destination directory
                    <input
                        className={`${inputClass} mt-1`}
                        value={directory}
                        onChange={(event) => setDirectory(event.target.value)}
                        placeholder='/'
                        required
                    />
                </label>
                <Button type='submit' disabled={submitting || !url.trim()}>
                    {submitting ? 'Downloading...' : 'Download file'}
                </Button>
            </form>
        </ServerContentBlock>
    );
}
