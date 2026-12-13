import React, { useEffect } from 'react';
import classNames from 'classnames';
import MessageBox from '@/components/MessageBox';
import Portal from '@/components/elements/Portal';
import { useStoreState, useStoreActions } from 'easy-peasy';

type Props = Readonly<{
    byKey?: string;
    className?: string;
}>;

const FlashMessageRender = ({ byKey, className }: Props) => {
    const flashes = useStoreState((state) =>
        state.flashes.items.filter((flash) => (byKey ? flash.key === byKey : true))
    );

    const clearFlashes = useStoreActions((actions) => actions.flashes.clearFlashes);

    useEffect(() => {
        if (flashes.length > 0) {
            const timeoutId = setTimeout(() => {
                clearFlashes(byKey);
            }, 6000);
            return () => clearTimeout(timeoutId);
        }
        return () => {};
    }, [flashes, clearFlashes, byKey]);

    return flashes.length ? (
        <Portal>
            <div
                className={classNames(
                    'pointer-events-none fixed bottom-0 right-0 z-50 flex max-h-[50vh] w-full flex-col items-end gap-2 overflow-y-auto p-4',
                    className
                )}
                aria-live='polite'
            >
                {flashes.map((flash, index) => (
                    <React.Fragment key={flash.id || flash.type + flash.message}>
                        <MessageBox type={flash.type} title={flash.title}>
                            {flash.message}
                        </MessageBox>
                    </React.Fragment>
                ))}
            </div>
        </Portal>
    ) : null;
};

export default FlashMessageRender;
