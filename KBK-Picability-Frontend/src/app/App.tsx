import { Capacitor as NativeNotificationPlatform } from '@capacitor/core';
import { PushNotifications as NativeNotificationEvents } from '@capacitor/push-notifications';

import { cleanupPushOnLogout } from './utils/pushNotifications';
import { useState, useEffect, useRef} from 'react';
import { HabitSelector } from './components/HabitSelector.tsx';
import { StreakTracker, Streak } from './components/StreakTracker.tsx';
import { HabitConfig, HabitConfiguration } from './components/HabitConfig.tsx';
import { AuthScreen } from './components/AuthScreen';
import { SuspensionScreen } from './components/SuspensionScreen';
import type { SuspensionInfo } from './components/SuspensionScreen';
import ModerationDashboard from './components/ModerationDashboard';
import { UserSearch, User } from './components/UserSearch.tsx';
import { FriendsList, PendingRequest } from './components/FriendList.tsx';
import { RequestConfirmation } from './components/RequestConfirmation.tsx';
import { PublicFeed, PublicFeedItem } from './components/PublicFeed.tsx';
import { OnboardingSlides } from './components/OnboardingSlides.tsx';
import { MobileBottomNav, MobileTab } from './components/MobileBottomNav.tsx';
import { consumePushRefreshRequired } from '../pushRefreshStore';
import { PicabilityPageShell} from './components/PicabilityPageShell';
import {
    UserProfileModal
} from './components/UserProfileModal';
import {
    AppUpdatePrompt
} from './components/AppUpdatePrompt';

type Screen =
    | 'auth'
    | 'tracker'
    | 'public-feed'
    | 'selector'
    | 'config'
    | 'friends-list'
    | 'user-search'
    | 'confirmation'
    | 'onboarding'
    | 'moderation';

interface AuthUser {
    id: string;
    userName: string;
    email: string;
    token: string;
}

const habitNames: { [key: number]: string } = {
    1: 'Exercise',
    2: 'Reading',
    3: 'Hydration',
    4: 'Sleep',
    5: 'Healthy Eating',
    6: 'Meditation',
    7: 'Goal Setting',
};

const getIconForHabit = (name: string) => {
    const map: { [key: string]: string } = {
        'Exercise': 'Dumbbell',
        'Reading': 'BookOpen',
        'Hydration': 'Droplets',
        'Sleep': 'Moon',
        'Healthy Eating': 'Apple',
        'Meditation': 'Wind',
        'Goal Setting': 'Target',
    };
    return map[name] || 'Target';
};

const getColorForHabit = (
    name: string
) => {
    const map: {
        [key: string]: string
    } = {
        'Exercise':
            'from-emerald-500 to-teal-600',

        'Reading':
            'from-violet-500 to-purple-600',

        'Hydration':
            'from-sky-500 to-blue-600',

        'Sleep':
            'from-indigo-500 to-violet-600',

        'Healthy Eating':
            'from-rose-500 to-pink-600',

        'Meditation':
            'from-amber-500 to-orange-600',

        'Goal Setting':
            'from-cyan-500 to-teal-600'
    };

    return (
        map[name] ||
        'from-emerald-500 to-teal-600'
    );
};

// const BASE_URL = 'http://localhost:5232';
const BASE_URL = 'https://kbk-picability-backend.onrender.com';
const getAuthHeaders = (token?: string) => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
});


export default function App() {
    // PICABILITY_UNIVERSAL_STARTUP_V1
    const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'failed'>('connecting');
    const connectionAttemptRef = useRef(0);

    // PICABILITY_HEALTH_CHECK_V2
    const checkBackendConnection = async () => {
        const attempt = ++connectionAttemptRef.current;
        setConnectionStatus('connecting');

        const deadline = Date.now() + 90000;

        while (
            Date.now() < deadline &&
            attempt === connectionAttemptRef.current
        ) {
            const controller = new AbortController();

            const timeout = setTimeout(
                () => controller.abort(),
                Math.min(20000, Math.max(1, deadline - Date.now()))
            );

            try {
                const response = await fetch(`${BASE_URL}/api/health`, {
                    method: 'GET',
                    cache: 'no-store',
                    signal: controller.signal
                });

                if (response.ok) {
                    const data = await response.json();

                    if (data.status === 'healthy') {
                        if (attempt === connectionAttemptRef.current) {
                            setConnectionStatus('connected');
                        }

                        return;
                    }
                }
            } catch {
                // The server may still be waking up.
            } finally {
                clearTimeout(timeout);
            }

            if (
                attempt !== connectionAttemptRef.current ||
                Date.now() >= deadline
            ) {
                break;
            }

            await new Promise<void>(resolve =>
                setTimeout(
                    resolve,
                    Math.min(3000, Math.max(0, deadline - Date.now()))
                )
            );
        }

        if (attempt === connectionAttemptRef.current) {
            setConnectionStatus('failed');
        }
    };

    useEffect(() => {
        void checkBackendConnection();

        return () => {
            connectionAttemptRef.current += 1;
        };
    }, []);
    const [user, setUser] = useState<AuthUser | null>(() => {
        const savedUser = localStorage.getItem('picabilityUser');
        return savedUser ? JSON.parse(savedUser) : null;
    });
    // PICABILITY_SUSPENSION_INTEGRATION_V1
    const [restrictedToken, setRestrictedToken] = useState<string | null>(
        () => localStorage.getItem('picabilitySuspensionToken')
    );

    const [suspension, setSuspension] =
        useState<SuspensionInfo | null>(null);

    const [accountStatusVerified, setAccountStatusVerified] =
        useState(false);

    const [checkingAccountStatus, setCheckingAccountStatus] =
        useState(false);

    const [accountStatusError, setAccountStatusError] =
        useState('');

    const statusAttemptRef = useRef(0);
    const statusBusyRef = useRef(false);

    const accountStatusToken =
        restrictedToken || user?.token || null;

    const clearSuspensionSession = () => {
        statusAttemptRef.current += 1;
        statusBusyRef.current = false;

        localStorage.removeItem('picabilitySuspensionToken');
        localStorage.removeItem('picabilityUser');

        setRestrictedToken(null);
        setSuspension(null);
        setUser(null);
        setCheckingAccountStatus(false);
        setAccountStatusVerified(false);
        setAccountStatusError('');
        setCurrentScreen('tracker');
        setMobileTab('tracker');
        setOpenProfileUserName(null);
        setStreaks([]);
        setStreakInvites([]);
        setSentStreakRequests([]);
        setPendingFriendRequestCount(0);
        setUnreadContent([]);
        setPublicFeed([]);
    };

    const handleSuspendedLogin = (data: {
        statusToken: string;
        suspensionEndsAt: string;
        serverTimeUtc: string;
    }) => {
        clearSuspensionSession();

        localStorage.setItem(
            'picabilitySuspensionToken',
            data.statusToken
        );

        setRestrictedToken(data.statusToken);

        setSuspension({
            suspensionEndsAt: data.suspensionEndsAt,
            serverTimeUtc: data.serverTimeUtc
        });

        setAccountStatusVerified(true);
    };

    const checkAccountStatus = async () => {
        if (!accountStatusToken || statusBusyRef.current)
            return;

        statusBusyRef.current = true;

        const attempt = ++statusAttemptRef.current;

        setCheckingAccountStatus(true);
        setAccountStatusError('');

        const controller = new AbortController();

        const timeout = window.setTimeout(
            () => controller.abort(),
            20000
        );

        try {
            const response = await fetch(
                `${BASE_URL}/api/auth/account-status`,
                {
                    headers: getAuthHeaders(accountStatusToken),
                    cache: 'no-store',
                    signal: controller.signal
                }
            );

            if (attempt !== statusAttemptRef.current)
                return;

            if (response.status === 401) {
                clearSuspensionSession();
                return;
            }

            if (!response.ok)
                throw new Error('Account status unavailable.');

            const data = await response.json();

            if (attempt !== statusAttemptRef.current)
                return;

            if (typeof data.suspended !== 'boolean')
                throw new Error('Invalid account status.');

            if (data.suspended) {
                if (
                    !Number.isFinite(Date.parse(data.suspensionEndsAt)) ||
                    !Number.isFinite(Date.parse(data.serverTimeUtc))
                ) {
                    throw new Error('Invalid suspension expiration.');
                }

                setSuspension({
                    suspensionEndsAt: data.suspensionEndsAt,
                    serverTimeUtc: data.serverTimeUtc
                });

                setOpenProfileUserName(null);
                setCurrentScreen('tracker');
                setMobileTab('tracker');

            } else if (restrictedToken || data.requiresLogin) {
                clearSuspensionSession();
                return;

            } else {
                setSuspension(null);
            }

            setAccountStatusVerified(true);

        } catch {
            if (attempt === statusAttemptRef.current) {
                setAccountStatusError(
                    'Unable to verify account status. Please try again.'
                );
            }

        } finally {
            window.clearTimeout(timeout);

            if (attempt === statusAttemptRef.current) {
                statusBusyRef.current = false;
                setCheckingAccountStatus(false);
            }
        }
    };

    useEffect(() => {
        if (
            !accountStatusToken ||
            connectionStatus !== 'connected'
        ) return;

        void checkAccountStatus();

        const timer = window.setInterval(
            () => void checkAccountStatus(),
            30000
        );

        const handleForeground = () => {
            if (document.visibilityState === 'visible')
                void checkAccountStatus();
        };

        document.addEventListener(
            'visibilitychange',
            handleForeground
        );

        window.addEventListener('focus', handleForeground);

        return () => {
            window.clearInterval(timer);

            document.removeEventListener(
                'visibilitychange',
                handleForeground
            );

            window.removeEventListener(
                'focus',
                handleForeground
            );

            statusAttemptRef.current += 1;
            statusBusyRef.current = false;
        };

    }, [accountStatusToken, connectionStatus]);

    const [currentScreen, setCurrentScreen] = useState<Screen>('tracker');
    const [isDark, setIsDark] = useState(true);
    const [picabilityAccentColor] = useState(() => {
        return (
            localStorage.getItem(
                'picabilityAccentColor'
            ) ??
            '#0ea5e9'
        );
    });
    const [selectedHabitType, setSelectedHabitType] = useState<number | 'create' | null>(null);
    const [streakRecords, setStreaks] = useState<Streak[]>([]);
    const [streakLoad, setStreakLoad] = useState<{
        token: string;
        status: 'loading' | 'ready' | 'error';
    } | null>(null);
    const streakSessionRef = useRef<string | null>(null);
    const streakRequestRef = useRef(0);
    const emptyStreaksRef = useRef<Streak[]>([]);
    const streakLoadStatus =
        streakLoad && streakLoad.token === user?.token
            ? streakLoad.status
            : 'loading';
    const streaks = streakLoadStatus === 'ready' ? streakRecords : emptyStreaksRef.current;

    useEffect(() => {
        streakSessionRef.current = user?.token ?? null;
        streakRequestRef.current += 1;
        setStreakLoad(null);
        setStreaks([]);
        return () => {
            streakSessionRef.current = null;
            streakRequestRef.current += 1;
        };
    }, [user?.token]);
    const [preSelectedFriend, setPreSelectedFriend] = useState<User | null>(null);
    const [selectedGroupFriends, setSelectedGroupFriends] = useState<User[]>([]);
    const [isSelectingGroupFriends, setIsSelectingGroupFriends] = useState(false);
    const [
        lastRequestConfig,
        setLastRequestConfig
    ] = useState<{
        recipients: User[];
        habitName: string;
    } | null>(null);
    const [streakInvites, setStreakInvites] = useState<any[]>([]);
    const [sentStreakRequests, setSentStreakRequests] = useState<any[]>([]);
    const [pendingFriendRequestCount, setPendingFriendRequestCount] = useState(0);
    const [unreadContent, setUnreadContent] = useState<any[]>([]);
    const [draftHabitConfig, setDraftHabitConfig] = useState<Partial<HabitConfiguration> | null>(null);
    const [publicFeed, setPublicFeed] = useState<PublicFeedItem[]>([]);
    const [mobileTab, setMobileTab] = useState<MobileTab>('tracker');
    const [touchStartX, setTouchStartX] = useState<number | null>(null);
    const [touchStartY, setTouchStartY] = useState<number | null>(null);
    const [touchStartTime, setTouchStartTime] = useState<number | null>(null);
    const [touchDeltaX, setTouchDeltaX] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [swipeIntent, setSwipeIntent] = useState<'horizontal' | 'vertical' | null>(null);
    const [pullDistance, setPullDistance] = useState(0);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isSelectingFriendForStreak, setIsSelectingFriendForStreak] = useState(false);
    const [friendsRefreshKey, setFriendsRefreshKey] = useState(0);
    const [
        openProfileUserName,
        setOpenProfileUserName
    ] = useState<string | null>(
        null
    );
    const submittingContentStreakIds = useRef<Set<number>>(new Set());
    const processingStreakRequestIds = useRef<Set<number>>(new Set());
    const [
        isCreatingStreakRequest,
        setIsCreatingStreakRequest
    ] = useState(false);

    const fetchStreaks = async () => {
        if (!user) return;
        const token = user.token;
        if (streakSessionRef.current !== token) return;

        const request = ++streakRequestRef.current;
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 90000);
        const isCurrent = () =>
            streakSessionRef.current === token &&
            streakRequestRef.current === request;

        setStreakLoad(previous =>
            previous && previous.token === token && previous.status === 'ready'
                ? previous
                : { token, status: 'loading' }
        );

        try {
            const response = await fetch(
                `${BASE_URL}/api/Streaks/mine`,
                {
                    headers: getAuthHeaders(token), signal: controller.signal
                }
            );

            if (!response.ok) {
                throw new Error('Failed to fetch streaks: ' + response.status);
            }

            const data = await response.json();

            const formattedStreaks: Streak[] =
                data.map((s: any) => {
                    const rawMembers =
                        s.members ??
                        s.Members ??
                        [];

                    const members = rawMembers.map(
                        (member: any) => ({
                            userId:
                                member.userId ??
                                member.UserId,

                            userName:
                                member.userName ??
                                member.UserName ??
                                'Unknown user',

                            isCreator:
                                member.isCreator ??
                                member.IsCreator ??
                                false,

                            isCurrentUser:
                                member.isCurrentUser ??
                                member.IsCurrentUser ??
                                false,

                            cycleCheckInCount:
                                member.cycleCheckInCount ??
                                member.CycleCheckInCount ??
                                0,

                            completedCycle:
                                member.completedCycle ??
                                member.CompletedCycle ??
                                false,

                            visibilityPublic:
                                member.visibilityPublic ??
                                member.VisibilityPublic ??
                                true
                        })
                    );

                    const rawWaitingMembers =
                        s.waitingOnMembers ??
                        s.WaitingOnMembers ??
                        [];

                    const waitingOnMembers =
                        rawWaitingMembers.map(
                            (member: any) => ({
                                userId:
                                    member.userId ??
                                    member.UserId,

                                userName:
                                    member.userName ??
                                    member.UserName ??
                                    'Unknown user',

                                isCurrentUser:
                                    member.isCurrentUser ??
                                    member.IsCurrentUser ??
                                    false
                            })
                        );

                    const rawFailedMembers =
                        s.failedMembers ??
                        s.FailedMembers ??
                        [];

                    const failedMembers =
                        rawFailedMembers.map(
                            (member: any) => ({
                                userId:
                                    member.userId ??
                                    member.UserId,

                                userName:
                                    member.userName ??
                                    member.UserName ??
                                    'Unknown user',

                                isCurrentUser:
                                    member.isCurrentUser ??
                                    member.IsCurrentUser ??
                                    false
                            })
                        );

                    const partnerName =
                        s.partnerName ??
                        s.PartnerName ??
                        'Group';

                    return {
                        id:
                            s.id ??
                            s.Id,

                        habitName:
                            s.habitName ??
                            s.HabitName,

                        habitIcon:
                            s.habitIcon ??
                            s.HabitIcon,

                        color:
                            s.color ??
                            s.Color,

                        userName:
                            partnerName,

                        userAvatar:
                            partnerName
                                .substring(0, 2)
                                .toUpperCase(),

                        streakCount:
                            s.currentCount ??
                            s.CurrentCount ??
                            0,

                        requiredCheckIns:
                            s.requiredCheckIns ??
                            s.RequiredCheckIns ??
                            1,

                        cycleLength:
                            s.cycleLength ??
                            s.CycleLength ??
                            1,

                        cycleUnit:
                            s.cycleUnit ??
                            s.CycleUnit ??
                            'Day',

                        cycleStartedAt:
                            s.cycleStartedAt ??
                            s.CycleStartedAt,

                        cycleEndsAt:
                            s.cycleEndsAt ??
                            s.CycleEndsAt,

                        userCycleCheckInCount:
                            s.userCycleCheckInCount ??
                            s.UserCycleCheckInCount ??
                            0,

                        partnerCycleCheckInCount:
                            s.partnerCycleCheckInCount ??
                            s.PartnerCycleCheckInCount ??
                            0,

                        userCompletedCycle:
                            s.userCompletedCycle ??
                            s.UserCompletedCycle ??
                            false,

                        partnerCompletedCycle:
                            s.partnerCompletedCycle ??
                            s.PartnerCompletedCycle ??
                            false,

                        bothCompletedCycle:
                            s.bothCompletedCycle ??
                            s.BothCompletedCycle ??
                            false,

                        canCheckInCurrentCycle:
                            s.canCheckInCurrentCycle ??
                            s.CanCheckInCurrentCycle ??
                            false,

                        hoursUntilCycleEnds:
                            s.hoursUntilCycleEnds ??
                            s.HoursUntilCycleEnds ??
                            0,

                        cycleProgressMessage:
                            s.cycleProgressMessage ??
                            s.CycleProgressMessage,

                        /*
                         * Group streak fields.
                         */
                        isGroupStreak:
                            s.isGroupStreak ??
                            s.IsGroupStreak ??
                            members.length > 2,

                        memberCount:
                            s.memberCount ??
                            s.MemberCount ??
                            members.length,

                        members:
                            members,

                        waitingOnMembers:
                            waitingOnMembers,

                        failedMembers:
                            failedMembers,

                        allMembersCompletedCycle:
                            s.allMembersCompletedCycle ??
                            s.AllMembersCompletedCycle ??
                            (members.length > 0 &&
                            members.every(
                                (member: any) =>
                                    member.completedCycle
                            )),

                        lastCompletedAt:
                            s.lastCompletedAt ??
                            s.LastCompletedAt,

                        lastFullyCompletedAt:
                            s.lastFullyCompletedAt ??
                            s.LastFullyCompletedAt,

                        userOneLastCheckedInAt:
                            s.userOneLastCheckedInAt ??
                            s.UserOneLastCheckedInAt,

                        userTwoLastCheckedInAt:
                            s.userTwoLastCheckedInAt ??
                            s.UserTwoLastCheckedInAt,

                        userCheckedInToday:
                            s.userCheckedInToday ??
                            s.UserCheckedInToday ??
                            false,

                        partnerCheckedInToday:
                            s.partnerCheckedInToday ??
                            s.PartnerCheckedInToday ??
                            false,

                        bothCheckedInToday:
                            s.bothCheckedInToday ??
                            s.BothCheckedInToday ??
                            false,

                        brokenMessage:
                            s.brokenMessage ??
                            s.BrokenMessage,

                        isActive:
                            s.isActive ??
                            s.IsActive ??
                            true,

                        isPublic:
                            s.isPublic ??
                            s.IsPublic ??
                            true,

                        canCheckInToday:
                            s.canCheckInToday ??
                            s.CanCheckInToday ??
                            false,

                        hoursUntilMidnight:
                            s.hoursUntilMidnight ??
                            s.HoursUntilMidnight ??
                            0,

                        timeMessage:
                            s.timeMessage ??
                            s.TimeMessage,

                        partnerId:
                            s.partnerId ??
                            s.PartnerId
                    };
                });

            if (!isCurrent()) return;
            setStreaks(formattedStreaks);
            setStreakLoad({ token, status: 'ready' });
        } catch (err) {
            if (!isCurrent()) return;
            setStreakLoad(previous =>
                previous && previous.token === token && previous.status === 'ready'
                    ? previous
                    : { token, status: 'error' }
            );
            console.error(
                'Error fetching streaks:',
                err
            );
        } finally {
            window.clearTimeout(timeout);
        }
    };

    const fetchPublicFeed = async () => {
        if (!user) return;

        try {
            const response = await fetch(
                `${BASE_URL}/api/Streaks/public-feed`,
                {
                    headers: getAuthHeaders(user.token)
                }
            );

            if (response.ok) {
                const data = await response.json();
                setPublicFeed(data);
            }
        } catch (err) {
            console.error("Error fetching public feed:", err);
        }
    };

    const handleMobileTabChange = (tab: MobileTab) => {
        setMobileTab(tab);

        if (tab === 'friends') {
            setCurrentScreen('friends-list');
        }

        if (tab === 'tracker') {
            setCurrentScreen('tracker');
        }

        if (tab === 'feed') {
            setCurrentScreen('public-feed');
        }
    };

    const primaryTabs: MobileTab[] = ['friends', 'tracker', 'feed'];
    const activePrimaryIndex = primaryTabs.indexOf(mobileTab);
    const isPrimaryScreen = ['tracker', 'friends-list', 'public-feed'].includes(currentScreen);

    const refreshTriggerDistance = 65;
    const refreshHoldDistance = 58;
    const visiblePullDistance = isRefreshing
        ? refreshHoldDistance
        : pullDistance;

    const goToPrimaryIndex = (index: number) => {
        const clampedIndex = Math.max(0, Math.min(primaryTabs.length - 1, index));
        handleMobileTabChange(primaryTabs[clampedIndex]);
    };

    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {

        if (window.innerWidth >= 768 || isRefreshing) return;

        setTouchStartX(e.touches[0].clientX);
        setTouchStartY(e.touches[0].clientY);
        setTouchStartTime(Date.now());
        setTouchDeltaX(0);
        setIsDragging(false);
        setSwipeIntent(null);
    };

    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
        if (window.innerWidth >= 768 || touchStartX === null || touchStartY === null) return;

        const deltaX = e.touches[0].clientX - touchStartX;
        const deltaY = e.touches[0].clientY - touchStartY;

        // PICABILITY_DIRECTIONAL_FRIEND_SWIPE_V2
        const friendTile = e.target instanceof Element
            ? e.target.closest('[data-friend-swipe="true"]')
            : null;

        if (
            friendTile &&
            Math.abs(deltaX) > Math.abs(deltaY) &&
            (
                deltaX > 0 ||
                friendTile.getAttribute('data-friend-swipe-open') === 'true' ||
                friendTile.getAttribute('data-friend-swipe-active') === 'true'
            )
        ) {
            setTouchDeltaX(0);
            setIsDragging(false);
            setSwipeIntent(null);
            return;
        }
        const isPullingDownAtTop = window.scrollY <= 0 && deltaY > 0 && Math.abs(deltaY) > Math.abs(deltaX);

        if (isPullingDownAtTop && swipeIntent !== 'horizontal') {
            setSwipeIntent('vertical');
            setPullDistance(Math.min(deltaY * 0.45, 90));
            return;
        }

        if (swipeIntent === null) {
            const absX = Math.abs(deltaX);
            const absY = Math.abs(deltaY);

            if (absX < 18 && absY < 18) return;

            if (absY > absX * 1.2) {
                setSwipeIntent('vertical');
                setIsDragging(false);
                return;
            }

            if (absX > absY * 1.5) {
                setSwipeIntent('horizontal');
                setIsDragging(true);
            }
        }

        if (swipeIntent === 'horizontal') {
            const isAtLeftEdge = activePrimaryIndex === 0 && deltaX > 0;
            const isAtRightEdge = activePrimaryIndex === primaryTabs.length - 1 && deltaX < 0;

            if (isAtLeftEdge || isAtRightEdge) {
                const resistedDelta = Math.sign(deltaX) * Math.min(Math.abs(deltaX) * 0.28, 48);
                setTouchDeltaX(resistedDelta);
            } else {
                setTouchDeltaX(deltaX);
            }
        }
    };

    const handleTouchEnd = () => {
        if (window.innerWidth >= 768 || touchStartX === null) return;

        const elapsedMs = touchStartTime ? Date.now() - touchStartTime : 999;
        const velocity = Math.abs(touchDeltaX) / Math.max(elapsedMs, 1);

        const distanceThreshold = 110;
        const flickThreshold = 0.65;

        if (swipeIntent === 'vertical' && pullDistance > refreshTriggerDistance) {
            setIsRefreshing(true);
            setPullDistance(refreshHoldDistance);

            refreshAppData().finally(() => {
                setIsRefreshing(false);
                setPullDistance(0);
            });

            setTouchStartX(null);
            setTouchStartY(null);
            setTouchStartTime(null);
            setTouchDeltaX(0);
            setIsDragging(false);
            setSwipeIntent(null);
            return;
        }

        if (swipeIntent === 'horizontal') {
            const shouldMoveByDistance = Math.abs(touchDeltaX) > distanceThreshold;
            const shouldMoveByVelocity = Math.abs(touchDeltaX) > 35 && velocity > flickThreshold;

            if (shouldMoveByDistance || shouldMoveByVelocity) {
                if (touchDeltaX < 0) {
                    goToPrimaryIndex(activePrimaryIndex + 1);
                } else {
                    goToPrimaryIndex(activePrimaryIndex - 1);
                }
            }
        }

        setTouchStartX(null);
        setTouchStartY(null);
        setTouchStartTime(null);
        setTouchDeltaX(0);
        setIsDragging(false);
        setSwipeIntent(null);
        setPullDistance(0);
    };

    const fetchStreakInvites = async () => {
        if (!user) return;
        try {
            const response = await fetch(`${BASE_URL}/api/StreakRequests/incoming`, {
                headers: getAuthHeaders(user.token)
            });
            if (response.ok) {
                const data = await response.json();

                const normalizedInvites = data.map((invite: any) => {
                    const members =
                        invite.members ??
                        invite.Members ??
                        [];

                    return {
                        ...invite,

                        isGroupRequest:
                            invite.isGroupRequest ??
                            invite.IsGroupRequest ??
                            members.length > 1,

                        currentUserStatus:
                            invite.currentUserStatus ??
                            invite.CurrentUserStatus ??
                            'Pending',

                        members: members.map((member: any) => ({
                            userId:
                                member.userId ??
                                member.UserId,

                            userName:
                                member.userName ??
                                member.UserName ??
                                'Unknown user',

                            status:
                                member.status ??
                                member.Status ??
                                'Pending'
                        }))
                    };
                });

                setStreakInvites(normalizedInvites);
            }
        } catch (err) {
            console.error("Error fetching streak invites:", err);
        }
    };

    const fetchPendingFriendRequestCount = async () => {
        if (!user) return;

        try {
            const response = await fetch(`${BASE_URL}/api/FriendRequests`, {
                headers: getAuthHeaders(user.token)
            });
            if (response.ok) {
                const data = await response.json();
                const count = data.filter(
                    (r: any) => r.status === 'Pending' && r.receiverId === user.id
                ).length;

                setPendingFriendRequestCount(count);
            }
        } catch (err) {
            console.error("Error fetching friend request count:", err);
        }
    };

    const handleToggleStreakVisibility = async (streakId: number, isPublic: boolean) => {
        if (!user) return;

        try {
            const response = await fetch(`${BASE_URL}/api/Streaks/${streakId}/visibility`, {
                method: 'PUT',
                headers: getAuthHeaders(user.token),
                body: JSON.stringify({ isPublic })
            });

            if (response.ok) {
                await fetchStreaks();
                await fetchPublicFeed();
            } else {
                const errorText = await response.text();
                alert(errorText || "Failed to update streak visibility.");
            }
        } catch (err) {
            console.error("Visibility update error:", err);
            alert("Network error while updating streak visibility.");
        }
    };

    const handleSendCheckInMessage = async (
        streakId: number,
        messageText: string,
        viewDurationSeconds: number
    ): Promise<boolean> => {
        if (!user) return false;

        if (
            submittingContentStreakIds.current.has(
                streakId
            )
        ) {
            return false;
        }

        submittingContentStreakIds.current.add(
            streakId
        );

        try {
            const response = await fetch(
                `${BASE_URL}/api/CheckInContent/message`,
                {
                    method: 'POST',
                    headers:
                        getAuthHeaders(
                            user.token
                        ),

                    body: JSON.stringify({
                        streakId,
                        senderId:
                            user.id,
                        messageText,
                        viewDurationSeconds
                    })
                }
            );

            const contentType =
                response.headers.get(
                    'content-type'
                );

            const result =
                contentType?.includes(
                    'application/json'
                )
                    ? await response.json()
                    : await response.text();

            if (!response.ok) {
                const message =
                    typeof result ===
                        'string'
                        ? result
                        : result.message ??
                        result.title ??
                        'Failed to complete the message check-in.';

                alert(message);
                return false;
            }

            await Promise.all([
                fetchStreaks(),
                fetchPublicFeed(),
                fetchUnreadContent()
            ]);

            return true;
        } catch (error) {
            console.error(
                'Message check-in error:',
                error
            );

            alert(
                'Network error while completing the message check-in.'
            );

            return false;
        } finally {
            submittingContentStreakIds.current.delete(
                streakId
            );
        }
    };

    const handleViewCheckInContent = async (
        contentId: number
    ) => {
        try {
            const response = await fetch(
                `${BASE_URL}/api/CheckInContent/${contentId}/view`,
                {
                    method: 'POST',
                    headers: getAuthHeaders(user.token)
                }
            );

            // CHECKIN_DELETED_CONTENT_LOCAL_CLEANUP_V1
            // Reported photos may already be deleted on the server.
            if (response.status === 404) {
                setUnreadContent(previous =>
                    previous.filter(content => content.id !== contentId)
                );
                await fetchUnreadContent();
                return;
            }

            if (!response.ok) {
                const contentType =
                    response.headers.get(
                        'content-type'
                    );

                let message =
                    'The check-in content could not be marked as viewed.';

                if (
                    contentType?.includes(
                        'application/json'
                    )
                ) {
                    const error =
                        await response.json();

                    message =
                        error.message ??
                        error.title ??
                        message;
                } else {
                    const errorText =
                        await response.text();

                    if (errorText) {
                        message = errorText;
                    }
                }

                console.error(
                    'Mark viewed failed:',
                    response.status,
                    message
                );

                return;
            }

            setUnreadContent(previous =>
                previous.filter(content => content.id !== contentId)
            );
            await fetchUnreadContent();
        } catch (error) {
            console.error(
                'Error marking content viewed:',
                error
            );
        }
    };

    const fetchUnreadContent = async () => {
        if (!user) return;

        try {
            const response = await fetch(
                `${BASE_URL}/api/CheckInContent/unread`,
                {
                    headers: getAuthHeaders(user.token)
                }
            );

            if (!response.ok) {
                console.error(
                    'Failed to fetch unread check-in content:',
                    response.status,
                    await response.text()
                );

                return;
            }

            const data = await response.json();

            const normalizedContent = data.map(
                (content: any) => ({
                    id:
                        content.id ??
                        content.Id,

                    streakId:
                        content.streakId ??
                        content.StreakId,

                    senderId:
                        content.senderId ??
                        content.SenderId,

                    senderName:
                        content.senderName ??
                        content.SenderName ??
                        'Unknown member',

                    receiverId:
                        content.receiverId ??
                        content.ReceiverId,

                    contentType:
                        content.contentType ??
                        content.ContentType,

                    checkInNumber:
                        content.checkInNumber ??
                        content.CheckInNumber ??
                        1,

                    requiredCheckIns:
                        content.requiredCheckIns ??
                        content.RequiredCheckIns ??
                        1,

                    messageText:
                        content.messageText ??
                        content.MessageText,

                    photoUrl:
                        content.photoUrl ??
                        content.PhotoUrl,

                    viewDurationSeconds:
                        content.viewDurationSeconds ??
                        content.ViewDurationSeconds ??
                        10,

                    createdAt:
                        content.createdAt ??
                        content.CreatedAt
                })
            );

            setUnreadContent(normalizedContent);
        } catch (error) {
            console.error(
                'Error fetching unread check-in content:',
                error
            );
        }
    };

    const fetchSentStreakRequests = async () => {
        if (!user) return;
        try {
            const response = await fetch(`${BASE_URL}/api/StreakRequests/outgoing`, {
                headers: getAuthHeaders(user.token)
            });
            if (response.ok) {
                const data = await response.json();

                const normalizedRequests = data.map((request: any) => {
                    const members =
                        request.members ??
                        request.Members ??
                        [];

                    return {
                        ...request,

                        receiverName:
                            request.receiverName ??
                            request.ReceiverName,

                        isGroupRequest:
                            request.isGroupRequest ??
                            request.IsGroupRequest ??
                            members.length > 1,

                        members: members.map((member: any) => ({
                            userId:
                                member.userId ??
                                member.UserId,

                            userName:
                                member.userName ??
                                member.UserName ??
                                'Unknown user',

                            status:
                                member.status ??
                                member.Status ??
                                'Pending'
                        }))
                    };
                });

                setSentStreakRequests(normalizedRequests);
            }
        } catch (err) {
            console.error("Error fetching sent streak requests:", err);
        }
    };

    useEffect(() => {
        if (user && connectionStatus === 'connected' && accountStatusVerified && !suspension && !restrictedToken) {
            fetchStreaks();
            fetchStreakInvites();
            fetchSentStreakRequests();
            fetchPendingFriendRequestCount();
            fetchUnreadContent();
            fetchPublicFeed();
        }
    }, [user, connectionStatus, accountStatusVerified, suspension !== null, restrictedToken]);

    // PICABILITY_NATIVE_NOTIFICATION_OPEN_V1

    const [nativePushOpenCount, setNativePushOpenCount] = useState(0);
    const handledNativePushOpen = useRef(0);

    useEffect(() => {
        if (
            !NativeNotificationPlatform.isNativePlatform() ||
            !NativeNotificationPlatform.isPluginAvailable('PushNotifications')
        ) return;

        let disposed = false;

        const registration = NativeNotificationEvents.addListener(
            'pushNotificationActionPerformed',
            action => {
                if (disposed || action.actionId !== 'tap') return;

                console.info('Picability native notification opened.');

                setNativePushOpenCount(previous => previous + 1);
            }
        );

        void registration.catch(() => {
            console.warn('Native notification listener unavailable.');
        });

        return () => {
            disposed = true;

            void registration.then(
                listener => listener.remove()
            ).catch(() => {});
        };
    }, []);

    useEffect(() => {
        if (nativePushOpenCount === handledNativePushOpen.current) return;

        if (!user) {
            handledNativePushOpen.current = nativePushOpenCount;
            return;
        }

        if (
            connectionStatus !== 'connected' ||
            !accountStatusVerified ||
            suspension ||
            restrictedToken
        ) return;

        handledNativePushOpen.current = nativePushOpenCount;

        setCurrentScreen('tracker');
        setMobileTab('tracker');

        void refreshAppData().then(() => {
            console.info('Picability notification data refresh completed.');
        }).catch(() => {
            console.warn('Picability notification data refresh failed.');
        });

    }, [
        nativePushOpenCount,
        user,
        connectionStatus,
        accountStatusVerified,
        suspension,
        restrictedToken
    ]);


    useEffect(() => {
        if (!user || !('serviceWorker' in navigator)) return;

        const handleServiceWorkerMessage = (event: MessageEvent) => {
            if (event.data?.type === 'PICABILITY_PUSH_OPENED') {
                void refreshAfterPushOpen();
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                void refreshAfterPushOpen();
            }
        };

        const handlePageShow = () => {
            void refreshAfterPushOpen();
        };

        navigator.serviceWorker.addEventListener(
            'message',
            handleServiceWorkerMessage
        );

        document.addEventListener(
            'visibilitychange',
            handleVisibilityChange
        );

        window.addEventListener('pageshow', handlePageShow);
        window.addEventListener('focus', handlePageShow);

        void refreshAfterPushOpen();

        return () => {
            navigator.serviceWorker.removeEventListener(
                'message',
                handleServiceWorkerMessage
            );

            document.removeEventListener(
                'visibilitychange',
                handleVisibilityChange
            );

            window.removeEventListener('pageshow', handlePageShow);
            window.removeEventListener('focus', handlePageShow);
        };
    }, [user]);

    useEffect(() => {
        let themeMeta = document.querySelector('meta[name="theme-color"]');

        if (!themeMeta) {
            themeMeta = document.createElement('meta');
            themeMeta.setAttribute('name', 'theme-color');
            document.head.appendChild(themeMeta);
        }

        themeMeta.setAttribute('content', isDark ? '#0f172a' : '#f8fafc');

        document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    }, [isDark]);

    const handleCheckIn = async (
        streakId: number
    ): Promise<boolean> => {
        if (!user) return false;

        try {
            const response = await fetch(
                `${BASE_URL}/api/Streaks/${streakId}/complete`,
                {
                    method: 'POST',
                    headers: getAuthHeaders(user.token),
                    body: JSON.stringify({})
                }
            );

            if (!response.ok) {
                const contentType =
                    response.headers.get('content-type');

                let message =
                    'The check-in could not be completed.';

                if (contentType?.includes('application/json')) {
                    const error = await response.json();

                    message =
                        error.message ??
                        error.title ??
                        message;
                } else {
                    const errorText = await response.text();

                    if (errorText) {
                        message = errorText;
                    }
                }

                console.error(
                    'Check-in failed:',
                    response.status,
                    message
                );

                alert(message);
                await fetchStreaks();

                return false;
            }

            await fetchStreaks();
            await fetchPublicFeed();

            return true;
        } catch (err) {
            console.error('Check-in network error:', err);
            alert('Network error while completing the check-in.');
            return false;
        }
    };

    const handleSendReminderPing = async (
        streakId: number
    ): Promise<boolean> => {
        if (!user) {
            return false;
        }

        try {
            const response = await fetch(
                `${BASE_URL}/api/Streaks/${streakId}/remind`,
                {
                    method: 'POST',
                    headers:
                        getAuthHeaders(
                            user.token
                        )
                }
            );

            const contentType =
                response.headers.get(
                    'content-type'
                );

            const result =
                contentType?.includes(
                    'application/json'
                )
                    ? await response.json()
                    : await response.text();

            if (!response.ok) {
                const message =
                    typeof result === 'string'
                        ? result
                        : result.message ??
                        result.title ??
                        'Could not send reminder.';

                alert(message);
                return false;
            }

            console.log(
                'Reminder result:',
                result
            );

            return true;
        } catch (error) {
            console.error(
                'Reminder ping error:',
                error
            );

            alert(
                'Network error while sending the reminder.'
            );

            return false;
        }
    };

    const handleRestartStreak = async (
        streak: Streak
    ) => {
        if (!user) {
            return;
        }

        const streakyUserId =
            'picability-system-streaky';

        const groupReceiverIds =
            (streak.members ?? [])
                .filter(member =>
                    !member.isCurrentUser &&
                    member.userId !== user.id &&
                    member.userId !== streakyUserId
                )
                .map(member =>
                    member.userId
                )
                .filter(
                    (
                        memberId,
                        index,
                        memberIds
                    ) =>
                        Boolean(memberId) &&
                        memberIds.indexOf(
                            memberId
                        ) === index
                );

        const isStreakyRestart =
            streak.partnerId ===
            streakyUserId ||
            (streak.members ?? []).some(
                member =>
                    member.userId ===
                    streakyUserId
            );

        const isGroupRestart =
            !isStreakyRestart &&
            (
                streak.isGroupStreak === true ||
                groupReceiverIds.length > 1
            );

        if (
            isGroupRestart &&
            groupReceiverIds.length < 2
        ) {
            alert(
                'The original group members could not be loaded. Refresh the page and try again.'
            );

            return;
        }

        if (
            !isStreakyRestart &&
            !isGroupRestart &&
            !streak.partnerId
        ) {
            alert(
                'The original streak partner could not be loaded.'
            );

            return;
        }

        const clientRequestId =
            crypto.randomUUID();

        try {
            const response = await fetch(
                `${BASE_URL}/api/StreakRequests`,
                {
                    method: 'POST',

                    headers:
                        getAuthHeaders(
                            user.token
                        ),

                    body: JSON.stringify({
                        clientRequestId,

                        senderId:
                            user.id,

                        receiverId:
                            isGroupRestart ||
                                isStreakyRestart
                                ? ''
                                : streak.partnerId,

                        receiverIds:
                            isGroupRestart
                                ? groupReceiverIds
                                : [],

                        isGroupRequest:
                            isGroupRestart,

                        isStreakyRequest:
                            isStreakyRestart,

                        habitName:
                            streak.habitName,

                        habitIcon:
                            streak.habitIcon,

                        color:
                            streak.color,

                        requiredCheckIns:
                            streak.requiredCheckIns ??
                            1,

                        cycleLength:
                            streak.cycleLength ??
                            1,

                        cycleUnit:
                            streak.cycleUnit ??
                            'Day'
                    })
                }
            );

            const contentType =
                response.headers.get(
                    'content-type'
                );

            const result =
                contentType?.includes(
                    'application/json'
                )
                    ? await response.json()
                    : await response.text();

            if (!response.ok) {
                const message =
                    typeof result === 'string'
                        ? result
                        : result.message ??
                        result.title ??
                        'Failed to restart streak.';

                alert(message);
                return;
            }

            await Promise.all([
                fetchStreaks(),
                fetchSentStreakRequests()
            ]);

            if (isStreakyRestart) {
                alert(
                    'Your Streaky streak has restarted!'
                );

                return;
            }

            alert(
                isGroupRestart
                    ? 'Group streak request sent!'
                    : 'Streak request sent!'
            );
        } catch (error) {
            console.error(
                'Restart streak error:',
                error
            );

            alert(
                'Network error while restarting the streak.'
            );
        }
    };

    const handleDismissStreak = async (streakId: number) => {
        try {
            const response = await fetch(`${BASE_URL}/api/Streaks/${streakId}/dismiss`, {
                method: 'DELETE',
                headers: getAuthHeaders(user.token)
            });
            if (response.ok) fetchStreaks();
        } catch (err) {
            console.error("Dismiss error:", err);
        }
    };

    // UPDATED: Now returns a boolean so the UI can respond immediately
    const handleRemoveFriend = async (friendId: string, friendName: string) => {
        if (!user) return false;

        const confirmRemoval = window.confirm(`Removing ${friendName} will permanently delete all shared streaks. Proceed?`);
        if (!confirmRemoval) return false;

        try {
            // 1. Remove Shared Streaks first
            await fetch(`${BASE_URL}/api/Streaks/remove-connection/${friendId}`, {
                method: 'DELETE',
                headers: getAuthHeaders(user.token)
            });

            // 2. Remove the Friendship
            const response = await fetch(`${BASE_URL}/api/Friends/${friendId}`, {
                method: 'DELETE',
                headers: getAuthHeaders(user.token)
            });

            if (response.ok) {
                // 3. Refresh the main tracker streaks
                fetchStreaks();
                return true;
            }
            return false;
        } catch (err) {
            console.error("Error removing friend:", err);
            return false;
        }
    };

    const handleCancelPendingStreakRequest = async (requestId: number) => {
        if (!user) return;

        try {
            const response = await fetch(`${BASE_URL}/api/StreakRequests/cancel/${requestId}`, {
                method: 'DELETE',
                headers: getAuthHeaders(user.token)
            });

            if (response.ok) {
                await fetchSentStreakRequests();
            } else {
                const errorText = await response.text();
                alert(errorText || "Failed to cancel streak request.");
            }
        } catch (err) {
            console.error("Error cancelling streak request:", err);
            alert("Network error while cancelling streak request.");
        }
    };

    const handleAuthSuccess = (userData: AuthUser, showOnboarding = false) => {
        statusAttemptRef.current += 1;
        statusBusyRef.current = false;
        localStorage.removeItem('picabilitySuspensionToken');
        setRestrictedToken(null);
        setSuspension(null);
        setAccountStatusError('');
        setCheckingAccountStatus(false);
        setAccountStatusVerified(false);
        localStorage.setItem('picabilityUser', JSON.stringify(userData));
        setUser(userData);

        const onboardingKey = `picabilityOnboardingComplete:${userData.id}`;

        if (showOnboarding && localStorage.getItem(onboardingKey) !== 'true') {
            setCurrentScreen('onboarding');
        } else {
            setCurrentScreen('tracker');
        }
    };

    const refreshAppData = async () => {
        if (!user) return;

        await Promise.all([
            fetchStreaks(),
            fetchStreakInvites(),
            fetchSentStreakRequests(),
            fetchPendingFriendRequestCount(),
            fetchUnreadContent(),
            fetchPublicFeed()
        ]);

        setFriendsRefreshKey(prev => prev + 1);
    };

    const refreshAfterPushOpen = async () => {
        if (!user) return;

        const shouldRefresh = await consumePushRefreshRequired();

        if (!shouldRefresh) return;

        setCurrentScreen('tracker');
        setMobileTab('tracker');
        await refreshAppData();
    };

    const handleSelectFriend = (friend: User) => {
        setPreSelectedFriend(friend);

        if (isSelectingFriendForStreak) {
            setIsSelectingFriendForStreak(false);
            setCurrentScreen('config');
            return;
        }

        setSelectedHabitType(null);
        setDraftHabitConfig(null);
        setCurrentScreen('selector');
    };

    const handleOpenProfile = (
        userName: string
    ) => {
        setOpenProfileUserName(
            userName
        );
    };

    const handleStartStreakFromProfile = (
        profileUser: User
    ) => {
        setOpenProfileUserName(
            null
        );

        setPreSelectedFriend(
            profileUser
        );

        setSelectedGroupFriends([]);
        setIsSelectingGroupFriends(false);
        setIsSelectingFriendForStreak(false);

        setSelectedHabitType(null);
        setDraftHabitConfig(null);

        setCurrentScreen(
            'selector'
        );

        setMobileTab(
            'tracker'
        );
    };

    const handleToggleGroupFriend = (friend: User) => {
        setSelectedGroupFriends(current => {
            const alreadySelected =
                current.some(selected =>
                    selected.id === friend.id
                );

            if (alreadySelected) {
                return current.filter(selected =>
                    selected.id !== friend.id
                );
            }

            return [
                ...current,
                friend
            ];
        });
    };

    const handleFinishGroupFriendSelection = () => {
        setIsSelectingGroupFriends(false);
        setIsSelectingFriendForStreak(false);
        setCurrentScreen('config');
    };

    const handleAddHabit = () => {
        setPreSelectedFriend(null);
        setSelectedGroupFriends([]);
        setIsSelectingGroupFriends(false);

        setSelectedHabitType(null);
        setCurrentScreen('selector');
        setDraftHabitConfig(null);
    };

    const handleAcceptStreakInvite = async (
        requestId: number,
        isGroupRequest = false
    ): Promise<boolean> => {
        if (!user) {
            return false;
        }

        if (
            processingStreakRequestIds
                .current
                .has(requestId)
        ) {
            return false;
        }

        processingStreakRequestIds
            .current
            .add(requestId);

        try {
            const endpoint =
                isGroupRequest
                    ? `${BASE_URL}/api/StreakRequests/group/${requestId}/accept`
                    : `${BASE_URL}/api/StreakRequests/accept/${requestId}`;

            const response =
                await fetch(
                    endpoint,
                    {
                        method: 'POST',
                        headers:
                            getAuthHeaders(
                                user.token
                            )
                    }
                );

            const contentType =
                response.headers.get(
                    'content-type'
                );

            const result =
                contentType?.includes(
                    'application/json'
                )
                    ? await response.json()
                    : await response.text();

            if (!response.ok) {
                const message =
                    typeof result ===
                        'string'
                        ? result
                        : result.message ??
                        result.title ??
                        'Failed to accept streak request.';

                alert(message);
                return false;
            }

            /*
             * Remove the accepted request immediately so the
             * user cannot click it again while refreshes run.
             */
            if (!isGroupRequest) {
                setStreakInvites(current =>
                    current.filter(invite =>
                        invite.id !==
                        requestId
                    )
                );
            }

            await Promise.all([
                fetchStreakInvites(),
                fetchSentStreakRequests(),
                fetchStreaks()
            ]);

            if (isGroupRequest) {
                if (
                    result.allAccepted ===
                    true
                ) {
                    alert(
                        'Everyone accepted. The group streak has started!'
                    );
                } else {
                    alert(
                        'Request accepted. The group streak will begin once everyone accepts.'
                    );
                }
            }

            return true;
        } catch (error) {
            console.error(
                'Error accepting streak:',
                error
            );

            /*
             * Re-fetch before claiming the action failed.
             * A connection can drop after the server commits.
             */
            await Promise.allSettled([
                fetchStreakInvites(),
                fetchSentStreakRequests(),
                fetchStreaks()
            ]);

            alert(
                'The acceptance response could not be confirmed. Your streaks have been refreshed.'
            );

            return false;
        } finally {
            processingStreakRequestIds
                .current
                .delete(requestId);
        }
    };

    const handleRejectStreakInvite = async (
        requestId: number,
        isGroupRequest = false
    ) => {
        try {
            const endpoint = isGroupRequest
                ? `${BASE_URL}/api/StreakRequests/group/${requestId}/reject`
                : `${BASE_URL}/api/StreakRequests/reject/${requestId}`;

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: getAuthHeaders(user.token)
            });

            const contentType =
                response.headers.get('content-type');

            const result =
                contentType?.includes('application/json')
                    ? await response.json()
                    : await response.text();

            if (!response.ok) {
                const message =
                    typeof result === 'string'
                        ? result
                        : result.message ??
                        result.title ??
                        'Failed to reject streak request.';

                alert(message);
                return;
            }

            await Promise.all([
                fetchStreakInvites(),
                fetchSentStreakRequests(),
                fetchStreaks()
            ]);

            if (isGroupRequest) {
                alert(
                    'Group streak declined. The invitation has been cancelled for everyone.'
                );
            }
        } catch (err) {
            console.error(
                'Error rejecting streak:',
                err
            );

            alert(
                'Network error while rejecting streak request.'
            );
        }
    };

    const handleConfirmConfig = async (
        config: HabitConfiguration
    ) => {
        if (
            !user ||
            isCreatingStreakRequest
        ) {
            return;
        }

        if (
            config.IsGroupRequest &&
            (
                !config.participantIds ||
                config.participantIds.length < 2
            )
        ) {
            alert(
                'Please select at least two friends for the group streak.'
            );

            return;
        }

        if (
            !config.IsStreakyRequest &&
            !config.IsGroupRequest &&
            !config.friendId
        ) {
            alert(
                'Please select a friend before starting the streak.'
            );

            return;
        }

        setIsCreatingStreakRequest(
            true
        );

        try {
            const response = await fetch(
                `${BASE_URL}/api/StreakRequests`,
                {
                    method: 'POST',

                    headers:
                        getAuthHeaders(
                            user.token
                        ),

                    body: JSON.stringify({
                        clientRequestId:
                            config.ClientRequestId,

                        senderId:
                            user.id,

                        receiverId:
                            config.IsGroupRequest ||
                                config.IsStreakyRequest
                                ? ''
                                : config.friendId,

                        receiverIds:
                            config.IsGroupRequest
                                ? config.participantIds
                                : [],

                        isGroupRequest:
                            config.IsGroupRequest ===
                            true,

                        isStreakyRequest:
                            config.IsStreakyRequest ===
                            true,

                        habitName:
                            config.HabitName,

                        habitIcon:
                            config.HabitIcon,

                        color:
                            config.Color,

                        requiredCheckIns:
                            config.RequiredCheckIns,

                        cycleLength:
                            config.CycleLength,

                        cycleUnit:
                            config.CycleUnit
                    })
                }
            );

            const contentType =
                response.headers.get(
                    'content-type'
                );

            const result =
                contentType?.includes(
                    'application/json'
                )
                    ? await response.json()
                    : await response.text();

            if (!response.ok) {
                const message =
                    typeof result === 'string'
                        ? result
                        : result.message ??
                        result.title ??
                        'Failed to create the streak.';

                alert(message);
                return;
            }

            if (config.IsStreakyRequest) {
                await Promise.all([
                    fetchStreaks(),
                    fetchSentStreakRequests()
                ]);

                setDraftHabitConfig(null);
                setPreSelectedFriend(null);
                setSelectedGroupFriends([]);
                setIsSelectingGroupFriends(false);
                setIsSelectingFriendForStreak(false);
                setCurrentScreen('tracker');
                setMobileTab('tracker');

                return;
            }

            const recipients =
                config.IsGroupRequest
                    ? selectedGroupFriends
                    : preSelectedFriend
                        ? [preSelectedFriend]
                        : [];

            setLastRequestConfig({
                recipients,
                habitName:
                    config.HabitName
            });

            await fetchSentStreakRequests();

            setCurrentScreen(
                'confirmation'
            );

            setDraftHabitConfig(null);
        } catch (error) {
            console.error(
                'Error creating streak request:',
                error
            );

            alert(
                'Network error while creating the streak. Please try again.'
            );
        } finally {
            setIsCreatingStreakRequest(
                false
            );
        }
    };

    const handleSendCheckInPhoto = async (
        streakId: number,
        photoDataUrl: string,
        viewDurationSeconds: number
    ): Promise<boolean> => {
        if (!user) return false;

        if (
            submittingContentStreakIds.current.has(
                streakId
            )
        ) {
            return false;
        }

        submittingContentStreakIds.current.add(
            streakId
        );

        try {
            const response = await fetch(
                `${BASE_URL}/api/CheckInContent/photo`,
                {
                    method: 'POST',
                    headers:
                        getAuthHeaders(
                            user.token
                        ),

                    body: JSON.stringify({
                        streakId,
                        senderId:
                            user.id,
                        photoDataUrl,
                        viewDurationSeconds
                    })
                }
            );

            const contentType =
                response.headers.get(
                    'content-type'
                );

            const result =
                contentType?.includes(
                    'application/json'
                )
                    ? await response.json()
                    : await response.text();

            if (!response.ok) {
                const message =
                    typeof result ===
                        'string'
                        ? result
                        : result.message ??
                        result.title ??
                        'Failed to complete the photo check-in.';

                alert(message);
                return false;
            }

            await Promise.all([
                fetchStreaks(),
                fetchPublicFeed(),
                fetchUnreadContent()
            ]);

            return true;
        } catch (error) {
            console.error(
                'Photo check-in error:',
                error
            );

            alert(
                'Network error while completing the photo check-in.'
            );

            return false;
        } finally {
            submittingContentStreakIds.current.delete(
                streakId
            );
        }
    };

    // PICABILITY_UNIFIED_LOADING_V1
    const awaitingAccountVerification = Boolean(
        accountStatusToken &&
        !suspension &&
        (!accountStatusVerified || restrictedToken)
    );

    const startupFailed =
        connectionStatus === 'failed' ||
        (
            connectionStatus === 'connected' &&
            awaitingAccountVerification &&
            Boolean(accountStatusError) &&
            !checkingAccountStatus
        );

    if (
        connectionStatus !== 'connected' ||
        awaitingAccountVerification
    ) {
        return (
            <div
                className="min-h-screen flex flex-col items-center justify-center px-6 text-center"
                style={{
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    paddingTop: 'env(safe-area-inset-top, 20px)',
                    paddingBottom: 'env(safe-area-inset-bottom, 20px)'
                }}
            >
                <div
                    className="text-4xl font-bold mb-5"
                    style={{ color: '#38bdf8' }}
                >
                    Picability
                </div>

                {!startupFailed ? (
                    <>
                        <div
                            className="h-12 w-12 rounded-full border-4 border-slate-600 border-t-sky-400 animate-spin mb-6"
                            role="status"
                            aria-label="Connecting"
                        />
                        <h2 className="text-xl font-semibold mb-2">
                            Connecting to Picability...
                        </h2>
                        <p className="text-sm text-slate-400 max-w-xs">
                            Waking up our server. This may take about a minute.
                        </p>
                    </>
                ) : (
                    <>
                        <h2 className="text-xl font-semibold mb-3">
                            Unable to connect
                        </h2>
                        <p className="text-sm text-slate-400 max-w-xs mb-6">
                            {connectionStatus === 'failed'
                                ? 'Please check your internet connection and try again.'
                                : accountStatusError}
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                if (connectionStatus !== 'connected') {
                                    void checkBackendConnection();
                                } else {
                                    void checkAccountStatus();
                                }
                            }}
                            className="rounded-xl bg-sky-500 px-6 py-3 font-semibold text-white"
                        >
                            Retry Connection
                        </button>

                        {accountStatusToken && (
                            <button
                                type="button"
                                onClick={clearSuspensionSession}
                                className="mt-6 text-sm text-rose-400"
                            >
                                Log out
                            </button>
                        )}
                    </>
                )}
            </div>
        );
    }
    if (suspension && accountStatusToken) {
        return (
            <SuspensionScreen
                suspension={suspension}
                isDark={isDark}
                checking={checkingAccountStatus}
                error={accountStatusError}
                onCheckStatus={() => void checkAccountStatus()}
                onLogout={clearSuspensionSession}
            />
        );
    }

    if (!user) {
        return (
            <>
                <PicabilityPageShell
                    variant="auth"
                    accentColor={
                        picabilityAccentColor
                    }
                    isDark={isDark}
                >
                    <AuthScreen
                        isDark={isDark}
                        onToggleDark={() =>
                            setIsDark(
                                !isDark
                            )
                        }
                        onSuccess={
                            handleAuthSuccess
                        }
                        onSuspended={handleSuspendedLogin}
                    />
                </PicabilityPageShell>

                <AppUpdatePrompt
                    isDark={isDark}
                />
            </>
        );
    }
    return (
        <div className="size-full">
            {currentScreen === 'onboarding' && user && (
                <PicabilityPageShell
                    variant="onboarding"
                    accentColor={
                        picabilityAccentColor
                    }
                    isDark={isDark}
                >
                    <OnboardingSlides
                        isDark={isDark}
                        onComplete={() => {
                            localStorage.setItem(
                                `picabilityOnboardingComplete:${user.id}`,
                                'true'
                            );

                            setCurrentScreen(
                                'tracker'
                            );
                        }}
                    />
                </PicabilityPageShell>
            )}

            {currentScreen === 'moderation' &&
                user?.id === '04d68eab-7cb3-4c2e-82a1-d2b1801a250a' && (
                    <div className="picability-moderation-page min-h-screen bg-slate-950 px-4 py-8 text-white">
                        <div className="mx-auto max-w-3xl">
                            <button
                                type="button"
                                onClick={() => handleMobileTabChange('tracker')}
                                className="mb-6 rounded-xl border border-slate-600 px-4 py-2 text-sm font-medium"
                            >
                                Back to Tracker
                            </button>
                            <ModerationDashboard token={user.token} />
                        </div>
                    </div>
                )}
            {isPrimaryScreen && (
                <>
                    <div
                        className="
                            relative
                            w-full
                            min-h-screen
                            overflow-x-hidden
                            pb-28
                            bg-slate-950
                        "
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                >
                    <div
                        className={`picability-refresh-indicator fixed left-1/2 z-[110] pointer-events-none -translate-x-1/2 transition-all duration-200 ${pullDistance > 0 || isRefreshing
                                ? 'opacity-100 translate-y-0'
                                : 'opacity-0 -translate-y-3 pointer-events-none'
                            }`}
                    >
                        <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md ${isDark ? 'bg-slate-900/40' : 'bg-white/50'
                                }`}
                        >
                            <div
                                className={`w-5 h-5 rounded-full border-2 border-t-transparent ${isDark ? 'border-slate-200' : 'border-slate-700'
                                    } ${isRefreshing ? 'animate-spin' : ''}`}
                                style={{
                                    transform: isRefreshing
                                        ? undefined
                                        : `rotate(${Math.min(visiblePullDistance, 80) * 4}deg)`,
                                    opacity: isRefreshing ? 1 : Math.min(Math.max(visiblePullDistance / refreshTriggerDistance, 0.25), 1)
                                }}
                            />
                        </div>
                    </div>

                    <div
                        className={`flex w-[300%] items-start ${isDragging ? '' : 'transition-transform duration-[360ms] ease-out'}`}
                        style={{
                            transform: `translateX(calc(-${activePrimaryIndex * 33.333333}% + ${touchDeltaX}px)) translateY(${Math.min(visiblePullDistance * 0.4, 36)}px)`
                        }}
                    >
                            <div
                                className={`w-1/3 shrink-0 ${mobileTab === 'friends'
                                        ? ''
                                        : 'h-0 overflow-hidden'
                                    }`}
                            >
                                <PicabilityPageShell
                                    variant="friends"
                                    accentColor={
                                        picabilityAccentColor
                                    }
                                    isDark={isDark}
                                >
                                    <FriendsList
                                isDark={isDark}
                                onToggleDark={() => setIsDark(!isDark)}
                                onBack={() => {
                                    if (isSelectingFriendForStreak) {
                                        setIsSelectingFriendForStreak(false);
                                        setCurrentScreen('config');
                                    } else {
                                        handleMobileTabChange('tracker');
                                    }
                                }}
                                onSelectFriend={handleSelectFriend}
                                singleSelectMode={isSelectingFriendForStreak}
                                onOpenProfile={
                                    handleOpenProfile
                                }
                                onFindFriends={() => setCurrentScreen('user-search')}
                                currentUserId={user.id}
                                onRemoveFriend={handleRemoveFriend}
                                onBlockSuccess={() => {
                                    fetchStreaks();
                                    setFriendsRefreshKey(prev => prev + 1);
                                }}
                                    refreshKey={friendsRefreshKey}
                                    multiSelectMode={isSelectingGroupFriends}
                                    showGroupSelectionPanel={mobileTab === 'friends'}

                                    selectedFriendIds={
                                        selectedGroupFriends.map(
                                            friend => friend.id
                                        )
                                    }

                                    onToggleFriendSelection={
                                        handleToggleGroupFriend
                                    }

                                    onFinishMultiSelect={
                                        handleFinishGroupFriendSelection
                                    }
                                    />
                                </PicabilityPageShell>
                        </div>

                            <div
                                className={`w-1/3 shrink-0 ${mobileTab === 'tracker'
                                        ? ''
                                        : 'h-0 overflow-hidden'
                                    }`}
                            >
                                <PicabilityPageShell
                                    variant="tracker"
                                    accentColor={
                                        picabilityAccentColor
                                    }
                                    isDark={isDark}
                                >
                                    <StreakTracker
                                    onOpenModeration={() => setCurrentScreen('moderation')}
                                    onUnblockSuccess={() => {
                                        fetchStreaks();
                                        setFriendsRefreshKey(current => current + 1);
                                        void fetchPendingFriendRequestCount();
                                    }}
                                isDark={isDark}
                                user={user}
                                onAccountDeleted={() => {
                                    localStorage.removeItem('picabilityUser');
                                    setUser(null);
                                    setCurrentScreen('auth');
                                }}
                                onLogout={async () => {
                                    try {
                                        if (user?.token) {
                                            await cleanupPushOnLogout(user.token);
                                        }
                                    } catch (error) {
                                        console.warn(
                                            'Notification logout cleanup failed:',
                                            error
                                        );
                                    } finally {
                                        localStorage.removeItem('picabilityUser');
                                        setUser(null);
                                    }
                                }}
                                onToggleDark={() => setIsDark(!isDark)}
                                onFriends={() => handleMobileTabChange('friends')}
                                onAddHabit={handleAddHabit}
                                onStreakTap={handleCheckIn}
                                onDismissStreak={handleDismissStreak}
                                streaks={streaks}
                                streakLoadStatus={streakLoadStatus}
                                onRetryStreaks={fetchStreaks}
                                streakInvites={streakInvites}
                                sentStreakRequests={sentStreakRequests}
                                onAcceptInvite={handleAcceptStreakInvite}
                                onRejectInvite={handleRejectStreakInvite}
                                onCancelPendingStreakRequest={handleCancelPendingStreakRequest}
                                onRestartStreak={handleRestartStreak}
                                pendingFriendRequestCount={pendingFriendRequestCount}
                                onSendCheckInMessage={handleSendCheckInMessage}
                                unreadContent={unreadContent}
                                onViewCheckInContent={handleViewCheckInContent}
                                onSendCheckInPhoto={handleSendCheckInPhoto}
                                onPublicFeed={() => handleMobileTabChange('feed')}
                                onToggleVisibility={handleToggleStreakVisibility}
                                onSendReminderPing={handleSendReminderPing}
                                onOpenProfile={handleOpenProfile}
                                 />
                                </PicabilityPageShell>
                        </div>

                            <div
                                className={`w-1/3 shrink-0 ${mobileTab === 'feed'
                                        ? ''
                                        : 'h-0 overflow-hidden'
                                    }`}
                            >
                                <PicabilityPageShell
                                    variant="feed"
                                    accentColor={
                                        picabilityAccentColor
                                    }
                                    isDark={isDark}
                                >
                                    <PublicFeed
                                        isDark={isDark}
                                        items={publicFeed}
                                        onOpenProfile={
                                            handleOpenProfile
                                        }
                                        onBack={() =>
                                            handleMobileTabChange(
                                                'tracker'
                                            )
                                        }
                                    />
                                </PicabilityPageShell>
                            </div>
                    </div>

                    </div>

                    <MobileBottomNav
                        activeTab={mobileTab}
                        onChangeTab={handleMobileTabChange}
                        isDark={isDark}
                    />
                </>
            )}

{
    currentScreen === 'selector' && (
        <PicabilityPageShell
            variant="selector"
            accentColor={
                picabilityAccentColor
            }
            isDark={isDark}
        >
            <HabitSelector
                isDark={isDark}
                user={user}
                onLogout={() =>
                    setUser(null)
                }
                onToggleDark={() =>
                    setIsDark(!isDark)
                }
                onBack={() =>
                    handleMobileTabChange(
                        'tracker'
                    )
                }
                onFriends={() => {
                    setIsSelectingFriendForStreak(
                        true
                    );
                    setCurrentScreen(
                        'friends-list'
                    );
                    setMobileTab(
                        'friends'
                    );
                }}
                onSelectHabit={(id) => {
                    setSelectedHabitType(
                        id
                    );
                    setCurrentScreen(
                        'config'
                    );
                }}
            />
        </PicabilityPageShell>
    )
}

{
    currentScreen === 'config' && (

        <PicabilityPageShell
            variant="config"
            accentColor={
                picabilityAccentColor
            }
            isDark={isDark}
        >
        <HabitConfig
            isDark={isDark}
            user={user}
            onToggleDark={() => setIsDark(!isDark)}
            onBack={() => setCurrentScreen('selector')}
            onFriends={() => {
                setIsSelectingFriendForStreak(true);
                setCurrentScreen('friends-list');
                setMobileTab('friends');
            }}
            onConfirm={handleConfirmConfig}
            isSubmitting={
                isCreatingStreakRequest
            }
            habitType={
                selectedHabitType ||
                undefined
            }
            presetHabitName={
                selectedHabitType &&
                    typeof selectedHabitType ===
                    'number'
                    ? habitNames[
                    selectedHabitType
                    ]
                    : ''
            }
            presetHabitColor={
                selectedHabitType &&
                    typeof selectedHabitType ===
                    'number'
                    ? getColorForHabit(
                        habitNames[
                        selectedHabitType
                        ]
                    )
                    : ''
            }
            preSelectedFriend={
                preSelectedFriend
            }
            draftConfig={draftHabitConfig}
            onDraftChange={setDraftHabitConfig}
            selectedGroupFriends={selectedGroupFriends}
            onSelectGroupFriends={() => {
                setIsSelectingGroupFriends(true);
                setIsSelectingFriendForStreak(true);
                setCurrentScreen('friends-list');
                setMobileTab('friends');
            }}
            />
        </PicabilityPageShell>
    )
}

{
    currentScreen === 'user-search' && (
        <PicabilityPageShell
            variant="search"
            accentColor={
                picabilityAccentColor
            }
            isDark={isDark}
        >
            <UserSearch
                isDark={isDark}
                onToggleDark={() =>
                    setIsDark(!isDark)
                }
                onBack={() =>
                    setCurrentScreen(
                        'friends-list'
                    )
                }
                onSelectUser={(u) =>
                    console.log(u)
                }
                selectedUserId={
                    preSelectedFriend?.id
                }
                currentUserId={
                    user.id
                }
            />
        </PicabilityPageShell>
    )
}

{
    currentScreen ===
        'confirmation' &&
        lastRequestConfig && (
            <PicabilityPageShell
                variant="confirmation"
                accentColor={
                    picabilityAccentColor
                }
                isDark={isDark}
            >
                <RequestConfirmation
                    isDark={isDark}
                    recipients={
                        lastRequestConfig
                            .recipients
                    }
                    habitName={
                        lastRequestConfig
                            .habitName
                    }
                    onComplete={() => {
                        setLastRequestConfig(
                            null
                        );
                        setPreSelectedFriend(
                            null
                        );
                        setSelectedGroupFriends(
                            []
                        );
                        setIsSelectingGroupFriends(
                            false
                        );
                        setIsSelectingFriendForStreak(
                            false
                        );
                        setCurrentScreen(
                            'tracker'
                        );
                        setMobileTab(
                            'tracker'
                        );
                    }}
                />
            </PicabilityPageShell>
        )
            }


            <UserProfileModal
                userName={
                    openProfileUserName
                }
                isDark={isDark}
                onClose={() =>
                    setOpenProfileUserName(
                        null
                    )
                }
                onStartStreak={
                    handleStartStreakFromProfile
                }
                onBlockSuccess={() => {
                    fetchStreaks();
                    setFriendsRefreshKey(current => current + 1);
                    void fetchPendingFriendRequestCount();
                }}
                onRemoveFriend={handleRemoveFriend}
                onFriendRequestSent={() => {
                    void fetchPendingFriendRequestCount();

                    setFriendsRefreshKey(
                        current =>
                            current + 1
                    );
                }}
            />

            <AppUpdatePrompt
                isDark={isDark}
            />
        </div >
    );
}
