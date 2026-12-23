import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, } from 'react';
import { Computer } from '@bitcoin-computer/lib';
import { networks, Psbt } from '@bitcoin-computer/nakamotojs';
import { broadcastTx } from './broadcast';
import { WalletClient } from './client';
import { clearStoredConnection, connectionFrom, readStoredConnection, writeStoredConnection, } from './connection';
import { plainJson } from './PreSignView';
import { finalizePsbt, initPsbtEcc, txHexToPsbt } from './psbt';
import { CLOSED, } from './protocol';
const WalletSessionContext = createContext(null);
export function useWalletSession() {
    return useContext(WalletSessionContext);
}
export function useWalletConnected() {
    return useWalletSession()?.connected ?? false;
}
function waitForFrame(iframeRef, client) {
    return new Promise((resolve, reject) => {
        const started = Date.now();
        const wait = () => {
            const frame = iframeRef.current;
            if (frame?.contentWindow) {
                client.attach(frame);
                resolve();
                return;
            }
            if (Date.now() - started > 5000) {
                reject(new Error('The wallet did not open.'));
                return;
            }
            requestAnimationFrame(wait);
        };
        requestAnimationFrame(wait);
    });
}
export function WalletSessionProvider({ config, children, }) {
    const clientRef = useRef(null);
    if (clientRef.current === null || clientRef.current.walletOrigin !== config.WALLET_ORIGIN) {
        clientRef.current?.close();
        clientRef.current = new WalletClient({ walletOrigin: config.WALLET_ORIGIN });
    }
    const client = clientRef.current;
    const iframeRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [address, setAddress] = useState(() => readStoredConnection(config.CHAIN, config.NETWORK)?.address);
    const [publicKey, setPublicKey] = useState(() => readStoredConnection(config.CHAIN, config.NETWORK)?.publicKey);
    const ready = useRef(null);
    const generation = useRef(0);
    const closeDrawer = useCallback(() => {
        generation.current += 1;
        client.cancel();
        setOpen(false);
    }, [client]);
    useEffect(() => {
        window.addEventListener('message', client.handleMessage);
        return () => {
            window.removeEventListener('message', client.handleMessage);
        };
    }, [client]);
    useEffect(() => {
        const frame = iframeRef.current;
        if (frame)
            client.attach(frame);
    }, [client]);
    // The stored pair is only dropped when the drawer says it no longer belongs to the wallet.
    // The app sends its pair, and the drawer answers only whether it matches.
    const checkStored = useCallback(async () => {
        const stored = readStoredConnection(config.CHAIN, config.NETWORK);
        if (!stored)
            return;
        try {
            const result = (await client.request('checkConnection', stored));
            if (result?.matches !== false)
                return;
            const now = readStoredConnection(config.CHAIN, config.NETWORK);
            if (!now || now.address !== stored.address || now.publicKey !== stored.publicKey)
                return;
            clearStoredConnection();
            setAddress(undefined);
            setPublicKey(undefined);
        }
        catch {
            // The drawer closed or did not answer. The stored pair stays as it is.
        }
    }, [client, config.CHAIN, config.NETWORK]);
    useEffect(() => {
        void checkStored();
    }, [checkStored]);
    useEffect(() => {
        client.onVaultChanged = () => void checkStored();
        return () => {
            client.onVaultChanged = null;
        };
    }, [client, checkStored]);
    const ensureOpen = useCallback(() => {
        const ticket = generation.current + 1;
        generation.current = ticket;
        setOpen(true);
        if (!ready.current) {
            const pending = waitForFrame(iframeRef, client).then(() => undefined, (error) => {
                ready.current = null;
                throw error;
            });
            ready.current = pending;
        }
        const frameReady = ready.current;
        return frameReady.then(() => new Promise((resolve, reject) => {
            requestAnimationFrame(() => {
                if (generation.current !== ticket)
                    reject(new Error(CLOSED));
                else
                    resolve();
            });
        }));
    }, [client]);
    const remember = useCallback((next) => {
        const connection = connectionFrom(next, config.CHAIN, config.NETWORK);
        if (!connection)
            throw new Error('The wallet returned no address.');
        writeStoredConnection(connection, config.CHAIN, config.NETWORK);
        setAddress(connection.address);
        setPublicKey(connection.publicKey);
    }, [config.CHAIN, config.NETWORK]);
    const connect = useCallback(async () => {
        try {
            await ensureOpen();
            const result = (await client.request('getAddresses'));
            remember(result);
        }
        catch (error) {
            if (!(error instanceof Error) || error.message !== CLOSED)
                throw error;
        }
        finally {
            closeDrawer();
        }
    }, [client, closeDrawer, ensureOpen, remember]);
    const disconnect = useCallback(async () => {
        try {
            if (open) {
                await ensureOpen();
                await client.request('disconnect');
            }
        }
        catch {
            // The drawer may already be gone. The app still forgets the address.
        }
        clearStoredConnection();
        setAddress(undefined);
        setPublicKey(undefined);
        closeDrawer();
    }, [client, closeDrawer, ensureOpen, open]);
    const signPsbt = useCallback(async (params) => {
        if (!address)
            throw new Error('Connect the wallet first.');
        await ensureOpen();
        try {
            const result = (await client.request('signPsbt', {
                psbt: params.psbt,
                signInputs: {
                    [address]: params.signInputs ?? inputIndexes(params.psbt, config.CHAIN, config.NETWORK),
                },
                broadcast: params.broadcast === true,
                effect: params.effect === undefined ? undefined : plainJson(params.effect),
                build: params.build,
            }));
            if (!result?.psbt)
                throw new Error('The wallet did not return a signed PSBT.');
            return result;
        }
        catch (error) {
            if (error instanceof Error && error.message === 'No inputs for this address.') {
                clearStoredConnection();
                setAddress(undefined);
                setPublicKey(undefined);
            }
            throw error;
        }
        finally {
            closeDrawer();
        }
    }, [address, client, closeDrawer, config.CHAIN, config.NETWORK, ensureOpen]);
    const signAndBroadcast = useCallback(async (txHex, effect, build) => {
        const network = networks.getNetwork(config.CHAIN, config.NETWORK);
        const psbt = txHexToPsbt(txHex, network);
        const signed = await signPsbt({ psbt, effect, build, broadcast: false });
        const raw = finalizePsbt(signed.psbt, network);
        const tx = Computer.txFromHex({ hex: raw.hex });
        const txId = await broadcastTx(config, raw.hex);
        return { txId, outRevs: tx.outRevs };
    }, [config, signPsbt]);
    const value = useMemo(() => ({
        config,
        connected: Boolean(address && publicKey),
        address,
        publicKey,
        connect,
        disconnect,
        signPsbt,
        signAndBroadcast,
    }), [address, config, connect, disconnect, publicKey, signAndBroadcast, signPsbt]);
    return (_jsxs(WalletSessionContext.Provider, { value: value, children: [children, open ? (_jsx("div", { className: "fixed inset-0 z-50 flex justify-end bg-black/40", children: _jsx("button", { type: "button", "aria-label": "Close wallet", className: "absolute inset-0 cursor-default", onClick: closeDrawer }) })) : null, _jsx("iframe", { ref: iframeRef, title: "Wallet", src: client.drawerUrl(), "aria-hidden": open ? undefined : true, className: open
                    ? 'fixed inset-y-0 right-0 z-50 h-full w-full max-w-md border-0 bg-white'
                    : 'pointer-events-none fixed top-0 left-0 h-px w-px overflow-hidden opacity-0' })] }));
}
function inputIndexes(psbtBase64, chain, networkName) {
    initPsbtEcc();
    const network = networks.getNetwork(chain, networkName);
    const psbt = Psbt.fromBase64(psbtBase64, { network });
    return psbt.txInputs.map((_input, index) => index);
}
