import axios from 'axios';
import React, { useEffect, useRef, useState } from 'react';
import { PhotographIcon } from '@heroicons/react/outline';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import { Button } from '@/components/elements/button';
import { ServerContext } from '@/state/server';
import getFileUploadUrl from '@/api/server/files/getFileUploadUrl';
import { getServerAddon } from '@/api/server/addons';
import useFlash from '@/plugins/useFlash';
import { httpErrorToHuman } from '@/api/http';

export default function MinecraftIconContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const fileInput = useRef<HTMLInputElement>(null);
    const { addError, addFlash } = useFlash();
    const [available, setAvailable] = useState<boolean | null>(null);
    const [availabilityError, setAvailabilityError] = useState('');
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        getServerAddon(uuid, 'minecraft-icon')
            .then(() => setAvailable(true))
            .catch((reason) => {
                setAvailable(false);
                setAvailabilityError(httpErrorToHuman(reason));
            });
    }, [uuid]);

    const upload = async (file?: File) => {
        if (!file) return;
        if (file.type !== 'image/png' || file.size > 1024 * 1024) {
            addError({ key: 'server-addons', message: 'Choose a PNG image no larger than 1 MB.' });
            return;
        }

        setUploading(true);
        try {
            const image = await createImageBitmap(file);
            const validDimensions = image.width === 64 && image.height === 64;
            image.close();
            if (!validDimensions) {
                throw new Error('Minecraft server icons must be exactly 64 by 64 pixels.');
            }

            if (!window.confirm('Replace the current server-icon.png with this image?')) return;
            const uploadUrl = await getFileUploadUrl(uuid);
            const iconFile = new File([file], 'server-icon.png', { type: 'image/png' });
            await axios.post(
                uploadUrl,
                { files: iconFile },
                {
                    headers: { 'Content-Type': 'multipart/form-data' },
                    params: { directory: '/' },
                }
            );
            addFlash({
                key: 'server-addons',
                type: 'success',
                message: 'server-icon.png was uploaded. Restart the server to apply the icon.',
            });
        } catch (reason) {
            addError({
                key: 'server-addons',
                message: reason instanceof Error ? reason.message : 'Could not upload the server icon.',
            });
        } finally {
            setUploading(false);
            if (fileInput.current) fileInput.current.value = '';
        }
    };

    if (available === null) return <Spinner centered />;

    return (
        <ServerContentBlock title='Minecraft Server Icon' icon={PhotographIcon} showFlashKey='server-addons'>
            {!available ? (
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    {availabilityError || 'This addon is disabled or incompatible with this server.'}
                </div>
            ) : (
                <div className='relative m-6 max-w-2xl space-y-4 rounded-box border border-gray-500 bg-gray-700 p-5'>
                    <SpinnerOverlay visible={uploading} />
                    <p className='text-sm text-gray-300'>
                        Select a 64 by 64 pixel PNG from your computer. It will be uploaded to the server root as
                        <code> server-icon.png</code>.
                    </p>
                    <input
                        ref={fileInput}
                        type='file'
                        accept='image/png'
                        className='block w-full text-sm text-gray-200 file:mr-4 file:rounded-component file:border-0 file:bg-gray-600 file:px-4 file:py-2 file:text-gray-100'
                        onChange={(event) => void upload(event.currentTarget.files?.[0])}
                        disabled={uploading}
                    />
                    <Button onClick={() => fileInput.current?.click()} disabled={uploading}>
                        {uploading ? 'Uploading...' : 'Choose PNG from computer'}
                    </Button>
                </div>
            )}
        </ServerContentBlock>
    );
}
