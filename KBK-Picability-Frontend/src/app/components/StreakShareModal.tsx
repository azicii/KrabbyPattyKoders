import { getInviteUrl } from '../utils/inviteLinks';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Clipboard } from '@capacitor/clipboard';
import {
    Loader2,
    Share2,
    ImageIcon,
    Link2,
    X
} from 'lucide-react';

import {
    useEffect,
    useMemo,
    useState
} from 'react';

import {
    createPortal
} from 'react-dom';

import type {
    Streak
} from './StreakTracker';

import {
    generateStreakShareImage
} from '../utils/streakShareImage';

interface StreakShareModalProps {
    streak: Streak | null;
    currentUserName: string;
    isDark: boolean;
    onClose: () => void;
}

export function StreakShareModal({
    streak,
    currentUserName,
    isDark,
    onClose
}: StreakShareModalProps) {
    const [
        imageBlob,
        setImageBlob
    ] = useState<Blob | null>(
        null
    );

    const [
        previewUrl,
        setPreviewUrl
    ] = useState<string | null>(
        null
    );

    const [
        generating,
        setGenerating
    ] = useState(false);

    const [
        sharing,
        setSharing
    ] = useState<'image' | 'text' | 'copy' | null>(null);

    const [
        message,
        setMessage
    ] = useState('');
    const [showShareText, setShowShareText] = useState(false);

    const participantNames =
        useMemo(() => {
            if (!streak) {
                return [];
            }

            if (
                streak.isGroupStreak &&
                streak.members?.length
            ) {
                return streak.members.map(
                    member =>
                        member.isCurrentUser
                            ? currentUserName
                            : member.userName
                );
            }

            return [
                currentUserName,
                streak.userName
            ].filter(Boolean);
        }, [
            streak,
            currentUserName
        ]);

    useEffect(() => {
        if (!streak) {
            setImageBlob(null);
            setPreviewUrl(null);

            return;
        }

        let disposed = false;

        const createImage =
            async () => {
                try {
                    setImageBlob(null);
                    setPreviewUrl(null);
                    setShowShareText(false);
                    setGenerating(
                        true
                    );

                    setMessage('');

                    const completed =
                        streak.isGroupStreak
                            ? streak.allMembersCompletedCycle ===
                            true
                            : streak.bothCompletedCycle ===
                            true;

                    const blob =
                        await generateStreakShareImage(
                            {
                                habitName:
                                    streak.habitName,

                                streakCount:
                                    streak.streakCount,

                                cycleLength:
                                    Math.max(
                                        1,
                                        streak.cycleLength ??
                                        1
                                    ),

                                cycleUnit:
                                    streak.cycleUnit ??
                                    'Day',

                                requiredCheckIns:
                                    Math.max(
                                        1,
                                        streak.requiredCheckIns ??
                                        1
                                    ),

                                participantNames,

                                completed,

                                streakColor:
                                    streak.color
                            }
                        );

                    if (disposed) {
                        return;
                    }

                    const url =
                        URL.createObjectURL(
                            blob
                        );

                    setImageBlob(
                        blob
                    );

                    setPreviewUrl(
                        url
                    );
                } catch (
                error
                ) {
                    if (disposed) return;
                    console.error(
                        'Could not generate streak share image:',
                        error
                    );

                    setMessage(
                        'Could not generate the share image.'
                    );
                } finally {
                    if (!disposed) {
                        setGenerating(
                            false
                        );
                    }
                }
            };

        void createImage();

        return () => {
            disposed = true;
        };
    }, [
        streak,
        participantNames
    ]);

    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(
                    previewUrl
                );
            }
        };
    }, [previewUrl]);

    if (!streak) {
        return null;
    }

    const safeHabitName =
        streak.habitName
            .toLowerCase()
            .replace(
                /[^a-z0-9]+/g,
                '-'
            )
            .replace(
                /^-|-$/g,
                ''
            );

    const fileName =
        `picability-${safeHabitName || 'streak'}-${streak.streakCount}.png`;

    const shareText =
        `Our ${streak.habitName} streak is at ${streak.streakCount}!\n\nJoin us on Picability:\n${getInviteUrl()}`;

    const isCancelled = (error: unknown) => {
        const detail = error as { name?: string; message?: string } | null;
        return detail?.name === 'AbortError' ||
            /cancel|abort/i.test(detail?.message ?? String(error));
    };

    const copyText = async () => {
        if (Capacitor.isNativePlatform()) {
            await Clipboard.write({ string: shareText });
        } else if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(shareText);
        } else {
            throw new Error('Clipboard unavailable');
        }
        setShowShareText(false);
        setMessage('Streak text and link copied!');
    };

    const copyShareText = async () => {
        if (sharing) return;
        setSharing('copy');
        setMessage('');
        try {
            await copyText();
        } catch {
            setShowShareText(true);
            setMessage('Select and copy the text below.');
        } finally {
            setSharing(null);
        }
    };

    const shareToApps = async () => {
        if (sharing) return;
        setSharing('text');
        setMessage('');
        try {
            if (Capacitor.isNativePlatform()) {
                await Share.share({ text: shareText, dialogTitle: 'Share your streak' });
            } else if (typeof navigator.share === 'function') {
                await navigator.share({ text: shareText });
            } else {
                await copyText();
            }
        } catch (error) {
            if (!isCancelled(error)) {
                setShowShareText(true);
                setMessage('Sharing is unavailable. You can copy the text below.');
            }
        } finally {
            setSharing(null);
        }
    };

    const downloadImage = (blob: Blob) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        setMessage('Image download started.');
    };

    const shareImage = async () => {
        if (!imageBlob || generating || sharing) return;
        setSharing('image');
        setMessage('');
        try {
            if (Capacitor.isNativePlatform()) {
                const directory = 'picability-shares';
                try {
                    const entries = await Filesystem.readdir({
                        path: directory, directory: Directory.Cache
                    });
                    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
                    await Promise.allSettled(entries.files
                        .filter(entry => /^\d+-[a-z0-9-]+\.png$/.test(entry.name) &&
                            Number(entry.name.split('-')[0]) < cutoff)
                        .map(entry => Filesystem.deleteFile({
                            path: `${directory}/${entry.name}`,
                            directory: Directory.Cache
                        })));
                } catch {
                    // Cache folder may not exist yet.
                }

                const dataUrl = await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => typeof reader.result === 'string'
                        ? resolve(reader.result)
                        : reject(new Error('Image could not be encoded'));
                    reader.onerror = () => reject(reader.error ?? new Error('Image read failed'));
                    reader.readAsDataURL(imageBlob);
                });

                const comma = dataUrl.indexOf(',');
                if (comma < 0) throw new Error('Invalid image data');

                const saved = await Filesystem.writeFile({
                    path: `${directory}/${Date.now()}-${fileName}`,
                    data: dataUrl.slice(comma + 1),
                    directory: Directory.Cache,
                    recursive: true
                });

                await Share.share({
                    files: [saved.uri],
                    dialogTitle: 'Share your streak image'
                });
            } else {
                const file = new File([imageBlob], fileName, { type: 'image/png' });

                if (typeof navigator.share === 'function' &&
                    typeof navigator.canShare === 'function' &&
                    navigator.canShare({ files: [file] })) {
                    await navigator.share({ files: [file] });
                } else {
                    downloadImage(imageBlob);
                }
            }
        } catch (error) {
            if (!isCancelled(error)) {
                console.error('Could not share streak image:', error);
                setMessage('Image sharing is unavailable. You can still share or copy the text and link.');
            }
        } finally {
            setSharing(null);
        }
    };

    return createPortal(
        <div
            className="
                fixed
                inset-0
                z-[220]
                flex
                items-end
                sm:items-center
                justify-center
                bg-black/65
                backdrop-blur-md
                p-4
            "
            onMouseDown={
                onClose
            }
        >
            <div
                className={`
                    relative
                    w-full
                    max-w-md
                    max-h-[calc(100dvh-32px)]
                    overflow-y-auto
                    rounded-[2rem]
                    border
                    shadow-2xl
                    ${isDark
                        ? 'bg-slate-900 border-slate-700'
                        : 'bg-white border-slate-200'
                    }
                `}
                onMouseDown={
                    event =>
                        event.stopPropagation()
                }
            >
                <div className="p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-4 mb-5">
                        <div>
                            <p className="text-xs uppercase tracking-[0.2em] font-bold text-teal-500 mb-1">
                                Share your progress
                            </p>

                            <h2
                                className={`text-xl font-bold ${isDark
                                        ? 'text-slate-100'
                                        : 'text-slate-900'
                                    }`}
                            >
                                {streak.habitName}
                            </h2>

                            <p
                                className={`text-sm mt-1 ${isDark
                                        ? 'text-slate-400'
                                        : 'text-slate-500'
                                    }`}
                            >
                                Preview your Picability story
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={
                                onClose
                            }
                            className={`
                                flex
                                items-center
                                justify-center
                                w-10
                                h-10
                                rounded-xl
                                shrink-0
                                ${isDark
                                    ? 'bg-slate-800 text-slate-400 hover:text-white'
                                    : 'bg-slate-100 text-slate-500 hover:text-slate-900'
                                }
                            `}
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <div
                        className={`
                            relative
                            mx-auto
                            aspect-[9/16]
                            max-h-[56vh]
                            overflow-hidden
                            rounded-3xl
                            border
                            ${isDark
                                ? 'bg-slate-950 border-slate-700'
                                : 'bg-slate-100 border-slate-200'
                            }
                        `}
                    >
                        {generating ? (
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <Loader2 className="w-8 h-8 animate-spin text-teal-500 mb-3" />

                                <p className="text-sm text-slate-500">
                                    Creating your story...
                                </p>
                            </div>
                        ) : previewUrl ? (
                            <img
                                src={
                                    previewUrl
                                }
                                alt="Picability streak share preview"
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-slate-500">
                                Preview unavailable
                            </div>
                        )}
                    </div>

                    {showShareText && (
                        <textarea
                            readOnly
                            aria-label="Streak text and link"
                            value={shareText}
                            onFocus={event => event.currentTarget.select()}
                            rows={4}
                            className={`mt-4 w-full rounded-xl border p-3 text-sm ${isDark
                                ? 'bg-slate-800 border-slate-700 text-slate-100'
                                : 'bg-slate-100 border-slate-300 text-slate-900'}`}
                        />
                    )}

                    {message && (
                        <p
                            className={`text-sm text-center mt-4 ${isDark
                                    ? 'text-slate-400'
                                    : 'text-slate-600'
                                }`}
                        >
                            {message}
                        </p>
                    )}

                    <div className="mt-5 space-y-2.5">
                        <button
                            type="button"
                            disabled={!imageBlob || generating || sharing !== null}
                            onClick={() => void shareImage()}
                            className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-gradient-to-r from-teal-600 to-cyan-700 text-white font-bold shadow-lg transition-all active:scale-[0.98] disabled:opacity-50"
                        >
                            {sharing === 'image'
                                ? <Loader2 className="w-5 h-5 animate-spin" />
                                : <ImageIcon className="w-5 h-5" />}
                            {Capacitor.isNativePlatform() ? 'Share Image' : 'Share or Download Image'}
                        </button>

                        <button
                            type="button"
                            disabled={sharing !== null}
                            onClick={() => void shareToApps()}
                            className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-semibold transition-all disabled:opacity-50 ${isDark
                                ? 'bg-slate-800 text-slate-100'
                                : 'bg-slate-100 text-slate-800'}`}
                        >
                            {sharing === 'text'
                                ? <Loader2 className="w-5 h-5 animate-spin" />
                                : <Share2 className="w-5 h-5" />}
                            Share to Apps
                        </button>

                        <button
                            type="button"
                            disabled={sharing !== null}
                            onClick={() => void copyShareText()}
                            className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-semibold transition-all disabled:opacity-50 ${isDark
                                ? 'bg-slate-800 text-slate-100'
                                : 'bg-slate-100 text-slate-800'}`}
                        >
                            {sharing === 'copy'
                                ? <Loader2 className="w-5 h-5 animate-spin" />
                                : <Link2 className="w-5 h-5" />}
                            Copy Text &amp; Link
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}