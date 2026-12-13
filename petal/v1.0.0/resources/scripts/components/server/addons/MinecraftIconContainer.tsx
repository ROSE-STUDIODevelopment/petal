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

const resizeIcon = async (file: File): Promise<File> => {
    if (file.type !== 'image/png' || file.size > 10 * 1024 * 1024) {
        throw new Error('Choose a PNG image no larger than 10 MB.');
    }

    const image = await createImageBitmap(file);
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const context = canvas.getContext('2d');
        if (!context) {
            throw new Error('Could not prepare the image for upload.');
        }

        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, 64, 64);

        const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((result) => {
                if (result) {
                    resolve(result);
                } else {
                    reject(new Error('Could not resize the selected image.'));
                }
            }, 'image/png');
        });

        return new File([blob], 'server-icon.png', { type: 'image/png' });
    } finally {
        image.close();
    }
};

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

        setUploading(true);
        try {
            const iconFile = await resizeIcon(file);
            if (!window.confirm('Replace the current server-icon.png with this image?')) return;
            const uploadUrl = await getFileUploadUrl(uuid);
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
                        Select a PNG image (up to 10 MB). It will be resized to 64 by 64 pixels and uploaded to the
                        server root as <code> server-icon.png</code>.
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
