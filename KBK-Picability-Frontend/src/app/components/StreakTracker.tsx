import { DeleteAccountPanel } from './DeleteAccountPanel';
import { BlockedUsersPanel } from './BlockedUsersPanel';
import { Settings, Users, Sun, Moon, Plus, CheckCircle2, ChevronDown, LogOut, Mail, Check, X, Clock, Trash2, ImageIcon, MessageCircle, Flame, Eye, EyeClosed, Bell, BellRing, FlipHorizontal2, CircleHelp, Share2 } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import * as LucideIcons from 'lucide-react';
import { createPortal } from 'react-dom';
import { canUsePushNotifications, enablePushNotifications, disablePushNotifications, getPushPermissionStatus, watchAndroidPushRegistration } from '../utils/pushNotifications';
import {
    ProfileUserLink
} from './ProfileUserLink';
import {
    StreakShareModal
} from './StreakShareModal';

const STREAKY_USER_ID =
    'picability-system-streaky';

interface StreakMemberProgress {
    userId: string;
    userName: string;
    isCreator?: boolean;
    isCurrentUser?: boolean;
    cycleCheckInCount: number;
    completedCycle: boolean;
    visibilityPublic?: boolean;
}

interface Streak {
    id: number;
    habitName: string;
    habitIcon: string;
    userName: string;
    userAvatar: string;
    streakCount: number;
    color: string;
    lastCompletedAt?: string;
    lastFullyCompletedAt?: string;
    userOneLastCheckedInAt?: string;
    userTwoLastCheckedInAt?: string;
    userCheckedInToday?: boolean;
    partnerCheckedInToday?: boolean;
    bothCheckedInToday?: boolean;
    isActive?: boolean;
    canCheckInToday?: boolean;
    hoursUntilMidnight?: number;
    requiredCheckIns?: number;
    cycleLength?: number;
    cycleUnit?: 'Day' | 'Week' | 'Month';

    cycleStartedAt?: string;
    cycleEndsAt?: string;

    userCycleCheckInCount?: number;
    partnerCycleCheckInCount?: number;

    userCompletedCycle?: boolean;
    partnerCompletedCycle?: boolean;
    bothCompletedCycle?: boolean;

    canCheckInCurrentCycle?: boolean;
    hoursUntilCycleEnds?: number;
    isGroupStreak?: boolean;
    memberCount?: number;
    members?: StreakMemberProgress[];

    waitingOnMembers?: {
        userId: string;
        userName: string;
        isCurrentUser?: boolean;
    }[];

    failedMembers?: {
        userId: string;
        userName: string;
        isCurrentUser?: boolean;
    }[];

    allMembersCompletedCycle?: boolean;
    cycleProgressMessage?: string;
    brokenMessage?: string;
    timeMessage?: string;
    hasUnreadMessage?: boolean;
    hasUnreadPhoto?: boolean;
    partnerId?: string;
    unreadContent?: any[];
    isPublic?: boolean;
}

export type { Streak };

interface StreakTrackerProps {
    isDark: boolean;
    user: any;
    onLogout: () => void;
    onAccountDeleted: () => void;
    onOpenModeration?: () => void;
    onUnblockSuccess?: () => void;
    onToggleDark: () => void;
    onFriends?: () => void;
    onAddHabit?: () => void;
    onStreakTap?: (streakId: number) => Promise<boolean>;
    onDismissStreak?: (streakId: number) => void;
    streaks: Streak[];
    streakLoadStatus?: 'loading' | 'ready' | 'error';
    onRetryStreaks?: () => Promise<void>;
    streakInvites?: any[];
    sentStreakRequests?: any[];
    onAcceptInvite?: (
        id: number,
        isGroupRequest?: boolean
    ) => Promise<boolean>;

    onRejectInvite?: (
        id: number,
        isGroupRequest?: boolean
    ) => void;
    onCancelPendingStreakRequest?: (id: number) => void;
    onRestartStreak?: (streak: Streak) => void;
    pendingFriendRequestCount?: number;
    onSendCheckInMessage?: (
        streakId: number,
        messageText: string,
        viewDurationSeconds: number
    ) => Promise<boolean>;
    unreadContent?: any[];
    onViewCheckInContent?: (contentId: number) => void;
    onSendCheckInPhoto?: (
        streakId: number,
        photoDataUrl: string,
        viewDurationSeconds: number
    ) => Promise<boolean>;
    onPublicFeed?: () => void;
    onToggleVisibility?: (streakId: number, isPublic: boolean) => void;
    onSendReminderPing?: (streakId: number) => Promise<boolean>;
    onOpenProfile?: (
        userName: string
    ) => void;
}

export function StreakTracker({
    isDark,
    user,
    onLogout,
    onAccountDeleted,
    onOpenModeration,
    onUnblockSuccess,
    onToggleDark,
    onFriends,
    onAddHabit,
    onStreakTap,
    onDismissStreak,
    streaks,
    streakLoadStatus = 'ready',
    onRetryStreaks,
    streakInvites = [],
    sentStreakRequests = [],
    onAcceptInvite,
    onPublicFeed,
    onRestartStreak,
    onSendReminderPing,
    pendingFriendRequestCount = 0,
    onSendCheckInMessage,
    unreadContent = [],
    onViewCheckInContent,
    onRejectInvite,
    onCancelPendingStreakRequest,
    onToggleVisibility,
    onSendCheckInPhoto,
    onOpenProfile
}: StreakTrackerProps) {
    const [expandedStreakId, setExpandedStreakId] = useState<number | null>(null);
    const [showInvites, setShowInvites] = useState(false);
    const [acceptedIds, setAcceptedIds] = useState<number[]>([]);
    const [acceptingRequestId,setAcceptingRequestId] = useState<number | null>(null);
    const [checkInModalStreak, setCheckInModalStreak] = useState<Streak | null>(null);
    const [checkInMode, setCheckInMode] = useState<'options' | 'message' | 'photo'>('options');
    const [checkInMessage, setCheckInMessage] = useState('');
    const [selectedPhotoName, setSelectedPhotoName] = useState('');
    const [viewingContent, setViewingContent] = useState<any | null>(null);
    const [viewerProgress, setViewerProgress] = useState(100);

    // CHECKIN_CONTENT_REPORT_LOGIC_V1
    const [reportingViewedContent, setReportingViewedContent] = useState(false);
    const [checkInReportReason, setCheckInReportReason] = useState('Harassment');
    const [checkInReportDetails, setCheckInReportDetails] = useState('');
    const [submittingCheckInReport, setSubmittingCheckInReport] = useState(false);
    const [checkInReportFeedback, setCheckInReportFeedback] = useState('');
    const [checkInReportSucceeded, setCheckInReportSucceeded] = useState(false);
    // CHECKIN_TIMER_STABLE_V2
    const viewerRemainingMsRef = useRef(10000);
    const viewerContentIdRef = useRef<number | null>(null);
    const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
    const [cancelPendingRequest, setCancelPendingRequest] = useState<any | null>(null);
    const notificationApi = "https://kbk-picability-backend.onrender.com/api/notification-preferences";
    const [showPushPrompt, setShowPushPrompt] = useState(false);
    const [sendingReminderId, setSendingReminderId] = useState<number | null>(null);
    const [reminderSentId, setReminderSentId] = useState<number | null>(null);
    const [showLogoutPrompt, setShowLogoutPrompt] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [showBlockedUsers, setShowBlockedUsers] = useState(false);
    const [showAccountSettings, setShowAccountSettings] = useState(false);
    const [isSubmittingCheckIn, setIsSubmittingCheckIn] = useState(false);
    const [
        shareStreak,
        setShareStreak
    ] = useState<Streak | null>(
        null
    );
    const [
        visibilityHelpStreakId,
        setVisibilityHelpStreakId
    ] = useState<number | null>(null);

    // PICABILITY_NOTIFICATION_UI_V2
    const [pushEnabled, setPushEnabled] = useState(false);
    const [pushBusy, setPushBusy] = useState(false);
    const [pushReady, setPushReady] = useState(false);
    const pushBusyRef = useRef(false);
    const promptClaimRef = useRef(false);
    const promptHandledRef = useRef(false);

    useEffect(() => {
        return watchAndroidPushRegistration(user.token);
    }, [user.token]);

    const refreshNotificationPreferences = async () => {
        const response = await fetch(notificationApi, {
            headers: {
                Authorization: `Bearer ${user.token}`
            },
            cache: 'no-store'
        });

        if (!response.ok) {
            throw new Error('Could not load notification settings.');
        }

        const preferences = await response.json();
        promptHandledRef.current = preferences.promptShown === true;

        setPushEnabled(
            preferences.notificationsEnabled === true
        );
        setPushReady(true);
    };

    const changeNotificationPreference = async (enabled: boolean) => {
        if (pushBusyRef.current) return false;

        pushBusyRef.current = true;
        setPushBusy(true);

        try {
            if (enabled) {
                await enablePushNotifications(user.token);
            } else {
                await disablePushNotifications(user.token);
            }

            setPushEnabled(enabled);
            return true;
        } catch (error) {
            alert(
                error instanceof Error
                    ? error.message
                    : 'Could not update notifications.'
            );
            return false;
        } finally {
            pushBusyRef.current = false;
            setPushBusy(false);
        }
    };

    const maybeShowNotificationPrompt = async (streak: Streak) => {
        if (
            promptClaimRef.current ||
            promptHandledRef.current ||
            !canUsePushNotifications() ||
            isStreakyStreak(streak)
        ) return;

        promptClaimRef.current = true;

        try {
            const permission = await getPushPermissionStatus();

            if (permission === 'unsupported') return;

            const response = await fetch(
                `${notificationApi}/claim-prompt`,
                {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${user.token}`
                    }
                }
            );

            if (!response.ok) return;

            const result = await response.json();
            promptHandledRef.current = true;

            if (result.showPrompt === true && !pushEnabled) {
                setShowPushPrompt(true);
            }
        } catch (error) {
            console.warn('Notification onboarding unavailable:', error);
        } finally {
            promptClaimRef.current = false;
        }
    };

    const getUnreadQueueForStreak = (
        streakId: number
    ) => {
        return [...unreadContent]
            .filter(content =>
                content.streakId === streakId
            )
            .sort((first, second) => {
                const firstCheckIn =
                    first.checkInNumber ?? 1;

                const secondCheckIn =
                    second.checkInNumber ?? 1;

                if (
                    firstCheckIn !==
                    secondCheckIn
                ) {
                    return (
                        firstCheckIn -
                        secondCheckIn
                    );
                }

                return (
                    new Date(
                        first.createdAt
                    ).getTime() -
                    new Date(
                        second.createdAt
                    ).getTime()
                );
            });
    };

    const getUnreadForStreak = (
        streakId: number
    ) => {
        return (
            getUnreadQueueForStreak(
                streakId
            )[0] ?? null
        );
    };

    const handleAcceptInviteClick = async (
        invite: any,
        event?: React.MouseEvent
    ) => {
        event?.stopPropagation();

        if (
            !onAcceptInvite ||
            acceptingRequestId !== null
        ) {
            return;
        }

        try {
            setAcceptingRequestId(
                invite.id
            );

            const succeeded =
                await onAcceptInvite(
                    invite.id,
                    invite.isGroupRequest ===
                    true
                );

            if (succeeded) {
                setAcceptedIds(current =>
                    current.includes(invite.id)
                        ? current
                        : [
                            ...current,
                            invite.id
                        ]
                );
            }
        } finally {
            setAcceptingRequestId(
                null
            );
        }
    };

    // CHECKIN_REPORT_SUBMISSION_V1
    const resetCheckInReport = () => {
        setReportingViewedContent(false);
        setCheckInReportReason('Harassment');
        setCheckInReportDetails('');
        setCheckInReportFeedback('');
        setCheckInReportSucceeded(false);
    };

    const submitCheckInContentReport = async () => {
        if (!viewingContent || submittingCheckInReport || checkInReportSucceeded) {
            return;
        }

        setSubmittingCheckInReport(true);
        setCheckInReportFeedback('');

        try {
            const response = await fetch(
                'https://kbk-picability-backend.onrender.com/api/reports/check-in-content',
                {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${user.token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        contentId: viewingContent.id,
                        reason: checkInReportReason,
                        details: checkInReportDetails.trim()
                    })
                }
            );

            if (!response.ok) {
                const contentType = response.headers.get('content-type');

                let message = `Unable to submit report (${response.status}).`;

                if (contentType?.includes('application/json')) {
                    const error = await response.json();
                    message = error.message ?? error.title ?? message;
                } else {
                    const errorText = await response.text();
                    if (errorText) message = errorText;
                }

                throw new Error(message);
            }

            setCheckInReportSucceeded(true);
            setCheckInReportFeedback('Report submitted successfully.');
            setReportingViewedContent(false);

            // CHECKIN_REPORTED_PHOTO_ONE_TIME_VIEW_V1
            // A reported photo must never remain open or be replayable.
            if (viewingContent.contentType === 'Photo') {
                void onViewCheckInContent?.(viewingContent.id);
                setViewingContent(null);
            }
        } catch (error) {
            setCheckInReportFeedback(
                error instanceof Error
                    ? error.message
                    : 'Unable to submit report.'
            );
        } finally {
            setSubmittingCheckInReport(false);
        }
    };
    // CHECKIN_VIEW_LIFECYCLE_V2
    const openUnreadContent = (content: any) => {
        resetCheckInReport();
        setViewingContent(content);
    };

    // CHECKIN_REPORT_LIFECYCLE_GUARD_V1
    const markCurrentContentViewed = () => {
        if (!viewingContent || reportingViewedContent || submittingCheckInReport) {
            return;
        }

        void onViewCheckInContent?.(viewingContent.id);
    };

    const closeViewingContent = () => {
        if (reportingViewedContent || submittingCheckInReport) {
            return;
        }

        markCurrentContentViewed();
        setViewingContent(null);
    };

    const openNextUnreadContent = () => {
        if (!viewingContent || reportingViewedContent || submittingCheckInReport) {
            return;
        }

        const nextContent = getUnreadQueueForStreak(
            viewingContent.streakId
        ).find(content =>
            content.id !== viewingContent.id
        );

        markCurrentContentViewed();

        if (!nextContent) {
            setViewingContent(null);
            return;
        }

        openUnreadContent(nextContent);
    };

    const flipSelectedPhotoHorizontally = async () => {
        if (!selectedPhoto) return;

        try {
            const image = new Image();

            image.onload = () => {
                const canvas = document.createElement('canvas');

                canvas.width = image.naturalWidth;
                canvas.height = image.naturalHeight;

                const context = canvas.getContext('2d');

                if (!context) {
                    console.error(
                        'Could not create canvas context for selfie flip.'
                    );
                    return;
                }

                context.translate(canvas.width, 0);
                context.scale(-1, 1);

                context.drawImage(
                    image,
                    0,
                    0,
                    canvas.width,
                    canvas.height
                );

                const originalType =
                    selectedPhoto.startsWith('data:image/png')
                        ? 'image/png'
                        : 'image/jpeg';

                const flippedPhoto = canvas.toDataURL(
                    originalType,
                    0.92
                );

                setSelectedPhoto(flippedPhoto);
            };

            image.onerror = () => {
                console.error(
                    'The selected photo could not be loaded for flipping.'
                );
            };

            image.src = selectedPhoto;
        } catch (error) {
            console.error('Selfie flip failed:', error);
        }
    };

    const handleStreakClick = (streakId: number) => {
        const unread = getUnreadForStreak(streakId);

        if (unread) {
            openUnreadContent(unread);
            return;
        }

        setExpandedStreakId(expandedStreakId === streakId ? null : streakId);
    };

    const openCheckInModal = (streak: Streak, e: React.MouseEvent) => {
        e.stopPropagation();
        setCheckInModalStreak(streak);
        const isStreaky =
            streak.partnerId === STREAKY_USER_ID;
        setCheckInMode('options');
        setCheckInMessage('');
        setSelectedPhotoName('');
        setSelectedPhoto(null);
    };

    const closeCheckInModal = () => {
        if (isSubmittingCheckIn) {
            return;
        }

        setCheckInModalStreak(null);
        setCheckInMode('options');
        setCheckInMessage('');
        setSelectedPhotoName('');
        setSelectedPhoto(null);
    };

    const confirmSimpleCheckIn = async () => {
        if (
            !checkInModalStreak ||
            !onStreakTap ||
            isSubmittingCheckIn
        ) return;

        const completedStreak = checkInModalStreak;
        setIsSubmittingCheckIn(true);

        try {
            const succeeded = await onStreakTap(completedStreak.id);

            if (succeeded !== true) return;

            setCheckInModalStreak(null);
            setCheckInMode('options');
            setCheckInMessage('');
            setSelectedPhotoName('');
            setSelectedPhoto(null);

            void maybeShowNotificationPrompt(completedStreak);
        } finally {
            setIsSubmittingCheckIn(false);
        }
    };

    const confirmMessageCheckIn =
        async () => {
            if (
                !checkInModalStreak ||
                !onSendCheckInMessage ||
                isSubmittingCheckIn
            ) {
                return;
            }

            const normalizedMessage =
                checkInMessage.trim();

            if (!normalizedMessage) {
                alert(
                    'Please enter a message first.'
                );

                return;
            }

            try {
                setIsSubmittingCheckIn(true);

                const succeeded =
                    await onSendCheckInMessage(
                        checkInModalStreak.id,
                        normalizedMessage,
                        10
                    );

                if (succeeded) {
                    void maybeShowNotificationPrompt(checkInModalStreak);
                    setCheckInModalStreak(null);
                    setCheckInMode('options');
                    setCheckInMessage('');
                    setSelectedPhotoName('');
                    setSelectedPhoto(null);
                }
            } finally {
                setIsSubmittingCheckIn(false);
            }
        };

    const handleReminderPing = async (
        streakId: number,
        event: React.MouseEvent
    ) => {
        event.stopPropagation();

        if (
            sendingReminderId === streakId ||
            !onSendReminderPing
        ) {
            return;
        }

        try {
            setSendingReminderId(
                streakId
            );

            const succeeded =
                await onSendReminderPing(
                    streakId
                );

            if (!succeeded) {
                return;
            }

            setReminderSentId(
                streakId
            );

            window.setTimeout(() => {
                setReminderSentId(current =>
                    current === streakId
                        ? null
                        : current
                );
            }, 2500);
        } finally {
            setSendingReminderId(
                null
            );
        }
    };

    const confirmPhotoCheckIn =
        async () => {
            if (
                !checkInModalStreak ||
                !selectedPhoto ||
                !onSendCheckInPhoto ||
                isSubmittingCheckIn
            ) {
                return;
            }

            try {
                setIsSubmittingCheckIn(true);

                const succeeded =
                    await onSendCheckInPhoto(
                        checkInModalStreak.id,
                        selectedPhoto,
                        10
                    );

                if (!succeeded) {
                    return;
                }

                void maybeShowNotificationPrompt(checkInModalStreak);
                setCheckInModalStreak(null);
                setCheckInMode('options');
                setCheckInMessage('');
                setSelectedPhotoName('');
                setSelectedPhoto(null);
            } finally {
                setIsSubmittingCheckIn(false);
            }
        };

    const isStreakyStreak = (
        streak?: Streak | null
    ) => {
        if (!streak) {
            return false;
        }

        return (
            streak.partnerId ===
            STREAKY_USER_ID ||
            streak.members?.some(
                member =>
                    member.userId ===
                    STREAKY_USER_ID
            ) === true
        );
    };

    const getContentStreak = (content: any) => {
        return streaks.find(
            streak => streak.id === content.streakId
        );
    };

    const getContentSenderInitials = (
        senderName?: string
    ) => {
        const normalizedName =
            senderName?.trim() || 'Unknown member';

        const nameParts = normalizedName
            .split(/\s+/)
            .filter(Boolean);

        if (nameParts.length === 1) {
            return nameParts[0]
                .substring(0, 2)
                .toUpperCase();
        }

        return nameParts
            .slice(0, 2)
            .map(part => part[0])
            .join('')
            .toUpperCase();
    };

    const getContentSentTime = (
        createdAt?: string
    ) => {
        if (!createdAt) {
            return '';
        }

        const createdDate =
            new Date(createdAt);

        if (
            Number.isNaN(
                createdDate.getTime()
            )
        ) {
            return '';
        }

        return createdDate.toLocaleString(
            undefined,
            {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
            }
        );
    };

    const getContentAccentColor = (content: any) => {
        const streak = streaks.find(s => s.id === content.streakId);

        if (!streak) return 'rgb(20 184 166)';

        if (streak.color.includes('orange'))
            return 'rgb(249 115 22)';

        if (streak.color.includes('violet') || streak.color.includes('purple'))
            return 'rgb(168 85 247)';

        if (streak.color.includes('pink') || streak.color.includes('rose'))
            return 'rgb(236 72 153)';

        if (streak.color.includes('sky') || streak.color.includes('blue'))
            return 'rgb(59 130 246)';

        if (streak.color.includes('emerald') || streak.color.includes('teal'))
            return 'rgb(20 184 166)';

        return 'rgb(20 184 166)';
    };

    const getScheduleLabel = (
        requiredCheckIns?: number,
        cycleLength?: number,
        cycleUnit?: string
    ) => {
        const normalizedRequired = Math.max(
            1,
            requiredCheckIns ?? 1
        );

        const normalizedLength = Math.max(
            1,
            cycleLength ?? 1
        );

        const normalizedUnit =
            cycleUnit === 'Week'
                ? 'week'
                : cycleUnit === 'Month'
                    ? 'month'
                    : 'day';

        if (
            normalizedRequired === 1 &&
            normalizedLength === 1 &&
            normalizedUnit === 'day'
        ) {
            return 'Once daily';
        }

        const periodLabel =
            normalizedLength === 1
                ? normalizedUnit
                : `${normalizedUnit}s`;

        if (normalizedRequired === 1) {
            if (
                normalizedLength === 1 &&
                normalizedUnit === 'week'
            ) {
                return 'Weekly';
            }

            if (
                normalizedLength === 1 &&
                normalizedUnit === 'month'
            ) {
                return 'Monthly';
            }

            return (
                `Once every ${normalizedLength} ` +
                `${periodLabel}`
            );
        }

        return (
            `${normalizedRequired} check-ins every ` +
            `${normalizedLength} ${periodLabel}`
        );
    };

    const isDefaultDailySchedule = (streak: Streak) => {
        return (
            (streak.requiredCheckIns ?? 1) === 1 &&
            (streak.cycleLength ?? 1) === 1 &&
            (streak.cycleUnit ?? 'Day') === 'Day'
        );
    };

    const getCycleEndLabel = (cycleEndsAt?: string) => {
        if (!cycleEndsAt) {
            return 'the current deadline';
        }

        const endDate = new Date(cycleEndsAt);

        return endDate.toLocaleString(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    };

    const getTimeRemainingLabel = (
        cycleEndsAt?: string
    ) => {
        if (!cycleEndsAt) {
            return 'soon';
        }

        const millisecondsRemaining =
            new Date(cycleEndsAt).getTime() -
            Date.now();

        if (millisecondsRemaining <= 0) {
            return 'now';
        }

        const totalMinutes = Math.ceil(
            millisecondsRemaining /
            60000
        );

        const days = Math.floor(
            totalMinutes / 1440
        );

        const hours = Math.floor(
            (totalMinutes % 1440) / 60
        );

        const minutes =
            totalMinutes % 60;

        if (days > 0) {
            return `${days}d ${hours}h`;
        }

        if (hours > 0) {
            return `${hours}h ${minutes}m`;
        }

        return `${minutes}m`;
    };

    const getStreakCountUnitLabel = (streak: Streak) => {
        const count = streak.streakCount;
        const cycleLength = Math.max(1, streak.cycleLength ?? 1);
        const cycleUnit = streak.cycleUnit ?? 'Day';

        const singularUnit =
            cycleUnit === 'Week'
                ? 'week'
                : cycleUnit === 'Month'
                    ? 'month'
                    : 'day';

        if (cycleLength === 1) {
            return count === 1
                ? singularUnit
                : `${singularUnit}s`;
        }

        return count === 1
            ? `${cycleLength}-${singularUnit} streak`
            : `${cycleLength}-${singularUnit} streaks`;
    };

    const getStreakVisualState = (
        streak: Streak
    ) => {
        const userDone =
            streak.userCompletedCycle ??
            streak.userCheckedInToday ??
            false;

        const otherMembers =
            streak.members?.filter(
                member =>
                    !member.isCurrentUser
            ) ?? [];

        const partnerDone =
            streak.isGroupStreak
                ? streak.allMembersCompletedCycle ===
                true
                : streak.partnerCompletedCycle ??
                streak.partnerCheckedInToday ??
                false;

        const allOtherMembersDone =
            streak.isGroupStreak
                ? otherMembers.length > 0 &&
                otherMembers.every(
                    member =>
                        member.completedCycle
                )
                : partnerDone;

        const requiredCheckIns =
            Math.max(
                1,
                streak.requiredCheckIns ?? 1
            );

        const usesMultipleCheckIns =
            requiredCheckIns > 1;

        if (
            userDone &&
            (
                streak.isGroupStreak
                    ? streak.allMembersCompletedCycle ===
                    true
                    : partnerDone
            )
        ) {
            return {
                priority: 4,
                label:
                    streak.cycleUnit === 'Week'
                        ? 'Completed this week'
                        : streak.cycleUnit === 'Month'
                            ? 'Completed this month'
                            : 'Completed today',

                detail:
                    usesMultipleCheckIns
                        ? 'All required check-ins are complete.'
                        : 'Everyone completed the streak.',

                emoji: '🟢',

                cardClass:
                    'shadow-[0_0_18px_rgba(16,185,129,0.16)]',

                chipClass:
                    'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',

                pulseStyle: undefined
            };
        }

        if (userDone) {
            return {
                priority: 3,

                label:
                    streak.isGroupStreak
                        ? 'Waiting on group'
                        : 'Waiting on partner',

                detail:
                    usesMultipleCheckIns
                        ? 'Your required check-ins are complete.'
                        : 'Your streak is complete.',

                emoji: '🔵',

                cardClass:
                    'shadow-[0_0_18px_rgba(59,130,246,0.20)]',

                chipClass:
                    'bg-blue-500/15 text-blue-400 border-blue-500/25',

                pulseStyle: {
                    animation:
                        'picabilityBluePulse 4s ease-in-out infinite'
                }
            };
        }

        if (!partnerDone) {
            return {
                priority: 2,
                label: 'In progress',

                detail:
                    usesMultipleCheckIns
                        ? 'Required check-ins are still open.'
                        : 'Streak not completed yet.',

                emoji: '🟡',

                cardClass:
                    'shadow-[0_0_24px_rgba(245,158,11,0.30)]',

                chipClass:
                    'bg-amber-500/15 text-amber-400 border-amber-500/25',

                pulseStyle: {
                    animation:
                        'picabilityAmberPulse 3s ease-in-out infinite'
                }
            };
        }

        return {
            priority: 1,
            label: 'Your turn',

            detail:
                streak.isGroupStreak
                    ? allOtherMembersDone
                        ? 'Everyone else is done.'
                        : 'Other members are making progress.'
                    : 'Your partner is done.',

            emoji: '🔥',

            cardClass:
                'shadow-[0_0_30px_rgba(249,115,22,0.38)] scale-[1.005]',

            chipClass:
                'bg-orange-500/20 text-orange-400 border-orange-500/30',

            pulseStyle: {
                animation:
                    'picabilityFirePulse 2.4s ease-in-out infinite'
            }
        };
    };

    const getStreakReward = (count: number) => {
        if (count >= 1000) return "🚀🌟";
        if (count >= 500) return "🌋";
        if (count >= 400) return "🐉";
        if (count >= 300) return "💎";
        if (count >= 200) return "👑";
        if (count >= 150) return "🏆";
        if (count >= 100) return "☄️";
        if (count >= 80) return "🌶️";
        if (count >= 50) return "💥";
        if (count >= 30) return "⚡";
        if (count >= 20) return "🔥";
        if (count >= 10) return "✨";
        if (count >= 5) return "💨";
        if (count >= 3) return "💧";
        if (count >= 1) return "🧊";

        return null;
    };

    const sortedStreaks = [...streaks].sort((a, b) => {
        return getStreakVisualState(a).priority - getStreakVisualState(b).priority;
    });

    const activeStreaks = sortedStreaks.filter(s => s.isActive !== false);
    const brokenStreaks = streaks.filter(s => s.isActive === false);

    const actionableStreakInvites =
        streakInvites.filter(invite =>
            !invite.isGroupRequest ||
            invite.currentUserStatus !== 'Accepted'
        );

    const acceptedGroupInvites =
        streakInvites.filter(invite =>
            invite.isGroupRequest &&
            invite.currentUserStatus === 'Accepted'
        );

    useEffect(() => {
        if (!viewingContent) {
            viewerContentIdRef.current = null;
            return;
        }

        const durationMs =
            (viewingContent.viewDurationSeconds || 10) * 1000;

        // CHECKIN_TIMER_FINAL_V3
        if (viewerContentIdRef.current !== viewingContent.id) {
            viewerContentIdRef.current = viewingContent.id;
            viewerRemainingMsRef.current = durationMs;
            setViewerProgress(100);
        }

        if (reportingViewedContent || submittingCheckInReport) {
            return;
        }

        const startedAt = Date.now();
        const initialRemainingMs = viewerRemainingMsRef.current;

        const interval = window.setInterval(() => {
            const elapsed = Date.now() - startedAt;
            const remainingMs = Math.max(0, initialRemainingMs - elapsed);

            viewerRemainingMsRef.current = remainingMs;

            setViewerProgress(
                Math.max(0, (remainingMs / durationMs) * 100)
            );

            if (remainingMs <= 0) {
                window.clearInterval(interval);
                closeViewingContent();
            }
        }, 50);

        return () => {
            window.clearInterval(interval);

            viewerRemainingMsRef.current = Math.max(
                0,
                initialRemainingMs - (Date.now() - startedAt)
            );
        };
    }, [
        viewingContent?.id,
        reportingViewedContent,
        submittingCheckInReport
    ]);

    useEffect(() => {
        promptHandledRef.current = false;
        setShowPushPrompt(false);
        setPushReady(false);
        setPushEnabled(false);

        void refreshNotificationPreferences().catch(error => {
            console.warn('Notification preferences unavailable:', error);
        });
    }, [user?.id, user?.token]);

    useEffect(() => {
        if (!showSettings) return;

        void refreshNotificationPreferences().catch(error => {
            console.warn('Notification preferences unavailable:', error);
        });
    }, [showSettings]);

    return (
        <>
            <style>
                {`
      @keyframes picabilityGreenPulse {
        0%, 100% { opacity: 0.85; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.01); }
      }

      @keyframes picabilityBluePulse {
        0%, 100% { opacity: 0.8; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.015); }
      }

      @keyframes picabilityAmberPulse {
        0%, 100% { opacity: 0.78; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.025); }
      }

      @keyframes picabilityFirePulse {
        0%, 100% { opacity: 0.82; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.035); }
      }
    `}
            </style>
            <div
                className="
                    relative
                    min-h-screen picability-ios-tracker
                    px-4
                    py-5
                    sm:p-6
                    bg-transparent
                "
                        >
                <div className="relative z-10">
                {/* Header */}
                <div className="flex items-start justify-between gap-4 mb-8">
                    <div className="flex flex-col min-w-0">
                        <h1 className={`text-2xl font-semibold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                            My Streaks
                        </h1>
                        <div className="flex items-center gap-2 mt-1">
                            <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                    Hi,{' '}
                                    <ProfileUserLink
                                        userName={
                                            user?.userName ?? ''
                                        }
                                        onOpenProfile={
                                            onOpenProfile ??
                                            (() => { })
                                        }
                                        className="font-semibold text-teal-500 hover:text-teal-400"
                                    >
                                        {user?.userName}
                                    </ProfileUserLink>
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {/*<button*/}
                        {/*  onClick={() => setShowInvites(!showInvites)}*/}
                        {/*  className={`flex items-center justify-center w-12 h-12 rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 hover:scale-105 relative ${*/}
                        {/*    isDark ? 'bg-slate-800 hover:bg-slate-750' : 'bg-white'*/}
                        {/*  }`}*/}
                        {/*>*/}
                        {/*  <Mail className={`w-5 h-5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`} />*/}
                        {/*  {streakInvites.length > 0 && (*/}
                        {/*    <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 rounded-full border-2 border-slate-900 flex items-center justify-center text-[10px] text-white font-bold">*/}
                        {/*      {streakInvites.length}*/}
                        {/*    </span>*/}
                        {/*  )}*/}
                        {/*</button>*/}

                        {showInvites && (
                            <div className={`absolute top-14 right-0 w-72 z-50 rounded-2xl shadow-2xl p-2 border animate-in fade-in slide-in-from-top-2 ${isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-100 text-slate-900'
                                }`}>
                                <div className="p-3 border-b border-slate-700/50 mb-1">
                                    <h3 className="text-xs font-bold uppercase tracking-widest text-teal-500">Streak Invitations</h3>
                                </div>
                                {streakInvites.length === 0 ? (
                                    <p className="text-xs p-4 text-center text-slate-500">No pending streak requests</p>
                                ) : (
                                    <div className="max-h-64 overflow-y-auto space-y-1">
                                        {streakInvites.map((invite) => {
                                            const isAccepted = acceptedIds.includes(invite.id);
                                            return (
                                                <div key={invite.id} className={`p-3 rounded-xl flex items-center justify-between transition-colors duration-300 ${isAccepted ? 'bg-emerald-500/20' : isDark ? 'bg-slate-700/50' : 'bg-slate-50'
                                                    }`}>
                                                    <div className="flex flex-col min-w-0 pr-2">
                                                        <ProfileUserLink
                                                            userName={invite.senderName}
                                                            onOpenProfile={
                                                                onOpenProfile ??
                                                                (() => { })
                                                            }
                                                            className="text-sm font-bold truncate hover:text-teal-400"
                                                        >
                                                            {invite.senderName}
                                                        </ProfileUserLink>
                                                        <span className="text-[10px] text-slate-400 truncate">Habit: {invite.habitName}</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            isAccepted ||
                                                            acceptingRequestId !==
                                                            null
                                                        }
                                                        onClick={(event) =>
                                                            void handleAcceptInviteClick(
                                                                invite,
                                                                event
                                                            )
                                                        }
                                                        className={`p-2 rounded-lg transition-all duration-300 ${isAccepted
                                                            ? 'bg-emerald-500 text-white scale-110'
                                                            : 'bg-teal-600 text-white hover:bg-teal-500'
                                                            }`}
                                                        title="Accept streak request"
                                                    >
                                                        {isAccepted ? <CheckCircle2 size={14} className="animate-in zoom-in" /> : <Check size={14} />}
                                                    </button>

                                                    <button
                                                        disabled={isAccepted}
                                                        onClick={() => {
                                                            onRejectInvite?.(
                                                                invite.id,
                                                                invite.isGroupRequest === true
                                                            );
                                                        }}
                                                        className="p-2 rounded-lg bg-rose-600 text-white hover:bg-rose-500 transition-all duration-300"
                                                        title="Reject streak request"
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        {pendingFriendRequestCount > 0 && (
                            <button
                                type="button"
                                onClick={onFriends}
                                className={`relative flex items-center justify-center w-12 h-12 rounded-2xl shadow-sm transition-all ${isDark
                                        ? 'bg-slate-800 hover:bg-slate-750'
                                        : 'bg-white'
                                    }`}
                                title="View friend requests"
                                aria-label={`${pendingFriendRequestCount} pending friend ${pendingFriendRequestCount === 1
                                        ? 'request'
                                        : 'requests'
                                    }`}
                            >
                                <Users
                                    className={`w-5 h-5 ${isDark
                                            ? 'text-slate-300'
                                            : 'text-slate-700'
                                        }`}
                                />

                                <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-rose-500 border-2 border-slate-900 flex items-center justify-center text-[10px] leading-none text-white font-bold">
                                    {pendingFriendRequestCount > 99
                                        ? '99+'
                                        : pendingFriendRequestCount}
                                </span>
                            </button>
                        )}



                        <button onClick={onToggleDark} className={`flex items-center justify-center w-12 h-12 rounded-2xl shadow-sm transition-all ${isDark ? 'bg-slate-800 hover:bg-slate-750' : 'bg-white'}`}>
                            {isDark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-slate-600" />}
                        </button>

                        <button
                            onClick={() => { setShowAccountSettings(false); setShowBlockedUsers(false); setShowSettings(true); }} title="Settings" aria-label="Settings" className={`flex items-center justify-center w-12 h-12 rounded-2xl shadow-sm transition-all border border-transparent hover:border-rose-500/30 ${isDark ? 'bg-slate-800 hover:bg-slate-750' : 'bg-white'}`}>
                            <Settings className="w-5 h-5 text-slate-500" />
                        </button>
                    </div>
                </div>

                {/* PICABILITY_SETTINGS_V3 */}
                {showSettings && createPortal(
                    <div
                        className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 backdrop-blur-sm"
                        style={{
                            paddingTop: 'max(16px, env(safe-area-inset-top))',
                            paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
                            paddingLeft: '16px',
                            paddingRight: '16px'
                        }}
                        onClick={() => {
                            setShowAccountSettings(false);
                            setShowBlockedUsers(false);
                            setShowSettings(false);
                        }}
                    >
                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-label={showAccountSettings ? 'Account' : showBlockedUsers ? 'Blocked users' : 'Settings'}
                            onClick={event => event.stopPropagation()}
                            className={`w-full max-w-sm max-h-full overflow-y-auto overscroll-contain rounded-3xl border p-5 shadow-2xl ${
                                isDark
                                    ? 'bg-slate-900 border-slate-700 text-slate-100'
                                    : 'bg-white border-slate-200 text-slate-800'
                            }`}
                        >
                            <div className="flex items-center gap-3 mb-5">
                                {showAccountSettings || showBlockedUsers ? (
                                    <button
                                        type="button"
                                        aria-label="Back to settings"
                                        onClick={() => {
                                            setShowAccountSettings(false);
                                            setShowBlockedUsers(false);
                                        }}
                                        className={`p-3 rounded-xl ${
                                            isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                        }`}
                                    >
                                        <LucideIcons.ArrowLeft className="w-5 h-5" />
                                    </button>
                                ) : (
                                    <div className="w-10 h-10 rounded-2xl bg-teal-500/15 text-teal-500 flex items-center justify-center">
                                        <Settings className="w-5 h-5" />
                                    </div>
                                )}

                                <h2 className="flex-1 text-xl font-bold">
                                    {showAccountSettings ? 'Account' : showBlockedUsers ? 'Blocked users' : 'Settings'}
                                </h2>

                                <button
                                    type="button"
                                    aria-label="Close settings"
                                    onClick={() => {
                                        setShowAccountSettings(false);
                                        setShowBlockedUsers(false);
                                        setShowSettings(false);
                                    }}
                                    className={`p-3 rounded-xl text-slate-500 ${
                                        isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                    }`}
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {showBlockedUsers ? (
                                <BlockedUsersPanel
                                    isDark={isDark}
                                    onUnblockSuccess={onUnblockSuccess}
                                />
                            ) : showAccountSettings ? (
                                <div className="space-y-5">

                                    <div>
                                        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-widest text-slate-500">
                                            Profile information
                                        </h3>

                                        <div className={`rounded-2xl overflow-hidden divide-y ${
                                            isDark
                                                ? 'bg-slate-800 divide-slate-700'
                                                : 'bg-slate-50 divide-slate-200'
                                        }`}>
                                            <div className="px-4 py-4">
                                                <div className="text-xs text-slate-500 mb-1">
                                                    Username
                                                </div>
                                                <div className="font-semibold break-all">
                                                    {user.userName || 'Unavailable'}
                                                </div>
                                            </div>

                                            <div className="px-4 py-4">
                                                <div className="text-xs text-slate-500 mb-1">
                                                    Email address
                                                </div>
                                                <div className="font-semibold break-all">
                                                    {user.email || 'Unavailable'}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div>
                                        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-widest text-slate-500">
                                            Legal
                                        </h3>

                                        <div className={`rounded-2xl overflow-hidden divide-y ${
                                            isDark
                                                ? 'bg-slate-800 divide-slate-700'
                                                : 'bg-slate-50 divide-slate-200'
                                        }`}>
                                            <a
                                                href="https://picability.vercel.app/privacy/"
                                                className={`flex items-center gap-3 px-4 py-4 ${
                                                    isDark ? 'hover:bg-slate-700' : 'hover:bg-slate-100'
                                                }`}
                                            >
                                                <LucideIcons.ShieldCheck className="w-5 h-5 text-slate-500" />
                                                <span className="flex-1 text-sm font-semibold">
                                                    Privacy policy
                                                </span>
                                                <LucideIcons.ChevronRight className="w-4 h-4 text-slate-500" />
                                            </a>

                                            <a
                                                href="https://picability.vercel.app/terms/"
                                                className={`flex items-center gap-3 px-4 py-4 ${
                                                    isDark ? 'hover:bg-slate-700' : 'hover:bg-slate-100'
                                                }`}
                                            >
                                                <LucideIcons.FileText className="w-5 h-5 text-slate-500" />
                                                <span className="flex-1 text-sm font-semibold">
                                                    Terms of service
                                                </span>
                                                <LucideIcons.ChevronRight className="w-4 h-4 text-slate-500" />
                                            </a>
                                        </div>
                                    </div>

                                    <DeleteAccountPanel
                                        token={user.token}
                                        onDeleted={onAccountDeleted}
                                        isDark={isDark}
                                    />
                                </div>
                            ) : (
                                <div className="space-y-5">

                                    <div>
                                        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-widest text-slate-500">
                                            Account
                                        </h3>

                                        <button
                                            type="button"
                                            onClick={() => setShowAccountSettings(true)}
                                            className={`w-full flex items-center gap-3 rounded-2xl px-4 py-4 text-left ${
                                                isDark
                                                    ? 'bg-slate-800 hover:bg-slate-700'
                                                    : 'bg-slate-50 hover:bg-slate-100'
                                            }`}
                                        >
                                            <LucideIcons.UserRound className="w-5 h-5 text-teal-500" />
                                            <span className="flex-1 text-sm font-semibold">
                                                Account settings
                                            </span>
                                            <LucideIcons.ChevronRight className="w-4 h-4 text-slate-500" />
                                        </button>
                                    </div>

                                    <div>
                                        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-widest text-slate-500">
                                            Notifications
                                        </h3>

                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={pushEnabled}
                                            aria-label="Notifications"
                                            disabled={pushBusy || !pushReady}
                                            onClick={() => {
                                                void changeNotificationPreference(!pushEnabled);
                                            }}
                                            className={`w-full flex items-center gap-3 rounded-2xl px-4 py-4 text-left disabled:opacity-50 ${
                                                isDark
                                                    ? 'bg-slate-800 hover:bg-slate-700'
                                                    : 'bg-slate-50 hover:bg-slate-100'
                                            }`}
                                        >
                                            <Bell className="w-5 h-5 text-teal-500" />

                                            <span className="flex-1">
                                                <span className="block text-sm font-semibold">
                                                    Notifications
                                                </span>
                                                <span className="block text-xs text-slate-500">
                                                    Streak reminders and activity
                                                </span>
                                            </span>

                                            <span className={`relative w-11 h-6 rounded-full transition-colors ${
                                                pushEnabled ? 'bg-teal-500' : 'bg-slate-400'
                                            }`}>
                                                <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                                                    pushEnabled ? 'translate-x-5' : ''
                                                }`} />
                                            </span>
                                        </button>
                                    </div>

                                    <div>
                                        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-widest text-slate-500">
                                            Privacy &amp; Safety
                                        </h3>

                                        <div className={`rounded-2xl overflow-hidden divide-y ${
                                            isDark
                                                ? 'bg-slate-800 divide-slate-700'
                                                : 'bg-slate-50 divide-slate-200'
                                        }`}>
                                            <button
                                                type="button"
                                                onClick={() => setShowBlockedUsers(true)}
                                                className={`w-full flex items-center gap-3 px-4 py-4 text-left ${
                                                    isDark ? 'hover:bg-slate-700' : 'hover:bg-slate-100'
                                                }`}
                                            >
                                                <LucideIcons.ShieldBan className="w-5 h-5 shrink-0 text-teal-500" />
                                                <span className="flex-1 text-sm font-semibold">
                                                    Blocked users
                                                </span>
                                                <LucideIcons.ChevronRight className="w-4 h-4 text-slate-500" />
                                            </button>

                                            <a
                                                href="mailto:picability.support@gmail.com?subject=Picability%20Support%20Request"
                                                className={`flex items-center gap-3 px-4 py-4 ${
                                                    isDark ? 'hover:bg-slate-700' : 'hover:bg-slate-100'
                                                }`}
                                            >
                                                <Mail className="w-5 h-5 shrink-0 text-slate-500" />
                                                <span className="flex-1 min-w-0">
                                                    <span className="block text-sm font-semibold">
                                                        Contact support
                                                    </span>
                                                    <span className="block mt-1 text-xs break-all text-slate-500">
                                                        picability.support@gmail.com
                                                    </span>
                                                </span>
                                                <LucideIcons.ChevronRight className="w-4 h-4 shrink-0 text-slate-500" />
                                            </a>
                                        </div>
                                    </div>

                                    {user?.id === '04d68eab-7cb3-4c2e-82a1-d2b1801a250a' && onOpenModeration && (
                                        <div>
                                            <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-widest text-slate-500">
                                                Administration
                                            </h3>

                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setShowSettings(false);
                                                    onOpenModeration();
                                                }}
                                                className={`w-full flex items-center gap-3 rounded-2xl px-4 py-4 text-left ${
                                                    isDark
                                                        ? 'bg-slate-800 hover:bg-slate-700'
                                                        : 'bg-slate-50 hover:bg-slate-100'
                                                }`}
                                            >
                                                <LucideIcons.ShieldAlert className="w-5 h-5 text-amber-500" />
                                                <span className="flex-1 text-sm font-semibold">
                                                    Admin moderation
                                                </span>
                                                <LucideIcons.ChevronRight className="w-4 h-4 text-slate-500" />
                                            </button>
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowSettings(false);
                                            setShowLogoutPrompt(true);
                                        }}
                                        className={`w-full flex items-center gap-3 rounded-2xl px-4 py-4 text-left ${
                                            isDark
                                                ? 'bg-slate-800 hover:bg-slate-700'
                                                : 'bg-slate-50 hover:bg-slate-100'
                                        }`}
                                    >
                                        <LogOut className="w-5 h-5 text-slate-500" />
                                        <span className="flex-1 text-sm font-semibold">
                                            Log out
                                        </span>
                                        <LucideIcons.ChevronRight className="w-4 h-4 text-slate-500" />
                                    </button>
                                </div>
                            )}
                        </section>
                    </div>,
                    document.body
                )}

                {showLogoutPrompt && createPortal(
                    <div className="fixed inset-0 z-[140] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                        <div
                            className={`w-full max-w-sm rounded-3xl p-6 shadow-2xl border ${isDark
                                    ? 'bg-slate-900 border-slate-700 text-slate-100'
                                    : 'bg-white border-slate-200 text-slate-800'
                                }`}
                        >
                            <h2 className="text-xl font-bold mb-2">
                                Log out?
                            </h2>

                            <p
                                className={`text-sm mb-6 ${isDark
                                        ? 'text-slate-400'
                                        : 'text-slate-500'
                                    }`}
                            >
                                Are you sure you want to log out?
                            </p>

                            <div className="flex gap-3">
                                <button
                                    onClick={() => setShowLogoutPrompt(false)}
                                    className={`flex-1 py-3 rounded-2xl font-semibold transition-all ${isDark
                                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                        }`}
                                >
                                    Cancel
                                </button>

                                <button
                                    onClick={() => {
                                        setShowLogoutPrompt(false);
                                        onLogout();
                                    }}
                                    className="flex-1 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold transition-all"
                                >
                                    Log Out
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

                {/* Streaks List */}
                <div className="w-full max-w-2xl mx-auto space-y-4 mb-6 px-0 sm:px-0">
                    {actionableStreakInvites.length > 0 && (
                        <div className="space-y-3">
                            <h2 className={`text-sm font-bold uppercase tracking-widest ${isDark ? 'text-slate-400' : 'text-slate-500'
                                }`}>
                                Incoming Streak Requests
                            </h2>

                            {actionableStreakInvites.map((invite) => {
                                const IconComponent = (LucideIcons as any)[invite.habitIcon] || LucideIcons.Target;

                                return (
                                    <div
                                        key={`incoming-${invite.id}`}
                                        className={`w-full rounded-3xl p-6 shadow-md border-2 border-dashed transition-all ${isDark
                                            ? 'bg-amber-500/10 border-amber-500/30'
                                            : 'bg-amber-50 border-amber-300'
                                            }`}
                                    >
                                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                            <div className="flex items-start gap-4 w-full min-w-0">
                                                <div className={`flex items-center justify-center w-16 h-16 min-w-[4rem] min-h-[4rem] shrink-0 rounded-2xl bg-gradient-to-br ${invite.color || 'from-amber-500 to-orange-600'} shadow-lg`}>
                                                    <IconComponent className="w-8 h-8 text-white" />
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <h3 className={`text-lg font-semibold leading-tight whitespace-normal break-words ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                                                        {invite.habitName}
                                                    </h3>
                                                    <p
                                                        className={`text-sm ${isDark
                                                                ? 'text-slate-400'
                                                                : 'text-slate-600'
                                                            }`}
                                                    >
                                                        <ProfileUserLink
                                                            userName={invite.senderName}
                                                            onOpenProfile={
                                                                onOpenProfile ??
                                                                (() => { })
                                                            }
                                                            className="font-semibold hover:text-teal-400"
                                                        >
                                                            {invite.senderName}
                                                        </ProfileUserLink>

                                                        {invite.isGroupRequest
                                                            ? ' invited you to join a group streak'
                                                            : ' invited you to start this streak'}
                                                    </p>

                                                    {invite.isGroupRequest && (
                                                        <div className="mt-3 space-y-2">
                                                            <div className="inline-flex items-center gap-2 rounded-full bg-teal-500/15 px-3 py-1 text-xs font-semibold text-teal-400">
                                                                <Users className="w-3.5 h-3.5" />
                                                                Group streak
                                                            </div>

                                                            <div
                                                                className={`rounded-2xl p-3 ${isDark
                                                                        ? 'bg-slate-900/40'
                                                                        : 'bg-white/70'
                                                                    }`}
                                                            >
                                                                <p
                                                                    className={`text-xs font-semibold mb-2 ${isDark
                                                                            ? 'text-slate-300'
                                                                            : 'text-slate-700'
                                                                        }`}
                                                                >
                                                                    Participants
                                                                </p>

                                                                <div className="space-y-1.5">
                                                                    <div className="flex items-center justify-between gap-3 text-xs">
                                                                        <ProfileUserLink
                                                                            userName={invite.senderName}
                                                                            onOpenProfile={
                                                                                onOpenProfile ??
                                                                                (() => { })
                                                                            }
                                                                            className={
                                                                                isDark
                                                                                    ? 'text-slate-300 hover:text-teal-400'
                                                                                    : 'text-slate-700 hover:text-teal-600'
                                                                            }
                                                                        >
                                                                            {invite.senderName}
                                                                        </ProfileUserLink>

                                                                        <span className="text-teal-500 font-semibold">
                                                                            Creator
                                                                        </span>
                                                                    </div>

                                                                    {(invite.members ?? []).map(
                                                                        (member: any) => (
                                                                            <div
                                                                                key={member.userId}
                                                                                className="flex items-center justify-between gap-3 text-xs"
                                                                            >
                                                                                <ProfileUserLink
                                                                                    userName={member.userName}
                                                                                    onOpenProfile={
                                                                                        onOpenProfile ??
                                                                                        (() => { })
                                                                                    }
                                                                                    className={
                                                                                        isDark
                                                                                            ? 'text-slate-300 hover:text-teal-400'
                                                                                            : 'text-slate-700 hover:text-teal-600'
                                                                                    }
                                                                                >
                                                                                    {member.userName}
                                                                                </ProfileUserLink>

                                                                                <span
                                                                                    className={`font-semibold ${member.status === 'Accepted'
                                                                                            ? 'text-emerald-500'
                                                                                            : 'text-amber-500'
                                                                                        }`}
                                                                                >
                                                                                    {member.status}
                                                                                </span>
                                                                            </div>
                                                                        )
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div
                                                        className={`inline-flex max-w-full items-center mt-2 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-normal leading-snug ${isDark
                                                                ? 'bg-slate-700/70 text-slate-300'
                                                                : 'bg-slate-100 text-slate-600'
                                                            }`}
                                                    >
                                                        {getScheduleLabel(
                                                            invite.requiredCheckIns,
                                                            invite.cycleLength,
                                                            invite.cycleUnit
                                                        )}
                                                    </div>

                                                    <p className="text-xs text-amber-500 font-semibold mt-2">
                                                        Waiting for your response
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                                <button
                                                    type="button"
                                                    onClick={(event) =>
                                                        void handleAcceptInviteClick(
                                                            invite,
                                                            event
                                                        )
                                                    }
                                                    disabled={
                                                        acceptingRequestId !==
                                                        null
                                                    }
                                                    className={`flex-1 sm:flex-none px-4 py-3 rounded-2xl text-white font-bold transition-all ${acceptingRequestId ===
                                                            invite.id
                                                            ? 'bg-emerald-700/70 cursor-wait'
                                                            : acceptingRequestId !==
                                                                null
                                                                ? 'bg-emerald-700/50 opacity-60 cursor-not-allowed'
                                                                : 'bg-emerald-600 hover:bg-emerald-500'
                                                        }`}
                                                >
                                                    {acceptingRequestId ===
                                                        invite.id
                                                        ? 'Accepting...'
                                                        : 'Accept'}
                                                </button>

                                                <button
                                                    onClick={() =>
                                                        onRejectInvite?.(
                                                            invite.id,
                                                            invite.isGroupRequest === true
                                                        )
                                                    }
                                                    className="flex-1 sm:flex-none px-4 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold transition-all"
                                                >
                                                    Reject
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {(
                        sentStreakRequests.length > 0 ||
                        acceptedGroupInvites.length > 0
                    ) && (
                        <div className="space-y-3">
                            <h2 className={`text-sm font-bold uppercase tracking-widest ${isDark ? 'text-slate-400' : 'text-slate-500'
                                }`}>
                                Pending Streaks
                            </h2>

                            {acceptedGroupInvites.map(invite => {
                                const IconComponent =
                                    (LucideIcons as any)[
                                    invite.habitIcon
                                    ] ||
                                    LucideIcons.Target;

                                const pendingCount =
                                    (invite.members ?? []).filter(
                                        (member: any) =>
                                            member.status === 'Pending'
                                    ).length;

                                return (
                                    <div
                                        key={`accepted-group-${invite.id}`}
                                        className={`relative w-full rounded-3xl p-5 sm:p-6 shadow-sm border transition-all ${isDark
                                                ? 'bg-slate-900 border-slate-700/70'
                                                : 'bg-white border-slate-200'
                                            }`}
                                    >
                                        <div className="flex flex-col gap-4">
                                            <div className="flex items-start gap-4 min-w-0">
                                                <div
                                                    className={`flex items-center justify-center w-16 h-16 min-w-[4rem] min-h-[4rem] shrink-0 rounded-2xl bg-gradient-to-br ${invite.color ||
                                                        'from-teal-500 to-cyan-600'
                                                        } shadow-lg opacity-80`}
                                                >
                                                    <IconComponent className="w-8 h-8 text-white" />
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <h3
                                                        className={`text-lg font-semibold leading-tight whitespace-normal break-words ${isDark
                                                                ? 'text-slate-100'
                                                                : 'text-slate-800'
                                                            }`}
                                                    >
                                                        {invite.habitName}
                                                    </h3>

                                                    <div className="mt-1">
                                                        <div className="flex items-center gap-2">
                                                            <Users className="w-4 h-4 text-teal-500" />

                                                            <p
                                                                className={`text-sm font-medium ${isDark
                                                                        ? 'text-slate-300'
                                                                        : 'text-slate-700'
                                                                    }`}
                                                            >
                                                                Group streak · {
                                                                    (invite.members?.length ?? 0) + 1
                                                                } members
                                                            </p>
                                                        </div>

                                                        <div
                                                            className={`mt-3 rounded-2xl p-3 ${isDark
                                                                    ? 'bg-slate-900/40'
                                                                    : 'bg-slate-50'
                                                                }`}
                                                        >
                                                            <p
                                                                className={`text-xs font-semibold mb-2 ${isDark
                                                                        ? 'text-slate-400'
                                                                        : 'text-slate-500'
                                                                    }`}
                                                            >
                                                                Invitation status
                                                            </p>

                                                            <div className="space-y-2">
                                                                <div className="flex items-center justify-between gap-4">
                                                                    <ProfileUserLink
                                                                        userName={invite.senderName}
                                                                        onOpenProfile={
                                                                            onOpenProfile ??
                                                                            (() => { })
                                                                        }
                                                                        className={`text-sm truncate font-semibold ${isDark
                                                                                ? 'text-slate-200 hover:text-teal-400'
                                                                                : 'text-slate-700 hover:text-teal-600'
                                                                            }`}
                                                                    >
                                                                        {invite.senderName}
                                                                    </ProfileUserLink>

                                                                    <span className="text-xs font-semibold shrink-0 text-teal-500">
                                                                        Creator
                                                                    </span>
                                                                </div>

                                                                {(invite.members ?? []).map(
                                                                    (member: any) => {
                                                                        const isCurrentUser =
                                                                            member.userId ===
                                                                            user?.id;

                                                                        return (
                                                                            <div
                                                                                key={member.userId}
                                                                                className="flex items-center justify-between gap-4"
                                                                            >
                                                                                {isCurrentUser ? (
                                                                                    <ProfileUserLink
                                                                                        userName={user?.userName ?? ''}
                                                                                        onOpenProfile={
                                                                                            onOpenProfile ??
                                                                                            (() => { })
                                                                                        }
                                                                                        className={`text-sm truncate ${isDark
                                                                                                ? 'text-slate-200 hover:text-teal-400'
                                                                                                : 'text-slate-700 hover:text-teal-600'
                                                                                            }`}
                                                                                    >
                                                                                        You
                                                                                    </ProfileUserLink>
                                                                                ) : (
                                                                                    <ProfileUserLink
                                                                                        userName={member.userName}
                                                                                        onOpenProfile={
                                                                                            onOpenProfile ??
                                                                                            (() => { })
                                                                                        }
                                                                                        className={`text-sm truncate ${isDark
                                                                                                ? 'text-slate-200 hover:text-teal-400'
                                                                                                : 'text-slate-700 hover:text-teal-600'
                                                                                            }`}
                                                                                    >
                                                                                        {member.userName}
                                                                                    </ProfileUserLink>
                                                                                )}

                                                                                <span
                                                                                    className={`text-xs font-semibold shrink-0 ${member.status === 'Accepted'
                                                                                            ? 'text-emerald-500'
                                                                                            : member.status === 'Rejected'
                                                                                                ? 'text-rose-500'
                                                                                                : 'text-amber-500'
                                                                                        }`}
                                                                                >
                                                                                    {member.status}
                                                                                </span>
                                                                            </div>
                                                                        );
                                                                    }
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div
                                                        className={`inline-flex items-center mt-2 px-2.5 py-1 rounded-full text-xs font-semibold ${isDark
                                                                ? 'bg-slate-700/70 text-slate-300'
                                                                : 'bg-slate-100 text-slate-600'
                                                            }`}
                                                    >
                                                        {getScheduleLabel(
                                                            invite.requiredCheckIns,
                                                            invite.cycleLength,
                                                            invite.cycleUnit
                                                        )}
                                                    </div>

                                                    <p className="text-xs text-amber-500 font-semibold mt-2">
                                                        {pendingCount === 0
                                                            ? 'Starting group streak…'
                                                            : `${pendingCount} ${pendingCount === 1
                                                                ? 'person'
                                                                : 'people'
                                                            } awaiting response`}
                                                    </p>
                                                </div>
                                            </div>

                                            <div
                                                className={`flex items-center justify-end pt-4 border-t ${isDark
                                                        ? 'border-slate-700/70'
                                                        : 'border-slate-200'
                                                    }`}
                                            >
                                                <div
                                                    className={`px-4 py-2 rounded-2xl text-sm font-bold ${isDark
                                                            ? 'bg-slate-700 text-slate-300'
                                                            : 'bg-slate-100 text-slate-600'
                                                        }`}
                                                >
                                                    Pending
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {sentStreakRequests.map((request) => {
                                const IconComponent = (LucideIcons as any)[request.habitIcon] || LucideIcons.Target;

                                return (
                                    <div
                                        key={`sent-${request.id}`}
                                        className={`relative w-full rounded-3xl p-5 sm:p-6 shadow-sm border transition-all ${isDark
                                                ? 'bg-slate-800/40 border-slate-700/70'
                                                : 'bg-white border-slate-200'
                                            }`}
                                    >
                                        <div className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 gap-y-4 sm:grid-cols-[4rem_minmax(0,1fr)_auto] sm:items-stretch">
                                            <div
                                                className={`flex items-center justify-center w-16 h-16 min-w-[4rem] min-h-[4rem] shrink-0 rounded-2xl bg-gradient-to-br ${request.color ||
                                                    'from-slate-500 to-slate-600'
                                                    } shadow-lg opacity-80`}
                                            >
                                                <IconComponent className="w-8 h-8 text-white" />
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                    <h3 className={`text-lg font-semibold leading-tight whitespace-normal break-words ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                                                        {request.habitName}
                                                    </h3>
                                                    {request.isGroupRequest ? (
                                                        <div className="mt-1">
                                                            <div className="flex items-center gap-2">
                                                                <Users className="w-4 h-4 text-teal-500" />

                                                                <p
                                                                    className={`text-sm font-medium ${isDark
                                                                            ? 'text-slate-300'
                                                                            : 'text-slate-700'
                                                                        }`}
                                                                >
                                                                    Group streak · {(request.members?.length ?? 0) + 1} members
                                                                </p>
                                                            </div>

                                                            <div
                                                                className={`mt-3 rounded-2xl p-3 ${isDark
                                                                        ? 'bg-slate-900/40'
                                                                        : 'bg-slate-50'
                                                                    }`}
                                                            >
                                                                <p
                                                                    className={`text-xs font-semibold mb-2 ${isDark
                                                                            ? 'text-slate-400'
                                                                            : 'text-slate-500'
                                                                        }`}
                                                                >
                                                                    Invitation status
                                                                </p>

                                                                <div className="space-y-2">
                                                                    {(request.members ?? []).map(
                                                                        (member: any) => (
                                                                            <div
                                                                                key={member.userId}
                                                                                className="flex items-center justify-between gap-4"
                                                                            >
                                                                                <ProfileUserLink
                                                                                    userName={member.userName}
                                                                                    onOpenProfile={
                                                                                        onOpenProfile ??
                                                                                        (() => { })
                                                                                    }
                                                                                    className={`text-sm truncate ${isDark
                                                                                            ? 'text-slate-200 hover:text-teal-400'
                                                                                            : 'text-slate-700 hover:text-teal-600'
                                                                                        }`}
                                                                                >
                                                                                    {member.userName}
                                                                                </ProfileUserLink>

                                                                                <span
                                                                                    className={`text-xs font-semibold shrink-0 ${member.status === 'Accepted'
                                                                                            ? 'text-emerald-500'
                                                                                            : member.status === 'Rejected'
                                                                                                ? 'text-rose-500'
                                                                                                : 'text-amber-500'
                                                                                        }`}
                                                                                >
                                                                                    {member.status}
                                                                                </span>
                                                                            </div>
                                                                        )
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <p
                                                            className={`text-sm ${isDark
                                                                    ? 'text-slate-400'
                                                                    : 'text-slate-600'
                                                                }`}
                                                        >
                                                            Requested with{' '}

                                                            <ProfileUserLink
                                                                userName={request.receiverName}
                                                                onOpenProfile={
                                                                    onOpenProfile ??
                                                                    (() => { })
                                                                }
                                                                className="font-semibold hover:text-teal-400"
                                                            >
                                                                {request.receiverName}
                                                            </ProfileUserLink>
                                                        </p>
                                                    )}

                                                    <div
                                                        className={`inline-flex max-w-full items-center mt-2 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-normal leading-snug ${isDark
                                                                ? 'bg-slate-700/70 text-slate-300'
                                                                : 'bg-slate-100 text-slate-600'
                                                            }`}
                                                    >
                                                        {getScheduleLabel(
                                                            request.requiredCheckIns,
                                                            request.cycleLength,
                                                            request.cycleUnit
                                                        )}
                                                    </div>

                                                <p className="text-xs text-amber-500 font-semibold mt-2">
                                                    {request.isGroupRequest
                                                        ? `${request.members?.filter(
                                                            (member: any) =>
                                                                member.status === 'Pending'
                                                        ).length ?? 0
                                                        } awaiting response`
                                                        : 'Pending response ⏳'}
                                                </p>
                                            </div>

                                            <div
                                                className={`col-span-2 flex items-center justify-end gap-3 sm:col-span-1 sm:col-start-3 sm:row-start-1 ${request.isGroupRequest
                                                        ? 'sm:self-end'
                                                        : 'sm:self-center'
                                                    }`}
                                            >
                                                <div
                                                    className={`inline-flex h-10 items-center justify-center px-5 rounded-2xl text-sm font-bold ${isDark
                                                            ? 'bg-slate-700 text-slate-300'
                                                            : 'bg-slate-100 text-slate-600'
                                                        }`}
                                                >
                                                    Pending
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setCancelPendingRequest(
                                                            request
                                                        )
                                                    }
                                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/10 text-rose-500 shadow-sm transition-all hover:bg-rose-500 hover:text-white"
                                                    title="Cancel pending streak request"
                                                    aria-label="Cancel pending streak request"
                                                >
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {activeStreaks.length > 0 && (
                        <h2 className={`text-sm font-bold uppercase tracking-widest ${isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}>
                            Active Streaks
                        </h2>
                    )}

                    {showPushPrompt && createPortal(
                        <div className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                            <div className={`w-full max-w-sm rounded-3xl p-6 shadow-2xl border ${
                                isDark
                                    ? 'bg-slate-900 border-slate-700 text-slate-100'
                                    : 'bg-white border-slate-200 text-slate-800'
                            }`}>
                                <div className="mx-auto mb-5 flex items-center justify-center w-16 h-16 rounded-full bg-teal-500/15">
                                    <BellRing className="w-8 h-8 text-teal-500" />
                                </div>

                                <h2 className="text-xl font-bold text-center mb-2">
                                    Stay on track
                                </h2>

                                <p className="text-sm text-center text-slate-500 mb-5">
                                    Keep your streaks alive with timely notifications.
                                </p>

                                <div className="space-y-4 mb-6 text-sm">
                                    <div className="flex items-center gap-3">
                                        <Flame className="w-5 h-5 text-teal-500" />
                                        Streak reminders
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <Users className="w-5 h-5 text-teal-500" />
                                        Friend activity
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <MessageCircle className="w-5 h-5 text-teal-500" />
                                        Partner check-ins
                                    </div>
                                </div>

                                <button
                                    disabled={pushBusy}
                                    onClick={async () => {
                                        const enabled = await changeNotificationPreference(true);

                                        if (enabled) {
                                            setShowPushPrompt(false);
                                        }
                                    }}
                                    className="w-full py-4 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white font-bold disabled:opacity-50"
                                >
                                    {pushBusy ? 'Enabling...' : 'Enable notifications'}
                                </button>

                                <button
                                    disabled={pushBusy}
                                    onClick={() => setShowPushPrompt(false)}
                                    className="w-full mt-3 py-3 rounded-2xl font-semibold text-slate-500"
                                >
                                    Maybe later
                                </button>
                            </div>
                        </div>,
                        document.body
                    )}

{activeStreaks.map((streak) => {
                        const isExpanded = expandedStreakId === streak.id;
                        const isBroken = streak.isActive === false;
                        const IconComponent = (LucideIcons as any)[streak.habitIcon] || LucideIcons.Target;
                        const visualState = getStreakVisualState(streak);

                        const streakMembers =
                            streak.members ?? [];

                        const currentUserMember =
                            streakMembers.find(
                                member => member.isCurrentUser
                            );

                        const streakyMember =
                            streakMembers.find(
                                member =>
                                    member.userId ===
                                    STREAKY_USER_ID
                            );

                        const isStreakyStreak =
                            streakyMember !== undefined ||
                            streak.partnerId ===
                            STREAKY_USER_ID;

                        const groupWaitingNames =
                            (streak.waitingOnMembers ?? [])
                                .map(member =>
                                    member.isCurrentUser
                                        ? 'you'
                                        : member.userName
                                );

                        const groupWaitingLabel =
                            groupWaitingNames.length === 0
                                ? 'Everyone completed'
                                : groupWaitingNames.length === 1
                                    ? `Waiting on ${groupWaitingNames[0]}`
                                    : groupWaitingNames.length === 2
                                        ? `Waiting on ${groupWaitingNames[0]} and ${groupWaitingNames[1]}`
                                        : `Waiting on ${groupWaitingNames
                                            .slice(0, -1)
                                            .join(', ')}, and ${groupWaitingNames[
                                        groupWaitingNames.length - 1
                                        ]
                                        }`;

                        const allMembersCompletedCycle =
                            streak.isGroupStreak
                                ? streak.allMembersCompletedCycle === true
                                : streak.bothCompletedCycle ??
                                false;

                        const requiredCheckIns =
                            Math.max(1, streak.requiredCheckIns ?? 1);

                        const userCycleCheckIns =
                            Math.min(
                                requiredCheckIns,
                                streak.userCycleCheckInCount ??
                                (streak.userCheckedInToday ? 1 : 0)
                            );

                        const partnerCycleCheckIns =
                            Math.min(
                                requiredCheckIns,
                                streak.partnerCycleCheckInCount ??
                                (streak.partnerCheckedInToday ? 1 : 0)
                            );

                        const userCompletedCycle =
                            streak.userCompletedCycle ??
                            userCycleCheckIns >= requiredCheckIns;

                        const partnerCompletedCycle =
                            streak.partnerCompletedCycle ??
                            partnerCycleCheckIns >= requiredCheckIns;

                        const bothCompletedCycle =
                            streak.bothCompletedCycle ??
                            (userCompletedCycle && partnerCompletedCycle);

                        const canCheckIn =
                            streak.canCheckInCurrentCycle ??
                            streak.canCheckInToday ??
                            false;

                        const customFrequency =
                            !isDefaultDailySchedule(streak);

                        const usesMultipleCheckIns =
                            requiredCheckIns > 1;

                        const userProgressPercent =
                            Math.min(
                                100,
                                (userCycleCheckIns / requiredCheckIns) * 100
                            );

                        const partnerProgressPercent =
                            Math.min(
                                100,
                                (partnerCycleCheckIns / requiredCheckIns) * 100
                            );


                        const bubbleAccentClass = streak.color.includes('orange') ? 'border-orange-500 text-orange-400'
                            : streak.color.includes('violet') || streak.color.includes('purple') ? 'border-purple-500 text-purple-400'
                                : streak.color.includes('rose') || streak.color.includes('pink') ? 'border-pink-500 text-pink-400'
                                    : streak.color.includes('sky') || streak.color.includes('blue') ? 'border-blue-500 text-blue-400'
                                        : streak.color.includes('emerald') || streak.color.includes('teal') ? 'border-teal-500 text-teal-400'
                                            : 'border-teal-500 text-teal-400';

                        const unreadQueueForThisStreak =
                            getUnreadQueueForStreak(
                                streak.id
                            );

                        const unreadForThisStreak =
                            unreadQueueForThisStreak[0] ??
                            null;

                        const unreadContentCount =
                            unreadQueueForThisStreak.length;

                        const unreadMessageCount =
                            unreadQueueForThisStreak.filter(
                                content =>
                                    content.contentType ===
                                    'Message'
                            ).length;

                        const unreadPhotoCount =
                            unreadQueueForThisStreak.filter(
                                content =>
                                    content.contentType ===
                                    'Photo'
                            ).length;

                        const hasMessageBubble =
                            unreadMessageCount > 0;

                        const hasPhotoBubble =
                            unreadPhotoCount > 0;

                        const hasMixedContentBubble =
                            hasMessageBubble &&
                            hasPhotoBubble;

                        const rewardEmoji =
                            getStreakReward(
                                streak.streakCount
                            );



                        return (
                            <div
                                key={streak.id}
                                style={!isBroken ? visualState.pulseStyle : undefined}
                                className={`relative w-full rounded-3xl overflow-visible transition-all duration-500 ${!isBroken ? visualState.cardClass : ''} ${isBroken ? 'grayscale opacity-70 scale-[0.98]' : ''}`}
                            >
                                <button
                                    onClick={() => handleStreakClick(streak.id)}
                                    className={`group w-full relative overflow-hidden rounded-3xl p-6 shadow-sm transition-all duration-300 hover:scale-[1.01] ${isDark ? 'bg-slate-900' : 'bg-white'} ${isExpanded ? 'rounded-b-none' : ''}`}
                                >
                                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-start">
                                        <div className="flex items-start sm:items-center gap-3 min-w-0 pr-4">
                                            <div className={`flex items-center justify-center w-16 h-16 min-w-[4rem] min-h-[4rem] shrink-0 rounded-2xl bg-gradient-to-br ${isBroken ? 'from-slate-500 to-slate-600' : streak.color} shadow-lg`}>
                                                <IconComponent className="w-8 h-8 text-white" />
                                            </div>
                                            <div className="text-left min-w-0 flex-1">
                                                <div className="flex items-start gap-2 min-w-0">
                                                    <h3 className={`text-base sm:text-lg font-semibold leading-tight whitespace-normal break-words min-w-0 ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                                                        {streak.habitName} {isBroken && '💔'}
                                                    </h3>

                                                    {rewardEmoji && (
                                                        <div
                                                            title={`${streak.streakCount} day streak reward`}
                                                            className={`shrink-0 px-2 py-1 rounded-full text-sm leading-none ${isDark
                                                                ? 'bg-slate-700/60'
                                                                : 'bg-slate-100'
                                                                }`}
                                                        >
                                                            {rewardEmoji}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2 mt-1 max-w-[210px] sm:max-w-none">
                                                    {streak.isGroupStreak ? (
                                                        <div className="inline-flex items-center gap-2">
                                                            <div
                                                                className={`flex items-center justify-center w-6 h-6 rounded-full ${isDark
                                                                        ? 'bg-teal-500/15 text-teal-400'
                                                                        : 'bg-teal-100 text-teal-700'
                                                                    }`}
                                                            >
                                                                <Users className="w-3.5 h-3.5" />
                                                            </div>

                                                            <span
                                                                className={`text-sm ${isDark
                                                                        ? 'text-slate-400'
                                                                        : 'text-slate-600'
                                                                    }`}
                                                            >
                                                                Group streak · {streak.memberCount ??
                                                                    streakMembers.length} members
                                                            </span>
                                                        </div>
                                                    ) : (
                                                            <div className="inline-flex items-center gap-2">
                                                                {isStreakyStreak ? (
                                                                    <img
                                                                        src="/streaky.png"
                                                                        alt="Streaky"
                                                                        className="w-6 h-6 rounded-full object-cover shrink-0"
                                                                    />
                                                                ) : (
                                                                    <div
                                                                        className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium ${isDark
                                                                                ? 'bg-slate-700 text-slate-300'
                                                                                : 'bg-slate-200 text-slate-700'
                                                                            }`}
                                                                    >
                                                                        {streak.userAvatar}
                                                                    </div>
                                                                )}

                                                                <span
                                                                    className={`text-sm ${isDark
                                                                            ? 'text-slate-400'
                                                                            : 'text-slate-600'
                                                                        }`}
                                                                >
                                                                    with{' '}

                                                                    <ProfileUserLink
                                                                        userName={streak.userName}
                                                                        onOpenProfile={
                                                                            onOpenProfile ??
                                                                            (() => { })
                                                                        }
                                                                        className="font-semibold hover:text-teal-400"
                                                                    >
                                                                        {streak.userName}
                                                                    </ProfileUserLink>
                                                                </span>
                                                            </div>
                                                    )}

                                                    {isExpanded && !isBroken && (
                                                        <div
                                                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${isDark
                                                                    ? 'bg-slate-700/70 text-slate-300'
                                                                    : 'bg-slate-100 text-slate-600'
                                                                }`}
                                                        >
                                                            {getScheduleLabel(
                                                                streak.requiredCheckIns,
                                                                streak.cycleLength,
                                                                streak.cycleUnit
                                                            )}
                                                        </div>
                                                    )}

                                                    {!isBroken && (
                                                        <div className={`inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full border text-[11px] sm:text-xs font-bold whitespace-nowrap ${visualState.chipClass}`}>
                                                            <span>{visualState.emoji}</span>
                                                            <span>{visualState.label}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-start justify-end gap-2 shrink-0 pt-0 w-[72px]">
                                            <div className="flex flex-col items-center">
                                                <div className={`text-2xl sm:text-3xl font-bold ${isBroken ? 'text-slate-500' : 'bg-gradient-to-br ' + streak.color + ' bg-clip-text text-transparent'}`}>{streak.streakCount}</div>
                                                <span
                                                    className={`text-xs font-medium text-center leading-tight ${isDark ? 'text-slate-400' : 'text-slate-600'
                                                        }`}
                                                >
                                                    {getStreakCountUnitLabel(streak)}
                                                </span>
                                            </div>
                                            <ChevronDown className={`w-5 h-5 transition-transform duration-300 ${isDark ? 'text-slate-400' : 'text-slate-600'} ${isExpanded ? 'rotate-180' : ''}`} />
                                        </div>
                                    </div>
                                </button>

                                {!isBroken &&
                                    unreadContentCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={(event) => {
                                                event.stopPropagation();

                                                if (
                                                    unreadForThisStreak
                                                ) {
                                                    openUnreadContent(
                                                        unreadForThisStreak
                                                    );
                                                }
                                            }}
                                            aria-label={`${unreadContentCount} unread ${unreadContentCount === 1
                                                    ? 'check-in item'
                                                    : 'check-in items'
                                                }`}
                                            title={
                                                unreadContentCount === 1
                                                    ? `${unreadForThisStreak
                                                        ?.contentType ===
                                                        'Photo'
                                                        ? 'Photo'
                                                        : 'Message'
                                                    } from ${unreadForThisStreak
                                                        ?.senderName ??
                                                    'a group member'
                                                    }`
                                                    : `${unreadContentCount} unread check-in items`
                                            }
                                            className={`absolute top-1/2 -right-1 -translate-y-1/2 sm:-right-12 z-20 w-10 h-10 sm:w-[60px] sm:h-[48px] rounded-full shadow-xl border-2 flex items-center justify-center hover:scale-105 transition-all ${isDark
                                                    ? 'bg-slate-800'
                                                    : 'bg-white'
                                                } ${bubbleAccentClass}`}
                                        >
                                            {hasMixedContentBubble ? (
                                                <div className="relative w-6 h-6">
                                                    <MessageCircle className="absolute left-0 bottom-0 w-4 h-4" />

                                                    <ImageIcon className="absolute right-0 top-0 w-4 h-4" />
                                                </div>
                                            ) : hasPhotoBubble ? (
                                                <ImageIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                                            ) : (
                                                <MessageCircle className="w-5 h-5 sm:w-7 sm:h-7" />
                                            )}

                                            <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white dark:border-slate-800 shadow">
                                                {unreadContentCount > 99
                                                    ? '99+'
                                                    : unreadContentCount}
                                            </span>
                                        </button>
                                    )}

                                {isExpanded && (
                                    <div className={`rounded-b-3xl overflow-hidden shadow-lg border-t ${isDark
                                        ? 'bg-slate-900 border-slate-700/50'
                                        : 'bg-white border-slate-100'
                                            }`}>
                                        <div className="p-6">
                                            {!isBroken && (
                                                <div className="mb-4">
                                                    {streak.isGroupStreak ? (
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                            {streakMembers.map(member => {
                                                                const memberCheckIns = Math.min(
                                                                    requiredCheckIns,
                                                                    member.cycleCheckInCount ?? 0
                                                                );

                                                                const memberProgressPercent = Math.min(
                                                                    100,
                                                                    (memberCheckIns / requiredCheckIns) * 100
                                                                );

                                                                return (
                                                                    <div
                                                                        key={member.userId}
                                                                        className={`p-3 rounded-2xl ${member.completedCycle
                                                                                ? 'bg-emerald-500/15'
                                                                                : isDark
                                                                                    ? 'bg-slate-700/50'
                                                                                    : 'bg-slate-100'
                                                                            }`}
                                                                    >
                                                                        <div className="flex items-center justify-between gap-3">
                                                                            <div className="min-w-0">
                                                                                {member.isCurrentUser ? (
                                                                                    <ProfileUserLink
                                                                                        userName={user?.userName ?? ''}
                                                                                        onOpenProfile={
                                                                                            onOpenProfile ??
                                                                                            (() => { })
                                                                                        }
                                                                                        className={`block text-sm font-bold truncate ${member.completedCycle
                                                                                                ? 'text-emerald-500 hover:text-emerald-400'
                                                                                                : isDark
                                                                                                    ? 'text-slate-200 hover:text-teal-400'
                                                                                                    : 'text-slate-700 hover:text-teal-600'
                                                                                            }`}
                                                                                    >
                                                                                        You
                                                                                    </ProfileUserLink>
                                                                                ) : (
                                                                                    <ProfileUserLink
                                                                                        userName={member.userName}
                                                                                        onOpenProfile={
                                                                                            onOpenProfile ??
                                                                                            (() => { })
                                                                                        }
                                                                                        className={`block text-sm font-bold truncate ${member.completedCycle
                                                                                                ? 'text-emerald-500 hover:text-emerald-400'
                                                                                                : isDark
                                                                                                    ? 'text-slate-200 hover:text-teal-400'
                                                                                                    : 'text-slate-700 hover:text-teal-600'
                                                                                            }`}
                                                                                    >
                                                                                        {member.userName}
                                                                                    </ProfileUserLink>
                                                                                )}

                                                                                {member.isCreator && (
                                                                                    <span className="block text-[10px] font-semibold text-teal-500 mt-0.5">
                                                                                        Creator
                                                                                    </span>
                                                                                )}
                                                                            </div>

                                                                            <span
                                                                                className={`text-xs font-bold shrink-0 ${member.completedCycle
                                                                                        ? 'text-emerald-500'
                                                                                        : isDark
                                                                                            ? 'text-slate-400'
                                                                                            : 'text-slate-500'
                                                                                    }`}
                                                                            >
                                                                                {customFrequency
                                                                                    ? `${memberCheckIns}/${requiredCheckIns}`
                                                                                    : member.completedCycle
                                                                                        ? 'Done'
                                                                                        : 'Waiting'}
                                                                            </span>
                                                                        </div>

                                                                        <div
                                                                            className={`mt-3 h-2 rounded-full overflow-hidden ${isDark
                                                                                    ? 'bg-slate-800'
                                                                                    : 'bg-slate-200'
                                                                                }`}
                                                                        >
                                                                            <div
                                                                                className={`h-full rounded-full transition-all duration-500 ${member.completedCycle
                                                                                        ? 'bg-emerald-500'
                                                                                        : member.isCurrentUser
                                                                                            ? 'bg-teal-500'
                                                                                            : 'bg-violet-500'
                                                                                    }`}
                                                                                style={{
                                                                                    width: `${memberProgressPercent}%`
                                                                                }}
                                                                            />
                                                                        </div>

                                                                        <p
                                                                            className={`mt-2 text-xs ${member.completedCycle
                                                                                    ? 'text-emerald-500'
                                                                                    : isDark
                                                                                        ? 'text-slate-400'
                                                                                        : 'text-slate-500'
                                                                                }`}
                                                                        >
                                                                            {member.completedCycle
                                                                                ? 'Completed ✅'
                                                                                : `${requiredCheckIns - memberCheckIns} remaining`}
                                                                        </p>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    ) : (
                                                        <div className="grid grid-cols-2 gap-3">
                                                            <div
                                                                className={`p-3 rounded-2xl ${userCompletedCycle
                                                                        ? 'bg-emerald-500/15'
                                                                        : isDark
                                                                            ? 'bg-slate-700/50'
                                                                            : 'bg-slate-100'
                                                                    }`}
                                                            >
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <span
                                                                        className={`text-sm font-bold ${userCompletedCycle
                                                                                ? 'text-emerald-500'
                                                                                : isDark
                                                                                    ? 'text-slate-200'
                                                                                    : 'text-slate-700'
                                                                            }`}
                                                                    >
                                                                        You
                                                                    </span>

                                                                    <span
                                                                        className={`text-xs font-bold ${userCompletedCycle
                                                                                ? 'text-emerald-500'
                                                                                : isDark
                                                                                    ? 'text-slate-400'
                                                                                    : 'text-slate-500'
                                                                            }`}
                                                                    >
                                                                        {customFrequency
                                                                            ? `${userCycleCheckIns}/${requiredCheckIns}`
                                                                            : userCompletedCycle
                                                                                ? 'Done'
                                                                                : 'Waiting'}
                                                                    </span>
                                                                </div>

                                                                {customFrequency ? (
                                                                    <div
                                                                        className={`mt-3 h-2 rounded-full overflow-hidden ${isDark
                                                                                ? 'bg-slate-800'
                                                                                : 'bg-slate-200'
                                                                            }`}
                                                                    >
                                                                        <div
                                                                            className={`h-full rounded-full transition-all duration-500 ${userCompletedCycle
                                                                                    ? 'bg-emerald-500'
                                                                                    : 'bg-teal-500'
                                                                                }`}
                                                                            style={{
                                                                                width: `${userProgressPercent}%`
                                                                            }}
                                                                        />
                                                                    </div>
                                                                ) : (
                                                                    <div
                                                                        className={`mt-1 text-xs ${userCompletedCycle
                                                                                ? 'text-emerald-500'
                                                                                : isDark
                                                                                    ? 'text-slate-400'
                                                                                    : 'text-slate-500'
                                                                            }`}
                                                                    >
                                                                        {userCompletedCycle
                                                                            ? 'Checked in ✅'
                                                                            : 'Waiting ⏳'}
                                                                    </div>
                                                                )}
                                                            </div>

                                                                <div
                                                                    className={`p-3 rounded-2xl ${partnerCompletedCycle
                                                                            ? 'bg-emerald-500/15'
                                                                            : isDark
                                                                                ? 'bg-slate-700/50'
                                                                                : 'bg-slate-100'
                                                                        }`}
                                                                >
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <div className="flex items-center gap-2 min-w-0">
                                                                            {isStreakyStreak && (
                                                                                <img
                                                                                    src="/streaky.png"
                                                                                    alt=""
                                                                                    className="w-7 h-7 rounded-full object-cover shrink-0"
                                                                                />
                                                                            )}

                                                                            <ProfileUserLink
                                                                                userName={streak.userName}
                                                                                onOpenProfile={
                                                                                    onOpenProfile ??
                                                                                    (() => { })
                                                                                }
                                                                                className={`text-sm font-bold ${partnerCompletedCycle
                                                                                        ? 'text-emerald-500 hover:text-emerald-400'
                                                                                        : isDark
                                                                                            ? 'text-slate-200 hover:text-teal-400'
                                                                                            : 'text-slate-700 hover:text-teal-600'
                                                                                    }`}
                                                                            >
                                                                                {streak.userName}
                                                                            </ProfileUserLink>
                                                                        </div>

                                                                        <span
                                                                            className={`text-xs font-bold shrink-0 ${partnerCompletedCycle
                                                                                    ? 'text-emerald-500'
                                                                                    : isDark
                                                                                        ? 'text-slate-400'
                                                                                        : 'text-slate-500'
                                                                                }`}
                                                                        >
                                                                            {isStreakyStreak
                                                                                ? userCompletedCycle
                                                                                    ? 'Done'
                                                                                    : 'Ready'
                                                                                : customFrequency
                                                                                    ? `${partnerCycleCheckIns}/${requiredCheckIns}`
                                                                                    : partnerCompletedCycle
                                                                                        ? 'Done'
                                                                                        : 'Waiting'}
                                                                        </span>
                                                                    </div>

                                                                    {isStreakyStreak ? (
                                                                        <p
                                                                            className={`mt-2 text-xs ${userCompletedCycle
                                                                                    ? 'text-emerald-500'
                                                                                    : isDark
                                                                                        ? 'text-slate-400'
                                                                                        : 'text-slate-500'
                                                                                }`}
                                                                        >
                                                                            {userCompletedCycle
                                                                                ? 'Streaky is so proud of you! :) ✅'
                                                                                : 'Streaky believes in you!'}
                                                                        </p>
                                                                    ) : customFrequency ? (
                                                                        <div
                                                                            className={`mt-3 h-2 rounded-full overflow-hidden ${isDark
                                                                                    ? 'bg-slate-800'
                                                                                    : 'bg-slate-200'
                                                                                }`}
                                                                        >
                                                                            <div
                                                                                className={`h-full rounded-full transition-all duration-500 ${partnerCompletedCycle
                                                                                        ? 'bg-emerald-500'
                                                                                        : 'bg-violet-500'
                                                                                    }`}
                                                                                style={{
                                                                                    width: `${partnerProgressPercent}%`
                                                                                }}
                                                                            />
                                                                        </div>
                                                                    ) : (
                                                                        <div
                                                                            className={`mt-1 text-xs ${partnerCompletedCycle
                                                                                    ? 'text-emerald-500'
                                                                                    : isDark
                                                                                        ? 'text-slate-400'
                                                                                        : 'text-slate-500'
                                                                                }`}
                                                                        >
                                                                            {partnerCompletedCycle
                                                                                ? 'Checked in ✅'
                                                                                : 'Waiting ⏳'}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                        </div>
                                                    )}

                                                    {(customFrequency || streak.isGroupStreak) && (
                                                        <div className="mt-3 text-center">
                                                            <p
                                                                className={`text-sm font-semibold ${allMembersCompletedCycle
                                                                        ? 'text-emerald-500'
                                                                        : currentUserMember?.completedCycle ||
                                                                            userCompletedCycle
                                                                            ? 'text-blue-400'
                                                                            : isDark
                                                                                ? 'text-slate-300'
                                                                                : 'text-slate-600'
                                                                    }`}
                                                            >
                                                                {streak.isGroupStreak
                                                                    ? allMembersCompletedCycle
                                                                        ? 'Completed'
                                                                        : groupWaitingLabel
                                                                    : bothCompletedCycle
                                                                        ? 'Completed'
                                                                        : userCompletedCycle
                                                                            ? `Waiting on ${streak.userName}`
                                                                            : usesMultipleCheckIns
                                                                                ? `${requiredCheckIns -
                                                                                userCycleCheckIns} ${requiredCheckIns -
                                                                                    userCycleCheckIns ===
                                                                                    1
                                                                                    ? 'check-in'
                                                                                    : 'check-ins'
                                                                                } remaining`
                                                                                : 'Not completed yet'}
                                                            </p>

                                                            <p
                                                                className={`text-xs mt-1 ${isDark
                                                                        ? 'text-slate-500'
                                                                        : 'text-slate-400'
                                                                    }`}
                                                            >
                                                                Ends in {getTimeRemainingLabel(
                                                                    streak.cycleEndsAt
                                                                )}
                                                            </p>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {isBroken ? (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); onDismissStreak?.(streak.id); }}
                                                    className="w-full flex items-center justify-center gap-3 py-4 rounded-2xl bg-rose-500/10 text-rose-500 border border-rose-500/20 hover:bg-rose-500 hover:text-white transition-all font-bold shadow-sm"
                                                >
                                                    <Trash2 className="w-5 h-5" />
                                                    Dismiss Broken Streak
                                                </button>
                                            ) : (
                                                <div className="space-y-3">
                                                        <button
                                                            disabled={!canCheckIn}
                                                            onClick={(event) =>
                                                                openCheckInModal(
                                                                    streak,
                                                                    event
                                                                )
                                                            }
                                                            className={`w-full flex items-center justify-center gap-3 py-4 rounded-2xl transition-all duration-300 shadow-md ${canCheckIn
                                                                    ? `bg-gradient-to-r ${streak.color} hover:brightness-110`
                                                                    : 'bg-slate-700/30 cursor-not-allowed grayscale'
                                                                }`}
                                                        >
                                                            {canCheckIn ? (
                                                                <>
                                                                    <CheckCircle2 className="w-6 h-6 text-white animate-bounce" />

                                                                    <span className="font-bold text-white text-lg">
                                                                        {usesMultipleCheckIns
                                                                            ? `Check In · ${userCycleCheckIns}/${requiredCheckIns}`
                                                                            : streak.cycleUnit === 'Week'
                                                                                ? 'Complete This Week'
                                                                                : streak.cycleUnit === 'Month'
                                                                                    ? 'Complete This Month'
                                                                                    : 'Complete Today'}
                                                                    </span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Clock className="w-6 h-6 text-slate-400" />

                                                                    <span className="font-bold text-slate-400 text-lg">
                                                                        {userCompletedCycle
                                                                            ? usesMultipleCheckIns
                                                                                ? 'Required check-ins complete'
                                                                                : 'Streak complete'
                                                                            : streak.timeMessage}
                                                                    </span>
                                                                </>
                                                            )}
                                                        </button>

                                                        {(
                                                            !streak.isGroupStreak ||
                                                            currentUserMember?.isCreator === true
                                                        ) && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(event) => {
                                                                        event.stopPropagation();

                                                                        const confirmationMessage =
                                                                            streak.isGroupStreak
                                                                                ? 'Are you sure you want to cancel this group streak? It will be removed for every group member.'
                                                                                : 'Are you sure you want to cancel this streak? It will be removed for both users.';

                                                                        const confirmed = window.confirm(
                                                                            confirmationMessage
                                                                        );

                                                                        if (confirmed) {
                                                                            onDismissStreak?.(streak.id);
                                                                        }
                                                                    }}
                                                                    className="w-full flex items-center justify-center gap-3 py-3 rounded-2xl bg-rose-500/10 text-rose-500 border border-rose-500/20 hover:bg-rose-500 hover:text-white transition-all font-bold shadow-sm"
                                                                >
                                                                    <Trash2 className="w-5 h-5" />

                                                                    {streak.isGroupStreak
                                                                        ? 'Cancel Group Streak'
                                                                        : 'Cancel Streak'}
                                                                </button>
                                                            )}
                                                </div>
                                            )}
                                            <p
                                                className={`text-center mt-3 text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'
                                                    }`}
                                            >
                                                {isBroken
                                                    ? 'This streak ended. Tap dismiss to remove it.'
                                                    : userCompletedCycle
                                                        ? `Next check in available after ${getCycleEndLabel(
                                                            streak.cycleEndsAt
                                                        )}`
                                                        : usesMultipleCheckIns
                                                            ? `${userCycleCheckIns} of ${requiredCheckIns} check-ins completed`
                                                            : streak.timeMessage}
                                            </p>

                                            <div className="flex items-end justify-between mt-3 gap-4">
                                                <div className="flex min-w-[44px] items-center gap-2">
                                                    {!isBroken &&
                                                        !isStreakyStreak &&
                                                        userCompletedCycle &&
                                                        (
                                                            streak.isGroupStreak
                                                                ? (
                                                                    streak.members?.some(
                                                                        member =>
                                                                            !member.isCurrentUser &&
                                                                            !member.completedCycle
                                                                    ) ?? false
                                                                )
                                                                : !partnerCompletedCycle
                                                        ) && (
                                                            <button
                                                                type="button"
                                                                onClick={(event) =>
                                                                    handleReminderPing(streak.id, event)
                                                                }
                                                                disabled={sendingReminderId === streak.id}
                                                                className={`w-11 h-11 rounded-full border flex items-center justify-center transition-all ${reminderSentId === streak.id
                                                                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                                                                        : isDark
                                                                            ? 'bg-slate-700/40 border-slate-600 text-slate-300 hover:bg-slate-700 hover:text-teal-400'
                                                                            : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200 hover:text-teal-600'
                                                                    } ${sendingReminderId === streak.id
                                                                        ? 'opacity-60 cursor-wait'
                                                                        : ''
                                                                    }`}
                                                            title={
                                                                reminderSentId === streak.id
                                                                    ? 'Reminder sent'
                                                                    : streak.isGroupStreak
                                                                        ? 'Remind incomplete group members'
                                                                        : 'Remind your partner'
                                                            }
                                                            aria-label={
                                                                reminderSentId === streak.id
                                                                    ? 'Reminder sent'
                                                                    : streak.isGroupStreak
                                                                        ? 'Remind incomplete group members to check in'
                                                                        : `Remind ${streak.userName} to check in`
                                                            }
                                                            >
                                                                {reminderSentId === streak.id ? (
                                                                    <Check className="w-5 h-5" />
                                                                ) : (
                                                                    <BellRing className={`w-5 h-5 ${sendingReminderId === streak.id
                                                                            ? 'animate-pulse'
                                                                            : ''
                                                                        }`} />
                                                                )}
                                                            </button>
                                                        )}
                                                    <button
                                                        type="button"
                                                        onClick={event => {
                                                            event.stopPropagation();

                                                            setShareStreak(
                                                                streak
                                                            );
                                                        }}
                                                        className={`
                                                                w-11
                                                                h-11
                                                                rounded-full
                                                                border
                                                                flex
                                                                items-center
                                                                justify-center
                                                                transition-all
                                                                active:scale-95
                                                                ${isDark
                                                                    ? 'bg-slate-700/40 border-slate-600 text-teal-400 hover:bg-slate-700'
                                                                    : 'bg-slate-100 border-slate-200 text-teal-600 hover:bg-slate-200'
                                                                }
                                                            `}
                                                        title="Share streak progress"
                                                        aria-label={`Share ${streak.habitName} streak progress`}
                                                    >
                                                        <Share2 className="w-5 h-5" />
                                                    </button>
                                                </div>

                                                <div className="relative flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={(event) => {
                                                            event.stopPropagation();

                                                            setVisibilityHelpStreakId(
                                                                current =>
                                                                    current === streak.id
                                                                        ? null
                                                                        : streak.id
                                                            );
                                                        }}
                                                        onMouseEnter={() =>
                                                            setVisibilityHelpStreakId(
                                                                streak.id
                                                            )
                                                        }
                                                        onMouseLeave={() =>
                                                            setVisibilityHelpStreakId(
                                                                current =>
                                                                    current === streak.id
                                                                        ? null
                                                                        : current
                                                            )
                                                        }
                                                        className={`flex items-center justify-center w-5 h-5 rounded-full transition-colors ${isDark
                                                                ? 'text-slate-500 hover:text-slate-300'
                                                                : 'text-slate-400 hover:text-slate-600'
                                                            }`}
                                                        aria-label="Explain streak visibility"
                                                        aria-expanded={
                                                            visibilityHelpStreakId ===
                                                            streak.id
                                                        }
                                                    >
                                                        <CircleHelp className="w-4 h-4" />
                                                    </button>

                                                    {visibilityHelpStreakId ===
                                                        streak.id && (
                                                            <div
                                                                className={`absolute right-0 bottom-10 z-50 w-64 rounded-xl px-3 py-2.5 text-xs leading-relaxed shadow-xl border ${isDark
                                                                        ? 'bg-slate-900 border-slate-700 text-slate-300'
                                                                        : 'bg-white border-slate-200 text-slate-600'
                                                                    }`}
                                                                onClick={event =>
                                                                    event.stopPropagation()
                                                                }
                                                            >
                                                                <p>
                                                                    <span className="font-bold">
                                                                        Public:
                                                                    </span>{' '}
                                                                    your friends can see this
                                                                    streak in their feed.
                                                                </p>

                                                                <p className="mt-1.5">
                                                                    <span className="font-bold">
                                                                        Private:
                                                                    </span>{' '}
                                                                    this streak stays hidden
                                                                    from your friends.
                                                                </p>

                                                                {streak.isGroupStreak && (
                                                                    <p
                                                                        className={`mt-2 pt-2 border-t ${isDark
                                                                                ? 'border-slate-700 text-slate-400'
                                                                                : 'border-slate-200 text-slate-500'
                                                                            }`}
                                                                    >
                                                                        Each group member controls
                                                                        visibility for their own
                                                                        friends.
                                                                    </p>
                                                                )}
                                                            </div>
                                                        )}

                                                    <button
                                                        type="button"
                                                        onClick={(event) => {
                                                            event.stopPropagation();

                                                            setVisibilityHelpStreakId(
                                                                null
                                                            );

                                                            onToggleVisibility?.(
                                                                streak.id,
                                                                !(streak.isPublic ?? true)
                                                            );
                                                        }}
                                                        className="flex items-center gap-2"
                                                        title={
                                                            streak.isPublic ?? true
                                                                ? 'Public'
                                                                : 'Private'
                                                        }
                                                    >
                                                        <span
                                                            className={`text-xs font-bold ${streak.isPublic ?? true
                                                                    ? 'text-orange-400'
                                                                    : isDark
                                                                        ? 'text-slate-400'
                                                                        : 'text-slate-600'
                                                                }`}
                                                        >
                                                            {streak.isPublic ?? true
                                                                ? 'Public'
                                                                : 'Private'}
                                                        </span>

                                                        <span
                                                            className={`relative w-16 h-8 rounded-full transition-all duration-300 ${streak.isPublic ?? true
                                                                    ? 'bg-gradient-to-r from-sky-500 to-indigo-600'
                                                                    : isDark
                                                                        ? 'bg-slate-700'
                                                                        : 'bg-slate-300'
                                                                }`}
                                                        >
                                                            <span
                                                                className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-sky-500 shadow-lg flex items-center justify-center transition-all duration-300 ${streak.isPublic ?? true
                                                                        ? 'translate-x-8'
                                                                        : 'translate-x-0'
                                                                    }`}
                                                            >
                                                                {streak.isPublic ?? true ? (
                                                                    <Eye className="w-4 h-4 text-white" />
                                                                ) : (
                                                                    <EyeClosed className="w-4 h-4 text-white" />
                                                                )}
                                                            </span>
                                                        </span>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {checkInModalStreak && createPortal(
                        <div
                            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm px-4 py-6"
                            style={{
                                paddingTop: 'max(24px, env(safe-area-inset-top))',
                                paddingBottom: 'max(24px, env(safe-area-inset-bottom))'
                            }}
                        >
                            <div
                                className={`w-full max-w-md max-h-[calc(100dvh-48px)] overflow-y-auto overscroll-contain rounded-3xl p-6 shadow-2xl border animate-in fade-in zoom-in-95 duration-200 ${isDark
                                        ? 'bg-slate-900 border-slate-700 text-slate-100'
                                        : 'bg-white border-slate-200 text-slate-800'
                                    }`}
                            >
                                <div className="mb-5">
                                    <p className="text-sm font-bold uppercase tracking-widest text-teal-500 mb-2">
                                        Complete Streak
                                    </p>

                                    <h2 className="text-2xl font-bold">
                                        {checkInModalStreak.habitName}
                                    </h2>

                                    <p
                                        className={`text-sm mt-1 ${isDark
                                                ? 'text-slate-400'
                                                : 'text-slate-500'
                                            }`}
                                    >
                                        {isStreakyStreak(
                                            checkInModalStreak
                                        )
                                            ? 'Complete your streak with Streaky.'
                                            : 'How do you want to check in?'}
                                    </p>
                                </div>

                                {checkInMode === 'options' && (
                                    <div className="space-y-3">
                                        <button
                                            onClick={confirmSimpleCheckIn}
                                            className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl font-bold transition-all bg-gradient-to-r ${checkInModalStreak.color} text-white hover:brightness-110`}
                                        >
                                            <span>
                                                {isStreakyStreak(
                                                    checkInModalStreak
                                                )
                                                    ? 'Complete streak'
                                                    : 'Check in'}
                                            </span>

                                            <CheckCircle2 className="w-5 h-5" />
                                        </button>

                                        {!isStreakyStreak(
                                            checkInModalStreak
                                        ) && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setCheckInMode(
                                                                'message'
                                                            )
                                                        }
                                                        className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl font-bold transition-all ${isDark
                                                                ? 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                                                                : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                                                            }`}
                                                    >
                                                        <span>Add message</span>

                                                        <span className="text-xs font-semibold text-teal-400">
                                                            Optional
                                                        </span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setCheckInMode(
                                                                'photo'
                                                            )
                                                        }
                                                        className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl font-bold transition-all ${isDark
                                                                ? 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                                                                : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                                                            }`}
                                                    >
                                                        <span>Add picture</span>

                                                        <span className="text-xs font-semibold text-teal-400">
                                                            Optional
                                                        </span>
                                                    </button>
                                                </>
                                            )}
                                    </div>
                                )}

                                {checkInMode === 'message' && (
                                    <div className="space-y-3">
                                        <textarea
                                            value={checkInMessage}
                                            onChange={(e) => setCheckInMessage(e.target.value)}
                                            maxLength={200}
                                            placeholder="Write a quick check-in message..."
                                            className={`w-full min-h-28 resize-none rounded-2xl p-4 outline-none border transition-all ${isDark
                                                    ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-teal-500'
                                                    : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-teal-500'
                                                }`}
                                        />

                                        <div className="flex items-center justify-between text-xs text-slate-500">
                                            <span>Message expires after 10 seconds once opened.</span>
                                            <span>{checkInMessage.length}/200</span>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={confirmMessageCheckIn}
                                            disabled={isSubmittingCheckIn}
                                            className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl font-bold transition-all ${isSubmittingCheckIn
                                                    ? 'bg-slate-700/40 text-slate-400 cursor-wait'
                                                    : `bg-gradient-to-r ${checkInModalStreak.color} text-white hover:brightness-110`
                                                }`}
                                        >
                                            <span>
                                                {isSubmittingCheckIn
                                                    ? 'Sending check-in...'
                                                    : 'Send message + check in'}
                                            </span>

                                            {isSubmittingCheckIn ? (
                                                <span className="w-5 h-5 rounded-full border-2 border-slate-400 border-t-transparent animate-spin" />
                                            ) : (
                                                <CheckCircle2 className="w-5 h-5" />
                                            )}
                                        </button>

                                        <button
                                            onClick={() => setCheckInMode('options')}
                                            className={`w-full py-3 rounded-2xl font-semibold transition-all ${isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-100'
                                                }`}
                                        >
                                            Back
                                        </button>
                                    </div>
                                )}

                                {checkInMode === 'photo' && (
                                    <div className="space-y-3">
                                        <label
                                            className={`w-full min-h-32 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition-all ${isDark
                                                    ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-teal-500'
                                                    : 'bg-slate-50 border-slate-300 text-slate-600 hover:border-teal-500'
                                                }`}
                                        >
                                            <span className="font-bold">
                                                {selectedPhotoName || 'Choose JPG or PNG'}
                                            </span>
                                            <span className="text-xs text-slate-500">
                                                Photo upload storage comes next
                                            </span>

                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg"
                                                className="hidden"
                                                id="photo-upload-input"
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0];
                                                    if (!file) return;

                                                    const reader = new FileReader();

                                                    reader.onload = () => {
                                                        setSelectedPhoto(reader.result as string);
                                                        setSelectedPhotoName(file.name);

                                                        // Allows selecting the same photo again after closing
                                                        // or replacing the current preview.
                                                        e.target.value = '';
                                                    };

                                                    reader.readAsDataURL(file);
                                                }}
                                            />
                                        </label>

                                        {selectedPhoto && (
                                            <div className="relative overflow-hidden rounded-2xl">
                                                <img
                                                    src={selectedPhoto}
                                                    alt="Selected check-in preview"
                                                    className="w-full max-h-64 object-cover"
                                                />

                                                <button
                                                    type="button"
                                                    onClick={flipSelectedPhotoHorizontally}
                                                    className={`absolute right-3 bottom-3 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold shadow-lg border backdrop-blur-md transition-all active:scale-95 ${isDark
                                                            ? 'bg-slate-900/80 border-slate-600 text-white hover:bg-slate-800'
                                                            : 'bg-white/85 border-slate-200 text-slate-800 hover:bg-white'
                                                        }`}
                                                    aria-label="Flip selfie horizontally"
                                                    title="Flip selfie"
                                                >
                                                    <FlipHorizontal2 className="w-4 h-4" />
                                                    <span>Flip selfie</span>
                                                </button>
                                            </div>
                                        )}

                                        <button
                                            type="button"
                                            onClick={confirmPhotoCheckIn}
                                            disabled={
                                                !selectedPhotoName ||
                                                isSubmittingCheckIn
                                            }
                                            className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl font-bold transition-all ${isSubmittingCheckIn
                                                    ? 'bg-slate-700/40 text-slate-400 cursor-wait'
                                                    : selectedPhotoName
                                                        ? `bg-gradient-to-r ${checkInModalStreak.color} text-white hover:brightness-110`
                                                        : 'bg-slate-700/30 text-slate-500 cursor-not-allowed'
                                                }`}
                                        >
                                            <span>
                                                {isSubmittingCheckIn
                                                    ? 'Sending check-in...'
                                                    : 'Send photo + check in'}
                                            </span>

                                            {isSubmittingCheckIn ? (
                                                <span className="w-5 h-5 rounded-full border-2 border-slate-400 border-t-transparent animate-spin" />
                                            ) : (
                                                <CheckCircle2 className="w-5 h-5" />
                                            )}
                                        </button>

                                        <div className="flex items-center justify-between text-xs text-slate-500">
                                            <span>Photo expires after 10 seconds once opened.</span>
                                        </div>


                                        <button
                                            onClick={() => setCheckInMode('options')}
                                            className={`w-full py-3 rounded-2xl font-semibold transition-all ${isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-100'
                                                }`}
                                        >
                                            Back
                                        </button>
                                    </div>
                                )}

                                <button
                                    onClick={closeCheckInModal}
                                    className={`w-full mt-4 py-3 rounded-2xl font-semibold transition-all ${isDark
                                            ? 'text-slate-400 hover:bg-slate-800'
                                            : 'text-slate-500 hover:bg-slate-100'
                                        }`}
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>,
                        document.body
                    )}

                    {viewingContent && createPortal(
                        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
                            {(() => {
                                const contentStreak =
                                    getContentStreak(
                                        viewingContent
                                    );

                                const SenderIcon =
                                    contentStreak
                                        ? (
                                            LucideIcons as any
                                        )[
                                        contentStreak.habitIcon
                                        ] ||
                                        LucideIcons.Target
                                        : LucideIcons.Target;

                                const senderInitials =
                                    getContentSenderInitials(
                                        viewingContent.senderName
                                    );

                                const sentTime =
                                    getContentSentTime(
                                        viewingContent.createdAt
                                    );

                                const checkInNumber =
                                    Math.max(
                                        1,
                                        viewingContent.checkInNumber ??
                                        1
                                    );

                                const requiredCheckIns =
                                    Math.max(
                                        1,
                                        viewingContent.requiredCheckIns ??
                                        1
                                    );

                                const remainingUnreadContent =
                                    getUnreadQueueForStreak(
                                        viewingContent.streakId
                                    ).filter(content =>
                                        content.id !==
                                        viewingContent.id
                                    );

                                const remainingUnreadCount =
                                    remainingUnreadContent.length;

                                return (
                                    <div
                                        className={`w-full max-w-md max-h-[calc(100dvh-32px)] overflow-y-auto overscroll-contain rounded-3xl p-5 sm:p-6 shadow-2xl border animate-in fade-in zoom-in-95 duration-200 ${isDark
                                                ? 'bg-slate-900 border-slate-700 text-slate-100'
                                                : 'bg-white border-slate-200 text-slate-800'
                                            }`}
                                    >
                                        <div className="flex items-start justify-between gap-4">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div
                                                    className={`relative flex items-center justify-center w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br ${contentStreak?.color ||
                                                        'from-teal-500 to-cyan-600'
                                                        } shadow-lg`}
                                                >
                                                    <SenderIcon className="w-6 h-6 text-white" />

                                                    <div
                                                        className={`absolute -right-2 -bottom-2 flex items-center justify-center w-7 h-7 rounded-full border-2 text-[9px] font-bold ${isDark
                                                                ? 'bg-slate-800 border-slate-900 text-slate-100'
                                                                : 'bg-white border-white text-slate-700'
                                                            }`}
                                                    >
                                                        {senderInitials}
                                                    </div>
                                                </div>

                                                <div className="min-w-0">
                                                    {viewingContent.senderName ? (
                                                        <ProfileUserLink
                                                            userName={viewingContent.senderName}
                                                            onOpenProfile={
                                                                onOpenProfile ??
                                                                (() => { })
                                                            }
                                                            className={`font-semibold truncate ${isDark
                                                                    ? 'text-slate-100 hover:text-teal-400'
                                                                    : 'text-slate-800 hover:text-teal-600'
                                                                }`}
                                                        >
                                                            {viewingContent.senderName}
                                                        </ProfileUserLink>
                                                    ) : (
                                                        <p
                                                            className={`font-semibold truncate ${isDark
                                                                    ? 'text-slate-100'
                                                                    : 'text-slate-800'
                                                                }`}
                                                        >
                                                            Unknown member
                                                        </p>
                                                    )}

                                                    <p
                                                        className={`text-sm truncate ${isDark
                                                                ? 'text-slate-400'
                                                                : 'text-slate-500'
                                                            }`}
                                                    >
                                                        {contentStreak?.habitName ||
                                                            'Accountability streak'}
                                                    </p>

                                                    {sentTime && (
                                                        <p
                                                            className={`text-xs mt-0.5 ${isDark
                                                                    ? 'text-slate-500'
                                                                    : 'text-slate-400'
                                                                }`}
                                                        >
                                                            {sentTime}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            {/* CHECKIN_REPORT_UI_V1 */}
                                            <div className="flex items-center gap-2 shrink-0">
                                                {!checkInReportSucceeded && (
                                                    <button
                                                        type="button"
                                                        aria-label="Report check-in content"
                                                        title="Report check-in content"
                                                        disabled={submittingCheckInReport}
                                                        onClick={() => {
                                                            setReportingViewedContent(true);
                                                            setCheckInReportFeedback('');
                                                        }}
                                                        className={`p-2 rounded-full transition-colors ${
                                                            isDark
                                                                ? 'text-slate-400 hover:text-rose-400 hover:bg-slate-800'
                                                                : 'text-slate-500 hover:text-rose-600 hover:bg-slate-100'
                                                        }`}
                                                    >
                                                        <LucideIcons.Flag className="w-4 h-4" />
                                                    </button>
                                                )}
                                                <div
                                                    className="w-9 h-9 rounded-full shrink-0 p-[3px]"
                                                style={{
                                                    background: `conic-gradient(
                                    ${getContentAccentColor(
                                                        viewingContent
                                                    )}
                                    ${viewerProgress * 3.6}deg,
                                    rgba(148, 163, 184, 0.18) 0deg
                                )`
                                                }}
                                                aria-label={`${Math.ceil(
                                                    (
                                                        viewerProgress /
                                                        100
                                                    ) *
                                                    (
                                                        viewingContent
                                                            .viewDurationSeconds ||
                                                        10
                                                    )
                                                )} seconds remaining`}
                                            >
                                                <div
                                                    className={`w-full h-full rounded-full ${isDark
                                                            ? 'bg-slate-900'
                                                            : 'bg-white'
                                                        }`}
                                                />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 mt-5 mb-4">
                                            <div className="inline-flex items-center rounded-full bg-teal-500/15 px-3 py-1.5 text-xs font-bold text-teal-500">
                                                {viewingContent.contentType ===
                                                    'Photo'
                                                    ? 'Photo check-in'
                                                    : 'Message check-in'}
                                            </div>

                                            <div
                                                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-bold ${isDark
                                                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                                                        : 'bg-slate-100 border-slate-200 text-slate-600'
                                                    }`}
                                            >
                                                Check-in {checkInNumber} of{' '}
                                                {requiredCheckIns}
                                            </div>

                                            {remainingUnreadCount > 0 && (
                                                <div
                                                    className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-bold ${isDark
                                                            ? 'bg-slate-800 border-slate-700 text-slate-300'
                                                            : 'bg-slate-100 border-slate-200 text-slate-600'
                                                        }`}
                                                >
                                                    {remainingUnreadCount}{' '}
                                                    more waiting
                                                </div>
                                            )}
                                        </div>

                                        <div
                                            className={`rounded-3xl p-3 ${isDark
                                                    ? 'bg-slate-800 text-slate-100'
                                                    : 'bg-slate-100 text-slate-800'
                                                }`}
                                        >
                                            {viewingContent.contentType ===
                                                'Photo' ? (
                                                <img
                                                    src={
                                                        viewingContent.photoUrl
                                                    }
                                                    alt={`Check-in ${checkInNumber} of ${requiredCheckIns} from ${viewingContent.senderName ||
                                                        'a group member'
                                                        }`}
                                                    className="w-full max-h-[62dvh] object-contain rounded-2xl"
                                                />
                                            ) : (
                                                <div className="p-3">
                                                    <p
                                                        className={`text-xs font-bold uppercase tracking-widest mb-3 ${isDark
                                                                ? 'text-slate-500'
                                                                : 'text-slate-400'
                                                            }`}
                                                    >
                                                        Message
                                                    </p>

                                                    <p className="text-lg font-semibold leading-relaxed whitespace-pre-wrap break-words">
                                                        {
                                                            viewingContent.messageText
                                                        }
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        {reportingViewedContent && (
                                            <div className={`mt-4 rounded-2xl border p-4 space-y-3 ${
                                                isDark
                                                    ? 'bg-slate-800 border-slate-700'
                                                    : 'bg-slate-50 border-slate-200'
                                            }`}>
                                                <h3 className="font-bold text-sm">
                                                    Report {viewingContent.contentType === 'Photo' ? 'photo' : 'message'}
                                                </h3>
                                                <p className="text-xs opacity-70">
                                                    Tell us why this check-in should be reviewed.
                                                </p>
                                                {/* CHECKIN_REPORT_PRIVACY_NOTICE_V1 */}
                                                <p className="text-xs opacity-70">
                                                    {viewingContent.contentType === 'Photo'
                                                        ? 'Reporting immediately deletes this photo. No image copy is saved for moderation.'
                                                        : 'Reporting shares this message with a moderator until the report is resolved.'}
                                                </p>
                                                <select
                                                    aria-label="Reason for reporting"
                                                    value={checkInReportReason}
                                                    disabled={submittingCheckInReport}
                                                    onChange={event => setCheckInReportReason(event.target.value)}
                                                    className={`w-full rounded-xl border p-3 text-sm ${
                                                        isDark
                                                            ? 'bg-slate-900 border-slate-600 text-white'
                                                            : 'bg-white border-slate-300 text-slate-800'
                                                    }`}
                                                >
                                                    {[
                                                        'Harassment',
                                                        'Inappropriate Content',
                                                        'Spam',
                                                        'Impersonation',
                                                        'Other'
                                                    ].map(reason => (
                                                        <option key={reason} value={reason}>
                                                            {reason}
                                                        </option>
                                                    ))}
                                                </select>
                                                <textarea
                                                    aria-label="Additional report details"
                                                    placeholder="Additional details (optional)"
                                                    value={checkInReportDetails}
                                                    maxLength={1000}
                                                    rows={2}
                                                    disabled={submittingCheckInReport}
                                                    onChange={event => setCheckInReportDetails(event.target.value)}
                                                    className={`w-full rounded-xl border p-3 text-sm ${
                                                        isDark
                                                            ? 'bg-slate-900 border-slate-600 text-white'
                                                            : 'bg-white border-slate-300 text-slate-800'
                                                    }`}
                                                />
                                                {checkInReportFeedback && (
                                                    <p role="alert" className="text-xs text-rose-400">
                                                        {checkInReportFeedback}
                                                    </p>
                                                )}
                                                <div className="grid grid-cols-2 gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={submittingCheckInReport}
                                                        onClick={() => {
                                                            setReportingViewedContent(false);
                                                            setCheckInReportFeedback('');
                                                        }}
                                                        className="rounded-xl bg-slate-600 px-3 py-2 text-sm font-semibold text-white"
                                                    >
                                                        Cancel
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={submittingCheckInReport}
                                                        onClick={submitCheckInContentReport}
                                                        className="rounded-xl bg-rose-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                                                    >
                                                        {submittingCheckInReport ? 'Submitting...' : 'Submit report'}
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {checkInReportSucceeded && checkInReportFeedback && (
                                            <p role="status" className="mt-3 text-center text-xs text-teal-500">
                                                {checkInReportFeedback}
                                            </p>
                                        )}
                                        <p
                                            className={`text-xs text-center mt-4 ${isDark
                                                    ? 'text-slate-500'
                                                    : 'text-slate-400'
                                                }`}
                                        >
                                            This content disappears for you after
                                            viewing. It is permanently removed once
                                            every recipient has viewed it.
                                        </p>

                                        {!reportingViewedContent && !submittingCheckInReport && (
                                        <div
                                            className={`grid gap-3 mt-4 ${remainingUnreadCount > 0
                                                    ? 'grid-cols-1 sm:grid-cols-2'
                                                    : 'grid-cols-1'
                                                }`}
                                        >
                                            <button
                                                type="button"
                                                onClick={
                                                    closeViewingContent
                                                }
                                                className={`w-full py-3 rounded-2xl font-bold transition-all ${isDark
                                                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                                                    }`}
                                            >
                                                Done
                                            </button>

                                            {remainingUnreadCount > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={
                                                        openNextUnreadContent
                                                    }
                                                    className="w-full py-3 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white font-bold transition-all"
                                                >
                                                    View next ({remainingUnreadCount})
                                                </button>
                                            )}
                                        </div>
                                        )}
                                    </div>
                                );
                            })()}
                        </div>,
                        document.body
                    )}

                    {brokenStreaks.length > 0 && (
                        <div className="space-y-3">
                            <h2
                                className={`text-sm font-bold uppercase tracking-widest ${isDark
                                        ? 'text-slate-400'
                                        : 'text-slate-500'
                                    }`}
                            >
                                Broken Streaks
                            </h2>

                            {brokenStreaks.map(streak => {
                                const IconComponent =
                                    (LucideIcons as any)[
                                    streak.habitIcon
                                    ] ||
                                    LucideIcons.Target;

                                const streakMembers =
                                    streak.members ?? [];

                                const participantNames =
                                    streakMembers.length > 0
                                        ? streakMembers.map(member =>
                                            member.isCurrentUser
                                                ? 'You'
                                                : member.userName
                                        )
                                        : [
                                            'You',
                                            streak.userName
                                        ].filter(Boolean);

                                const failedMemberNames =
                                    (streak.failedMembers ?? []).map(
                                        member =>
                                            member.isCurrentUser
                                                ? 'You'
                                                : member.userName
                                    );

                                const formatNames = (
                                    names: string[]
                                ) => {
                                    const uniqueNames =
                                        names.filter(
                                            (
                                                name,
                                                index,
                                                allNames
                                            ) =>
                                                Boolean(name) &&
                                                allNames.indexOf(name) ===
                                                index
                                        );

                                    if (uniqueNames.length === 0) {
                                        return 'Unknown members';
                                    }

                                    if (uniqueNames.length === 1) {
                                        return uniqueNames[0];
                                    }

                                    if (uniqueNames.length === 2) {
                                        return (
                                            `${uniqueNames[0]} and ` +
                                            `${uniqueNames[1]}`
                                        );
                                    }

                                    return (
                                        `${uniqueNames
                                            .slice(0, -1)
                                            .join(', ')}, and ` +
                                        `${uniqueNames[
                                        uniqueNames.length - 1
                                        ]}`
                                    );
                                };

                                const failedMemberLabel =
                                    formatNames(
                                        failedMemberNames
                                    );

                                const memberCount =
                                    streak.memberCount ??
                                    streakMembers.length;

                                const isGroupStreak =
                                    streak.isGroupStreak === true ||
                                    memberCount > 2;

                                const unreadForThisStreak =
                                    getUnreadForStreak(
                                        streak.id
                                    );

                                const hasMessageBubble =
                                    unreadForThisStreak
                                        ?.contentType ===
                                    'Message';

                                const hasPhotoBubble =
                                    unreadForThisStreak
                                        ?.contentType ===
                                    'Photo';

                                const bubbleAccentClass =
                                    streak.color.includes('orange')
                                        ? 'border-orange-500 text-orange-400'
                                        : streak.color.includes(
                                            'violet'
                                        ) ||
                                            streak.color.includes(
                                                'purple'
                                            )
                                            ? 'border-purple-500 text-purple-400'
                                            : streak.color.includes(
                                                'rose'
                                            ) ||
                                                streak.color.includes(
                                                    'pink'
                                                )
                                                ? 'border-pink-500 text-pink-400'
                                                : streak.color.includes(
                                                    'sky'
                                                ) ||
                                                    streak.color.includes(
                                                        'blue'
                                                    )
                                                    ? 'border-blue-500 text-blue-400'
                                                    : streak.color.includes(
                                                        'emerald'
                                                    ) ||
                                                        streak.color.includes(
                                                            'teal'
                                                        )
                                                        ? 'border-teal-500 text-teal-400'
                                                        : 'border-teal-500 text-teal-400';

                                return (
                                    <div
                                        key={`broken-${streak.id}`}
                                        className={`relative w-full rounded-3xl p-5 sm:p-6 shadow-sm border transition-all opacity-85 ${isDark
                                                ? 'bg-slate-900 border-slate-700'
                                                : 'bg-white border-slate-200'
                                            }`}
                                    >
                                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                            <div className="flex items-start gap-4 w-full min-w-0">
                                                <div className="flex items-center justify-center w-16 h-16 min-w-[4rem] min-h-[4rem] shrink-0 rounded-2xl bg-gradient-to-br from-slate-500 to-slate-700 shadow-lg grayscale">
                                                    <IconComponent className="w-8 h-8 text-white" />
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h3
                                                            className={`text-lg font-semibold leading-tight whitespace-normal break-words ${isDark
                                                                    ? 'text-slate-100'
                                                                    : 'text-slate-800'
                                                                }`}
                                                        >
                                                            {streak.habitName}{' '}
                                                            💔
                                                        </h3>

                                                        {isGroupStreak && (
                                                            <span
                                                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${isDark
                                                                        ? 'bg-violet-500/15 text-violet-300'
                                                                        : 'bg-violet-100 text-violet-700'
                                                                    }`}
                                                            >
                                                                <Users className="w-3.5 h-3.5" />

                                                                {memberCount}{' '}
                                                                members
                                                            </span>
                                                        )}
                                                    </div>

                                                    <p
                                                        className={`text-sm mt-1 leading-relaxed ${isDark
                                                                ? 'text-slate-400'
                                                                : 'text-slate-600'
                                                            }`}
                                                    >
                                                        {isGroupStreak ? (
                                                            <>
                                                                {participantNames.map(
                                                                    (
                                                                        participantName,
                                                                        index
                                                                    ) => (
                                                                        <span
                                                                            key={`${participantName}-${index}`}
                                                                        >
                                                                            {index > 0 &&
                                                                                (
                                                                                    index ===
                                                                                        participantNames.length - 1
                                                                                        ? participantNames.length === 2
                                                                                            ? ' and '
                                                                                            : ', and '
                                                                                        : ', '
                                                                                )}

                                                                            {participantName === 'You' ? (
                                                                                <ProfileUserLink
                                                                                    userName={
                                                                                        user?.userName ?? ''
                                                                                    }
                                                                                    onOpenProfile={
                                                                                        onOpenProfile ??
                                                                                        (() => { })
                                                                                    }
                                                                                    className="font-semibold hover:text-teal-400"
                                                                                >
                                                                                    You
                                                                                </ProfileUserLink>
                                                                            ) : (
                                                                                <ProfileUserLink
                                                                                    userName={
                                                                                        participantName
                                                                                    }
                                                                                    onOpenProfile={
                                                                                        onOpenProfile ??
                                                                                        (() => { })
                                                                                    }
                                                                                    className="font-semibold hover:text-teal-400"
                                                                                >
                                                                                    {participantName}
                                                                                </ProfileUserLink>
                                                                            )}
                                                                        </span>
                                                                    )
                                                                )}
                                                            </>
                                                        ) : (
                                                            <>
                                                                with{' '}

                                                                <ProfileUserLink
                                                                    userName={streak.userName}
                                                                    onOpenProfile={
                                                                        onOpenProfile ??
                                                                        (() => { })
                                                                    }
                                                                    className="font-semibold hover:text-teal-400"
                                                                >
                                                                    {streak.userName}
                                                                </ProfileUserLink>
                                                            </>
                                                        )}
                                                    </p>

                                                    <div
                                                        className={`mt-3 rounded-2xl p-3 border ${isDark
                                                                ? 'bg-rose-500/10 border-rose-500/20'
                                                                : 'bg-rose-50 border-rose-100'
                                                            }`}
                                                    >
                                                        <p className="text-sm text-rose-500 font-bold">
                                                            {streak.brokenMessage ||
                                                                (
                                                                    failedMemberNames.length >
                                                                        0
                                                                        ? `${failedMemberLabel} ${failedMemberNames.length ===
                                                                            1
                                                                            ? 'did not complete'
                                                                            : 'did not complete'
                                                                        } the final cycle.`
                                                                        : 'The streak ended.'
                                                                )}
                                                        </p>

                                                        {failedMemberNames.length >
                                                            0 && (
                                                                <p
                                                                    className={`text-xs mt-1 ${isDark
                                                                            ? 'text-rose-200/80'
                                                                            : 'text-rose-700'
                                                                        }`}
                                                                >
                                                                    Failed cycle:{' '}

                                                                    {failedMemberNames.map(
                                                                        (
                                                                            failedMemberName,
                                                                            index
                                                                        ) => (
                                                                            <span
                                                                                key={`${failedMemberName}-${index}`}
                                                                            >
                                                                                {index > 0 &&
                                                                                    (
                                                                                        index ===
                                                                                            failedMemberNames.length - 1
                                                                                            ? failedMemberNames.length === 2
                                                                                                ? ' and '
                                                                                                : ', and '
                                                                                            : ', '
                                                                                    )}

                                                                                {failedMemberName === 'You' ? (
                                                                                    <ProfileUserLink
                                                                                        userName={
                                                                                            user?.userName ?? ''
                                                                                        }
                                                                                        onOpenProfile={
                                                                                            onOpenProfile ??
                                                                                            (() => { })
                                                                                        }
                                                                                        className="font-semibold hover:text-rose-100"
                                                                                    >
                                                                                        You
                                                                                    </ProfileUserLink>
                                                                                ) : (
                                                                                    <ProfileUserLink
                                                                                        userName={
                                                                                            failedMemberName
                                                                                        }
                                                                                        onOpenProfile={
                                                                                            onOpenProfile ??
                                                                                            (() => { })
                                                                                        }
                                                                                        className="font-semibold hover:text-rose-100"
                                                                                    >
                                                                                        {failedMemberName}
                                                                                    </ProfileUserLink>
                                                                                )}
                                                                            </span>
                                                                        )
                                                                    )}
                                                                </p>
                                                            )}
                                                    </div>

                                                    <p
                                                        className={`text-xs mt-2 ${isDark
                                                                ? 'text-slate-500'
                                                                : 'text-slate-500'
                                                            }`}
                                                    >
                                                        Made it to{' '}
                                                        {streak.streakCount}{' '}
                                                        {getStreakCountUnitLabel(
                                                            streak
                                                        )}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex flex-row sm:flex-col gap-2 w-full sm:w-auto shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onRestartStreak?.(
                                                            streak
                                                        )
                                                    }
                                                    className="flex-1 sm:flex-none px-4 py-2 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white font-bold transition-all"
                                                >
                                                    Try Again?
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onDismissStreak?.(
                                                            streak.id
                                                        )
                                                    }
                                                    className="flex-1 sm:flex-none px-4 py-2 rounded-2xl bg-rose-500/10 text-rose-500 border border-rose-500/20 hover:bg-rose-500 hover:text-white font-bold transition-all"
                                                >
                                                    Dismiss
                                                </button>
                                            </div>
                                        </div>

                                        {(hasMessageBubble ||
                                            hasPhotoBubble) && (
                                                <button
                                                    type="button"
                                                    onClick={event => {
                                                        event.stopPropagation();

                                                        if (
                                                            unreadForThisStreak
                                                        ) {
                                                            openUnreadContent(
                                                                unreadForThisStreak
                                                            );
                                                        }
                                                    }}
                                                    className={`absolute top-1/2 -right-1 -translate-y-1/2 sm:-right-12 z-20 w-9 h-9 sm:w-[60px] sm:h-[48px] rounded-full shadow-xl border-2 flex items-center justify-center hover:scale-105 transition-all opacity-70 grayscale ${isDark
                                                            ? 'bg-slate-800'
                                                            : 'bg-white'
                                                        } ${bubbleAccentClass}`}
                                                    aria-label="View unread check-in content"
                                                >
                                                    {hasPhotoBubble ? (
                                                        <ImageIcon className="w-5 h-5 sm:w-6 sm:h-6 relative z-10" />
                                                    ) : (
                                                        <MessageCircle className="w-5 h-5 sm:w-7 sm:h-7 relative z-10" />
                                                    )}
                                                </button>
                                            )}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <button onClick={onAddHabit} className="group w-full relative overflow-hidden bg-gradient-to-br from-teal-600 to-cyan-700 rounded-3xl p-6 shadow-lg hover:shadow-2xl transition-all duration-300 hover:scale-[1.02]">
                        <div className="flex items-center justify-center gap-3">
                            <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm shadow-lg">
                                <Plus className="w-6 h-6 text-white" strokeWidth={2.5} />
                            </div>
                            <span className="text-lg font-semibold text-white">Start New Habit Streak</span>
                        </div>
                    </button>
                    </div>

                    <StreakShareModal
                        streak={
                            shareStreak
                        }
                        currentUserName={
                            user?.userName ??
                            'You'
                        }
                        isDark={
                            isDark
                        }
                        onClose={() =>
                            setShareStreak(
                                null
                            )
                        }
                    />

                {cancelPendingRequest && createPortal(
                    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                        <div className={`w-full max-w-md rounded-3xl p-6 shadow-2xl border ${isDark
                                ? 'bg-slate-900 border-slate-700 text-slate-100'
                                : 'bg-white border-slate-200 text-slate-800'
                            }`}>
                            <div className="mb-5">
                                <p className="text-sm font-bold uppercase tracking-widest text-rose-500 mb-2">
                                    Cancel Request
                                </p>

                                <h2 className="text-2xl font-bold">
                                    Cancel pending streak request?
                                </h2>

                                <p className={`text-sm mt-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                    This will cancel your request for {cancelPendingRequest.habitName}
                                    {cancelPendingRequest.receiverName ? ` with ${cancelPendingRequest.receiverName}` : ''}.
                                </p>
                            </div>

                            <div className="space-y-3">
                                <button
                                    onClick={() => {
                                        onCancelPendingStreakRequest?.(cancelPendingRequest.id);
                                        setCancelPendingRequest(null);
                                    }}
                                    className="w-full py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold transition-all"
                                >
                                    Yes, cancel request
                                </button>

                                <button
                                    onClick={() => setCancelPendingRequest(null)}
                                    className={`w-full py-3 rounded-2xl font-semibold transition-all ${isDark
                                            ? 'text-slate-400 hover:bg-slate-800'
                                            : 'text-slate-500 hover:bg-slate-100'
                                        }`}
                                >
                                    Keep request
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

                    {streakLoadStatus === 'loading' && (
                        <div role="status" className="max-w-2xl mx-auto text-center py-16">
                            <LucideIcons.LoaderCircle className="w-9 h-9 mx-auto mb-4 animate-spin text-teal-500" />
                            <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                                Loading your streaks...
                            </p>
                        </div>
                    )}

                    {streakLoadStatus === 'error' && (
                        <div role="alert" className="max-w-2xl mx-auto text-center py-16 px-4">
                            <p className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                                Could not load your streaks. Please try again.
                            </p>
                            <button
                                type="button"
                                onClick={() => void onRetryStreaks?.()}
                                className="mt-4 px-6 py-3 rounded-xl bg-teal-600 text-white font-semibold"
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    {streakLoadStatus === 'ready' && streaks.length === 0 && (
                        <div className="max-w-2xl mx-auto text-center py-16">
                            <div
                                className={`text-6xl mb-4 ${isDark ? 'opacity-50' : 'opacity-30'
                                    }`}
                            >
                                🎯
                            </div>

                            <h2
                                className={`text-xl font-semibold mb-2 ${isDark
                                        ? 'text-slate-300'
                                        : 'text-slate-700'
                                    }`}
                            >
                                No Active Streaks
                            </h2>

                            <p
                                className={`text-sm mb-6 ${isDark
                                        ? 'text-slate-400'
                                        : 'text-slate-600'
                                    }`}
                            >
                                Start your first habit streak with a friend!
                            </p>
                        </div>
                    )}

                </div>
            </div>
        </>
    );
}
