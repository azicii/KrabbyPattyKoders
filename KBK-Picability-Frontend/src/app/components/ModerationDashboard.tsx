import { useEffect, useState } from 'react';

const BASE_URL = 'https://kbk-picability-backend.onrender.com';

type ModerationReport = {
    id: number;
    reporterId: string;
    reportedUserId: string;
    reporterUserName?: string;
    reportedUserName?: string;
    contentType: string;
    contentId: number | null;
    reason: string;
    details: string | null;
    evidenceSnapshot: string | null;
    isSuspended: boolean;
    status: string;
    createdAt: string;
    reviewedAt: string | null;
};

type SuspendedUser = {
    userId: string;
    userName: string;
    suspensionEndsAt: string;
};

type Props = {
    token: string;
};

type Tab = 'Pending' | 'Reviewed' | 'Suspended';

const buttonClass =
    'rounded-xl border border-slate-500/30 px-4 py-3 text-sm font-medium disabled:opacity-40';

const dangerClass =
    'rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-500 disabled:opacity-40';

function formatDate(value: string | null) {
    return value ? new Date(value).toLocaleString() : 'Unavailable';
}

export default function ModerationDashboard({ token }: Props) {
    const [tab, setTab] = useState<Tab>('Pending');
    const [reports, setReports] = useState<ModerationReport[]>([]);
    const [suspendedUsers, setSuspendedUsers] = useState<SuspendedUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshKey, setRefreshKey] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [daysByReport, setDaysByReport] =
        useState<Record<number, number>>({});

    useEffect(() => {
        const controller = new AbortController();

        async function load() {
            setLoading(true);
            setError(null);

            try {
                const headers = {
                    Authorization: `Bearer ${token}`
                };

                const [reportResponse, suspendedResponse] =
                    await Promise.all([
                        fetch(`${BASE_URL}/api/reports/admin`, {
                            headers,
                            signal: controller.signal,
                            cache: 'no-store'
                        }),
                        fetch(`${BASE_URL}/api/reports/admin/suspended-users`, {
                            headers,
                            signal: controller.signal,
                            cache: 'no-store'
                        })
                    ]);

                if (!reportResponse.ok || !suspendedResponse.ok) {
                    throw new Error(
                        `Could not load moderation data (${reportResponse.status}/${suspendedResponse.status}).`
                    );
                }

                const [reportData, suspendedData] = await Promise.all([
                    reportResponse.json(),
                    suspendedResponse.json()
                ]);

                if (!Array.isArray(reportData) || !Array.isArray(suspendedData)) {
                    throw new Error('Unexpected moderation response.');
                }

                if (!controller.signal.aborted) {
                    setReports(reportData);
                    setSuspendedUsers(suspendedData);
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(err instanceof Error
                        ? err.message
                        : 'Could not load moderation data.');
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        void load();

        return () => controller.abort();
    }, [token, refreshKey]);

    async function performAction(
        endpoint: string,
        confirmation: string,
        success: string,
        body?: object
    ) {
        if (busy || loading || !window.confirm(confirmation)) {
            return;
        }

        setBusy(true);
        setError(null);
        setNotice(null);

        try {
            const response = await fetch(
                `${BASE_URL}/api/reports/admin/${endpoint}`,
                {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${token}`,
                        ...(body ? { 'Content-Type': 'application/json' } : {})
                    },
                    ...(body ? { body: JSON.stringify(body) } : {})
                }
            );

            if (!response.ok) {
                const data = await response.json().catch(() => null);

                throw new Error(
                    data?.message || `Moderation action failed (${response.status}).`
                );
            }

            setNotice(success);
            setLoading(true);
            setRefreshKey(value => value + 1);
        } catch (err) {
            setError(err instanceof Error
                ? err.message
                : 'Moderation action failed.');
        } finally {
            setBusy(false);
        }
    }

    const pending = reports.filter(r => r.status === 'Pending');
    const reviewed = reports.filter(r => r.status !== 'Pending');
    const visibleReports = tab === 'Pending' ? pending : reviewed;
    const disabled = busy || loading || Boolean(error);

    return (
        <section className="mx-auto w-full max-w-3xl space-y-5 pb-8">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold">Moderation</h1>
                    <p className="mt-1 text-sm opacity-60">
                        Manage Picability community safety.
                    </p>
                </div>

                <button
                    className={buttonClass}
                    disabled={busy || loading}
                    onClick={() => setRefreshKey(value => value + 1)}
                >
                    Refresh
                </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
                {([
                    ['Pending', pending.length],
                    ['Reviewed', reviewed.length],
                    ['Suspended', suspendedUsers.length]
                ] as [Tab, number][]).map(([name, count]) => (
                    <button
                        key={name}
                        onClick={() => setTab(name)}
                        aria-pressed={tab === name}
                        className={`rounded-2xl border p-3 text-left ${
                            tab === name
                                ? 'border-teal-500 bg-teal-500/10'
                                : 'border-slate-500/20 bg-slate-500/5'
                        }`}
                    >
                        <div className="text-2xl font-bold">
                            {loading || error ? '-' : count}
                        </div>
                        <div className="text-xs opacity-70">{name}</div>
                    </button>
                ))}
            </div>

            <p className="text-xs opacity-60">
                Report counts reflect the latest 100 available reports,
                with pending reports prioritized.
            </p>

            {error && (
                <div role="alert" className="rounded-xl bg-red-500/10 p-4 text-sm text-red-500">
                    {error}
                </div>
            )}

            {notice && (
                <div role="status" className="rounded-xl bg-teal-500/10 p-4 text-sm text-teal-600">
                    {notice}
                </div>
            )}

            {loading ? (
                <div className="py-10 text-center opacity-60">
                    Loading moderation data...
                </div>
            ) : error ? (
                <div className="py-8 text-center text-sm opacity-70">
                    Refresh to reload moderation data.
                </div>
            ) : tab === 'Suspended' ? (
                suspendedUsers.length === 0 ? (
                    <div className="rounded-2xl border border-slate-500/20 p-8 text-center">
                        No currently suspended accounts.
                    </div>
                ) : (
                    suspendedUsers.map(user => (
                        <article
                            key={user.userId}
                            className="space-y-4 rounded-2xl border border-slate-500/20 p-4"
                        >
                            <div>
                                <h2 className="font-semibold">
                                    @{user.userName || 'Unknown user'}
                                </h2>
                                <p className="mt-1 text-xs text-red-500">
                                    Account suspended
                                </p>
                            </div>

                            <div className="rounded-xl bg-slate-500/10 p-3">
                                <p className="text-xs opacity-60">Suspension expires</p>
                                <p className="mt-1 text-sm font-medium">
                                    {formatDate(user.suspensionEndsAt)}
                                </p>
                            </div>

                            <button
                                disabled={disabled}
                                className={`${buttonClass} w-full text-teal-600`}
                                onClick={() => void performAction(
                                    `users/${encodeURIComponent(user.userId)}/unsuspend`,
                                    `Lift the suspension for @${user.userName}?`,
                                    'Account suspension lifted.'
                                )}
                            >
                                Unsuspend user
                            </button>
                        </article>
                    ))
                )
            ) : visibleReports.length === 0 ? (
                <div className="rounded-2xl border border-slate-500/20 p-8 text-center">
                    No {tab.toLowerCase()} reports.
                </div>
            ) : (
                visibleReports.map(report => {
                    const isComment = report.contentType === 'Comment';
                    const isCheckIn = report.contentType === 'CheckInContent';

                    const days = daysByReport[report.id] ?? 7;
                    const target = report.reportedUserName || report.reportedUserId;

                    return (
                        <article
                            key={report.id}
                            className="space-y-4 rounded-2xl border border-slate-500/20 p-4"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs opacity-60">
                                    Report #{report.id}
                                </span>
                                <span className={`rounded-full px-3 py-1 text-xs ${
                                    report.status === 'Pending'
                                        ? 'bg-amber-500/10 text-amber-600'
                                        : 'bg-teal-500/10 text-teal-600'
                                }`}>
                                    {report.status}
                                </span>
                            </div>

                            <div className="break-words">
                                <h2 className="font-semibold">@{target}</h2>
                                <p className="mt-1 text-sm opacity-60">
                                    Reported by @{report.reporterUserName || report.reporterId}
                                </p>
                            </div>

                            <div className="border-t border-slate-500/20 pt-3">
                                <p className="font-medium">{report.reason}</p>
                                <p className="mt-1 text-xs opacity-60">
                                    {report.contentType} - {formatDate(report.createdAt)}
                                </p>
                            </div>

                            {report.details && (
                                <div className="rounded-xl bg-slate-500/10 p-3">
                                    <p className="mb-1 text-xs opacity-60">Additional details</p>
                                    <p className="whitespace-pre-wrap break-words text-sm">
                                        {report.details}
                                    </p>
                                </div>
                            )}

                            {report.evidenceSnapshot && (
                                <div className="rounded-xl bg-slate-500/10 p-3">
                                    <p className="mb-1 text-xs opacity-60">Reported evidence</p>
                                    <p className="whitespace-pre-wrap break-words text-sm">
                                        {report.evidenceSnapshot}
                                    </p>
                                </div>
                            )}

                            {report.isSuspended && (
                                <p className="text-sm font-medium text-red-500">
                                    This account is currently suspended.
                                </p>
                            )}

                            {report.status === 'Pending' ? (
                                <>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            disabled={disabled}
                                            className={buttonClass}
                                            onClick={() => void performAction(
                                                `${report.id}/dismiss`,
                                                `Dismiss report #${report.id}?`,
                                                'Report dismissed.'
                                            )}
                                        >
                                            Dismiss report
                                        </button>

                                        {(isComment || isCheckIn) && (
                                            <button
                                                disabled={disabled}
                                                className={dangerClass}
                                                onClick={() => void performAction(
                                                    `${report.id}/${isComment ? 'remove-comment' : 'remove-content'}`,
                                                    'Permanently remove the reported content?',
                                                    'Reported content removed.'
                                                )}
                                            >
                                                {isComment ? 'Remove comment' : 'Remove content'}
                                            </button>
                                        )}
                                    </div>

                                    {!report.isSuspended && (
                                        <div className="space-y-2 border-t border-slate-500/20 pt-3">
                                            <label className="block text-sm font-medium">
                                                Suspension duration
                                            </label>

                                            <select
                                                aria-label="Suspension duration"
                                                disabled={disabled}
                                                value={days}
                                                className="w-full rounded-xl border border-slate-500/30 bg-transparent p-3 text-sm"
                                                onChange={event => setDaysByReport(previous => ({
                                                    ...previous,
                                                    [report.id]: Number(event.target.value)
                                                }))}
                                            >
                                                {[1, 3, 7, 14, 30, 90, 365].map(value => (
                                                    <option key={value} value={value}>
                                                        {value} {value === 1 ? 'day' : 'days'}
                                                    </option>
                                                ))}
                                            </select>

                                            <button
                                                disabled={disabled}
                                                className={`${dangerClass} w-full`}
                                                onClick={() => void performAction(
                                                    `${report.id}/suspend-user`,
                                                    `Suspend @${target} for ${days} day(s)?`,
                                                    'Account suspended.',
                                                    { days }
                                                )}
                                            >
                                                Suspend user
                                            </button>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <p className="text-xs opacity-60">
                                    Reviewed: {formatDate(report.reviewedAt)}
                                </p>
                            )}
                        </article>
                    );
                })
            )}
        </section>
    );
}
