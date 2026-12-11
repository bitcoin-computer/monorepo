import { jsx as _jsx } from "react/jsx-runtime";
import { useMemo } from 'react';
import { ComputerContext } from '../ComputerContext';
import { readAppConfig } from './app-config';
import { computerForSession } from './computer';
import { useWalletSession, WalletSessionProvider } from './WalletSession';
function ComputerFromSession({ config, children, }) {
    const session = useWalletSession();
    const computer = useMemo(() => computerForSession(config, session), [config, session]);
    return _jsx(ComputerContext.Provider, { value: computer, children: children });
}
/** Wallet drawer plus a watch-only computer. The app does not keep a seed. */
export function AppProviders({ children }) {
    const loaded = useMemo(() => {
        try {
            return { config: readAppConfig() };
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Invalid configuration.';
            return { message };
        }
    }, []);
    if (!loaded.config)
        return _jsx("p", { role: "alert", children: loaded.message });
    const config = loaded.config;
    return (_jsx(WalletSessionProvider, { config: config, children: _jsx(ComputerFromSession, { config: config, children: children }) }));
}
