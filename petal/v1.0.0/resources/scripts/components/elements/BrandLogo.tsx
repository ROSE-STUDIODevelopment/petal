import React, { useState } from 'react';

interface Props {
    src: string;
    name: string;
    height: number;
    showName?: boolean;
}

export default ({ src, name, height, showName = false }: Props) => {
    const [failedSource, setFailedSource] = useState<string | null>(null);
    const failed = failedSource === src;

    return (
        <>
            {!failed && (
                <img
                    src={src}
                    alt={showName ? '' : `${name} logo`}
                    aria-hidden={showName}
                    style={{ height: `${height}px`, width: 'auto' }}
                    onError={() => setFailedSource(src)}
                />
            )}
            {(showName || failed) && <span>{name}</span>}
        </>
    );
};
