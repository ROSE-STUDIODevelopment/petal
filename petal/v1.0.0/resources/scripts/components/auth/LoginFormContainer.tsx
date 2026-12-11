import React, { forwardRef, useEffect, useState } from 'react';
import { Form } from 'formik';
import { ApplicationStore } from '@/state';
import { useStoreState } from 'easy-peasy';
import { SupportIcon } from '@heroicons/react/outline';
import { FaDiscord } from 'react-icons/fa';
import Markdown from 'markdown-to-jsx';
import FlashMessageRender from '@/components/FlashMessageRender';
import tw from 'twin.macro';
import { useTranslation } from 'react-i18next';
import BrandLogo from '@/components/elements/BrandLogo';

type Props = React.DetailedHTMLProps<React.FormHTMLAttributes<HTMLFormElement>, HTMLFormElement> & {
    title?: string;
};

export default forwardRef<HTMLFormElement, Props>(({ title, ...props }, ref) => {
    const { t } = useTranslation('petal/auth');
    const [guildData, setGuildData] = useState<{ instant_invite: string } | null>(null);

    const name = useStoreState((state: ApplicationStore) => state.settings.data!.name);
    const copyright = useStoreState((state: ApplicationStore) => state.settings.data!.petal.advanced.copyright);
    const { logo, logoLight, logoHeight, fullLogo, discord, support } = useStoreState(
        (state: ApplicationStore) => state.settings.data!.petal.general
    );

    const { loginLayout, socialPosition, logoPosition } = useStoreState(
        (state: ApplicationStore) => state.settings.data!.petal.layout
    );
    const petalLoginLayout = useStoreState(
        (state: ApplicationStore) => state.settings.data!.petal.theme?.login_layout
    );

    const darkMode = localStorage.getItem('darkMode') === 'true';

    useEffect(() => {
        const fetchData = async () => {
            try {
                const response = await fetch(`https://discord.com/api/guilds/${discord}/widget.json`);

                if (!response.ok) {
                    throw new Error('Failed to fetch guild data');
                }

                const data = await response.json();
                setGuildData(data);
            } catch (error) {
                console.error('Error fetching guild data:', error);
            }
        };

        fetchData();
    }, []);

    return (
        <div className={'my-auto lg:mx-auto'}>
            <FlashMessageRender css={tw`mb-2 px-1`} />
            <Form {...props} ref={ref}>
                <div
                    data-petal-login-layout={petalLoginLayout}
                    className={`max-w-[450px] w-screen lg:p-6 p-5 ${
                        loginLayout === 'default' ? 'bg-gray-700 rounded-box' : ''
                    }`}
                >
                    {logoPosition === 'bottom' && (
                        <div className='flex gap-x-2 items-center font-semibold text-lg text-gray-50 pb-5'>
                            <BrandLogo
                                src={darkMode ? logoLight : logo}
                                name={name}
                                height={logoHeight}
                                showName={!fullLogo}
                            />
                        </div>
                    )}
                    {title && <h2 css={tw`text-lg text-gray-50 font-medium mb-3`}>{title}</h2>}
                    {props.children}

                    {socialPosition === 'bottom' && (
                        <div className={'flex justify-center gap-x-6 mt-5'}>
                            {discord && (
                                <a href={guildData?.instant_invite}>
                                    <FaDiscord /> Discord
                                </a>
                            )}
                            {support && (
                                <a
                                    className={'flex gap-x-1 items-center duration-300 hover:text-gray-100'}
                                    href={support}
                                >
                                    <SupportIcon className={'w-5'} />
                                    {t('support')}
                                </a>
                            )}
                        </div>
                    )}
                </div>
            </Form>
            <div className={'mt-4'}>
                <p css={tw`text-center text-neutral-300 text-xs`}>
                    <a
                        rel={'noopener nofollow noreferrer'}
                        href={'https://pterodactyl.io'}
                        target={'_blank'}
                        css={tw`no-underline text-neutral-300 hover:text-neutral-100`}
                    >
                        Pterodactyl&reg;
                    </a>
                    &nbsp;&copy; 2015 - {new Date().getFullYear()}
                </p>
                <p css={tw`text-center text-neutral-300 text-xs`}>
                    <Markdown>{copyright || 'Petal'}</Markdown>
                </p>
            </div>
        </div>
    );
});
