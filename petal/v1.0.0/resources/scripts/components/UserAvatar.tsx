import * as React from 'react';
import { useState } from 'react';
import { useStoreState } from 'easy-peasy';
import Md5 from 'md5';
import { ApplicationStore } from '@/state';
import Avatar from '@/components/Avatar';

interface Props {
    email?: string;
    user?: string;
    uuid?: string;
    width?: string;
    rounded?: string;
}

export default ({ email, user, uuid, width, rounded }: Props) => {
    const [failedSource, setFailedSource] = useState<string | null>(null);
    const profileType = useStoreState((state: ApplicationStore) => state.settings.data!.petal.advanced.profileType);
    const username = useStoreState((state) => state.user.data?.username);
    const useremail = useStoreState((state) => state.user.data?.email);
    const seed = encodeURIComponent(user || username || 'user');
    const image = (src: string) =>
        failedSource === src ? (
            <Avatar.User size={width} />
        ) : (
            <img
                src={src}
                width={width || '32px'}
                className={rounded || 'rounded-full'}
                alt='User avatar'
                onError={() => setFailedSource(src)}
            />
        );

    return profileType === 'boring' ? (
        <div
            className={`${rounded ? rounded : 'rounded-full'} overflow-hidden flex items-center`}
            css={`
                width: ${width ? width : '32px'};
            `}
        >
            {uuid ? <Avatar name={uuid} size={width} /> : <Avatar.User size={width} />}
        </div>
    ) : profileType === 'gravatar' ? (
        image(`https://www.gravatar.com/avatar/${Md5(String(email || useremail || ''))}?d=identicon`)
    ) : profileType === 'avataaars' ? (
        image(`https://api.dicebear.com/9.x/big-ears-neutral/svg?seed=${seed}`)
    ) : profileType === 'bottts' ? (
        image(`https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${seed}`)
    ) : profileType === 'identicon' ? (
        image(`https://api.dicebear.com/9.x/identicon/svg?seed=${seed}`)
    ) : profileType === 'initials' ? (
        image(`https://api.dicebear.com/9.x/initials/svg?seed=${seed}`)
    ) : profileType === 'thumbs' ? (
        image(`https://api.dicebear.com/9.x/thumbs/svg?seed=${seed}`)
    ) : profileType === 'glass' ? (
        image(`https://api.dicebear.com/9.x/glass/svg?seed=${seed}`)
    ) : profileType === 'toon-head' ? (
        image(`https://api.dicebear.com/9.x/toon-head/svg?seed=${seed}`)
    ) : profileType === 'dylan' ? (
        image(`https://api.dicebear.com/9.x/dylan/svg?seed=${seed}`)
    ) : profileType === 'big-smile' ? (
        image(`https://api.dicebear.com/9.x/big-smile/svg?seed=${seed}`)
    ) : (
        <></>
    );
};
