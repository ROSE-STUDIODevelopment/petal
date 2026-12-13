import getWebsocketToken from '@/api/server/getWebsocketToken';
import { Websocket } from '@/plugins/Websocket';

export type ServerPowerAction = 'start' | 'restart' | 'stop';

export default async (server: string, action: ServerPowerAction): Promise<void> => {
    const { token, socket: url } = await getWebsocketToken(server);
    const instance = new Websocket();

    await new Promise<void>((resolve, reject) => {
        let settled = false;
        let closeTimer: number | undefined;

        const cleanup = () => {
            window.clearTimeout(timeout);
            if (closeTimer !== undefined) window.clearTimeout(closeTimer);
            instance.removeListener('auth success', onAuthenticated);
            instance.removeListener('jwt error', onJwtError);
            instance.removeListener('SOCKET_CONNECT_ERROR', onConnectError);
            instance.removeListener('SOCKET_ERROR', onSocketError);
            instance.removeListener('SOCKET_CLOSE', onSocketClose);
            instance.removeListener('daemon error', onDaemonError);
        };

        const fail = (error: Error) => {
            if (settled) return;
            settled = true;
            cleanup();
            instance.close();
            reject(error);
        };

        const onAuthenticated = () => {
            if (settled) return;
            instance.send('set state', action);
            closeTimer = window.setTimeout(() => {
                if (settled) return;
                settled = true;
                cleanup();
                instance.close();
                resolve();
            }, 250);
        };
        const onJwtError = (message: string) => fail(new Error(message || 'The server rejected websocket authentication.'));
        const onConnectError = () => fail(new Error('Could not connect to the server websocket.'));
        const onSocketError = () => fail(new Error('The server websocket connection failed.'));
        const onSocketClose = () => fail(new Error('The server websocket closed before the power action was sent.'));
        const onDaemonError = (message: unknown) =>
            fail(new Error(typeof message === 'string' ? message : 'The server rejected the power action.'));

        const timeout = window.setTimeout(
            () => fail(new Error('Timed out while connecting to the server websocket.')),
            15000
        );

        instance.once('auth success', onAuthenticated);
        instance.once('jwt error', onJwtError);
        instance.once('SOCKET_CONNECT_ERROR', onConnectError);
        instance.once('SOCKET_ERROR', onSocketError);
        instance.once('SOCKET_CLOSE', onSocketClose);
        instance.once('daemon error', onDaemonError);
        instance.setToken(token).connect(url);
    });
};
