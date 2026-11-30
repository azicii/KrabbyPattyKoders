import { useEffect, useState } from 'react';
import { ShieldAlert, Mail, RefreshCw, LogOut } from 'lucide-react';

export interface SuspensionInfo {
    suspensionEndsAt: string;
    serverTimeUtc: string;
}

interface SuspensionScreenProps {
    suspension: SuspensionInfo;
    isDark: boolean;
    checking: boolean;
    error?: string;
    onCheckStatus: () => void;
    onLogout: () => void;
}

export function SuspensionScreen({
    suspension,
    isDark,
    checking,
    error,
    onCheckStatus,
    onLogout
}: SuspensionScreenProps) {

    const [remaining, setRemaining] = useState(0);

    useEffect(() => {
        const initialRemaining = Math.max(
            0,
            Date.parse(suspension.suspensionEndsAt) -
            Date.parse(suspension.serverTimeUtc)
        );

        const startedAt = performance.now();

        const update = () => {
            setRemaining(Math.max(
                0,
                initialRemaining -
                (performance.now() - startedAt)
            ));
        };

        update();

        const timer = window.setInterval(update, 1000);

        return () => window.clearInterval(timer);

    }, [
        suspension.suspensionEndsAt,
        suspension.serverTimeUtc
    ]);

    const totalSeconds = Math.ceil(remaining / 1000);

    const units = [
        {
            label: 'Days',
            value: Math.floor(totalSeconds / 86400)
        },
        {
            label: 'Hours',
            value: Math.floor(totalSeconds / 3600) % 24
        },
        {
            label: 'Min',
            value: Math.floor(totalSeconds / 60) % 60
        },
        {
            label: 'Sec',
            value: totalSeconds % 60
        }
    ];

    const panel = isDark
        ? 'bg-slate-800 border-slate-700'
        : 'bg-white border-slate-200';

    const muted = isDark
        ? 'text-slate-400'
        : 'text-slate-500';

    return (
        <main
            className={`min-h-[100dvh] flex items-center justify-center px-6 ${
                isDark
                    ? 'bg-slate-950 text-slate-100'
                    : 'bg-slate-50 text-slate-900'
            }`}
            style={{
                paddingTop: 'calc(env(safe-area-inset-top, 0px) + 32px)',
                paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 32px)'
            }}
        >
            <div className="w-full max-w-sm mx-auto text-center">

                <h2 className="text-2xl font-bold text-sky-500 mb-10">
                    Picability
                </h2>

                <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-rose-500/10 flex items-center justify-center">
                    <ShieldAlert className="w-10 h-10 text-rose-500" />
                </div>

                <h1 className="text-3xl font-bold mb-3">
                    Account suspended
                </h1>

                <p className={`text-sm leading-relaxed mb-8 ${muted}`}>
                    Your account has been temporarily suspended.
                    Access to Picability is restricted until your
                    suspension ends.
                </p>

                <div className={`rounded-2xl border p-5 mb-6 ${panel}`}>

                    <p className={`text-sm mb-4 ${muted}`}>
                        Time remaining
                    </p>

                    <div className="grid grid-cols-4 gap-2">
                        {units.map(unit => (
                            <div
                                key={unit.label}
                                className={`rounded-xl py-3 ${
                                    isDark
                                        ? 'bg-slate-900'
                                        : 'bg-slate-100'
                                }`}
                            >
                                <div className="text-2xl font-bold tabular-nums text-sky-500">
                                    {String(unit.value).padStart(2, '0')}
                                </div>

                                <div className={`text-xs mt-1 ${muted}`}>
                                    {unit.label}
                                </div>
                            </div>
                        ))}
                    </div>

                    <p className={`text-xs mt-5 ${muted}`}>
                        Suspension ends
                    </p>

                    <p className="text-sm font-medium mt-1">
                        {new Date(
                            suspension.suspensionEndsAt
                        ).toLocaleString()}
                    </p>

                    {remaining === 0 && (
                        <p className="text-sm text-sky-500 mt-4">
                            Waiting for account status confirmation.
                        </p>
                    )}
                </div>

                {error && (
                    <p
                        role="alert"
                        className="text-sm text-rose-500 mb-4"
                    >
                        {error}
                    </p>
                )}

                <button
                    type="button"
                    onClick={onCheckStatus}
                    disabled={checking}
                    className="w-full rounded-xl bg-sky-600 text-white font-semibold py-3 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                    <RefreshCw
                        className={`w-4 h-4 ${
                            checking ? 'animate-spin' : ''
                        }`}
                    />
                    {checking
                        ? 'Checking account...'
                        : 'Check account status'}
                </button>

                <p className={`text-sm mt-8 mb-3 ${muted}`}>
                    Believe this was a mistake?
                </p>

                <a
                    href="mailto:picability.support@gmail.com?subject=Account%20Suspension"
                    className={`w-full rounded-xl border py-3 flex items-center justify-center gap-2 font-medium ${panel}`}
                >
                    <Mail className="w-4 h-4 text-sky-500" />
                    Contact support
                </a>

                <button
                    type="button"
                    onClick={onLogout}
                    className="mt-8 mx-auto flex items-center justify-center gap-2 text-sm font-medium text-rose-500"
                >
                    <LogOut className="w-4 h-4" />
                    Log out
                </button>

            </div>
        </main>
    );
}