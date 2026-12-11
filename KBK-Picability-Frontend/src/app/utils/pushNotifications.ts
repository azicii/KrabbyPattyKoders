import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

const BASE_URL = 'https://kbk-picability-backend.onrender.com';

function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }

    return outputArray;
}

// PICABILITY_NATIVE_PUSH_FRONTEND_V1

export function isNativeIOSPush() {
    return Capacitor.isNativePlatform() &&
        Capacitor.getPlatform() === 'ios';
}

function isNativeAndroidPush() {
    return Capacitor.isNativePlatform() &&
        Capacitor.getPlatform() === 'android' &&
        Capacitor.isPluginAvailable('PushNotifications');
}

function isNativePush() {
    return isNativeIOSPush() || isNativeAndroidPush();
}

let nativeRegistrationInProgress: Promise<string> | null = null;

async function registerNativeDevice(): Promise<string> {
    if (nativeRegistrationInProgress) {
        return nativeRegistrationInProgress;
    }

    const operation = async (): Promise<string> => {
        let registrationListener:
            Awaited<ReturnType<typeof PushNotifications.addListener>> | undefined;

        let errorListener:
            Awaited<ReturnType<typeof PushNotifications.addListener>> | undefined;

        let timer: ReturnType<typeof setTimeout> | undefined;

        let resolveToken!: (value: string) => void;
        let rejectToken!: (reason: Error) => void;

        const tokenPromise = new Promise<string>((resolve, reject) => {
            resolveToken = resolve;
            rejectToken = reject;
        });

        // Avoid an unhandled rejection while listeners are being attached.
        void tokenPromise.catch(() => {});

        try {
            registrationListener =
                await PushNotifications.addListener(
                    'registration',
                    event => resolveToken(event.value)
                );

            errorListener =
                await PushNotifications.addListener(
                    'registrationError',
                    () => rejectToken(
                        new Error('Native notification registration failed.')
                    )
                );

            timer = setTimeout(
                () => rejectToken(
                    new Error('Native notification registration timed out.')
                ),
                20000
            );

            await PushNotifications.register();

            return await tokenPromise;
        } finally {
            if (timer) clearTimeout(timer);

            await Promise.allSettled([
                registrationListener?.remove(),
                errorListener?.remove()
            ]);
        }
    };

    nativeRegistrationInProgress = operation();

    try {
        return await nativeRegistrationInProgress;
    } finally {
        nativeRegistrationInProgress = null;
    }
}

async function enableNativePushNotifications(token: string) {
    let permission = await PushNotifications.checkPermissions();

    if (
        permission.receive === 'prompt' ||
        permission.receive === 'prompt-with-rationale'
    ) {
        permission = await PushNotifications.requestPermissions();
    }

    if (permission.receive !== 'granted') {
        throw new Error(
            'Notifications are disabled. Allow Picability notifications in your device settings.'
        );
    }

    const deviceToken = await registerNativeDevice();
    const android = isNativeAndroidPush();

    const endpoint = android
        ? `fcm:${deviceToken}`
        : `apns:production:${deviceToken.toLowerCase()}`;

    const registrationRoute = android ? 'android' : 'native';

    if (!android) {
        localStorage.setItem(
            'picabilityNativePushEndpoint',
            endpoint
        );
    }

    const response = await fetch(
        `${BASE_URL}/api/PushSubscriptions/${registrationRoute}`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                deviceToken,
                sandbox: false
            })
        }
    );

    if (!response.ok) {
        if (android) {
            await PushNotifications.unregister().catch(() => {});
        }

        throw new Error(
            android
                ? 'Failed to save Android notification registration.'
                : 'Failed to save iPhone notification registration.'
        );
    }

    if (android) {
        localStorage.setItem(
            'picabilityNativePushEndpoint',
            endpoint
        );
    }
}

async function disablePushNotificationsCore(token: string) {
    const response = await fetch(
        `${BASE_URL}/api/PushSubscriptions/mine`,
        {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    );

    if (!response.ok) {
        throw new Error('Failed to disable notifications.');
    }

    if (isNativePush()) {
        await PushNotifications.unregister().catch(() => {});
    } else if ('serviceWorker' in navigator) {
        const registration =
            await navigator.serviceWorker.getRegistration();

        const subscription =
            await registration?.pushManager.getSubscription();

        await subscription?.unsubscribe().catch(() => {});
    }
}

export async function getPushPermissionStatus():
    Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {

    if (isNativePush()) {
        const permission = await PushNotifications.checkPermissions();

        if (permission.receive === 'granted') return 'granted';
        if (permission.receive === 'denied') return 'denied';

        return 'prompt';
    }

    if (!canUsePushNotifications()) return 'unsupported';

    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';

    return 'prompt';
}

export function canUsePushNotifications() {
    if (isNativePush()) return true;
    return (
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window
    );
}

async function enablePushNotificationsCore(token: string) {
    if (isNativePush()) {
        await enableNativePushNotifications(token);
        return;
    }
    if (!canUsePushNotifications()) {
        throw new Error("Push notifications are not supported on this device.");
    }

    const permission = await Notification.requestPermission();

    if (permission !== 'granted') {
        throw new Error("Notification permission was not granted.");
    }

    const registration = await navigator.serviceWorker.ready;

    const existingSubscription = await registration.pushManager.getSubscription();
    const subscription = existingSubscription ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(import.meta.env.VITE_VAPID_PUBLIC_KEY)
    });

    const response = await fetch(`${BASE_URL}/api/PushSubscriptions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(subscription)
    });

    if (!response.ok) {
        throw new Error("Failed to save push subscription.");
    }
}

// PICABILITY_LOGOUT_PUSH_CLEANUP_V1
async function cleanupPushOnLogoutCore(token: string) {
    if (isNativeAndroidPush()) {
        const endpoint = localStorage.getItem(
            'picabilityNativePushEndpoint'
        );

        try {
            if (endpoint) {
                const response = await fetch(
                    `${BASE_URL}/api/PushSubscriptions/remove-device`,
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${token}`
                        },
                        body: JSON.stringify({ endpoint }),
                        signal: AbortSignal.timeout(10000)
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        'Could not remove Android device registration.'
                    );
                }
            }
        } finally {
            await PushNotifications.unregister();
            localStorage.removeItem(
                'picabilityNativePushEndpoint'
            );
        }

        return;
    }

    let endpoint: string | null = null;

    if (isNativePush()) {
        endpoint = localStorage.getItem(
            'picabilityNativePushEndpoint'
        );
    } else if ('serviceWorker' in navigator) {
        const registration =
            await navigator.serviceWorker.getRegistration();

        const subscription =
            await registration?.pushManager.getSubscription();

        endpoint = subscription?.endpoint ?? null;
    }

    if (endpoint) {
        const response = await fetch(
            `${BASE_URL}/api/PushSubscriptions/remove-device`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ endpoint }),
                signal: AbortSignal.timeout(10000)
            }
        );

        if (!response.ok) {
            throw new Error(
                'Could not remove this device registration.'
            );
        }
    }

    if (isNativePush()) {
        await PushNotifications.unregister();
        localStorage.removeItem(
            'picabilityNativePushEndpoint'
        );
    } else if ('serviceWorker' in navigator) {
        const registration =
            await navigator.serviceWorker.getRegistration();

        const subscription =
            await registration?.pushManager.getSubscription();

        await subscription?.unsubscribe();
    }
}

// PICABILITY_ANDROID_REFRESH_V1

const androidEndpointKey = 'picabilityNativePushEndpoint';

let androidPushQueue: Promise<unknown> = Promise.resolve();

function queueAndroidPush<T>(
    operation: () => Promise<T>
): Promise<T> {
    const result = androidPushQueue.then(operation, operation);

    androidPushQueue = result.then(
        () => undefined,
        () => undefined
    );

    return result;
}

export async function enablePushNotifications(token: string) {
    if (isNativeAndroidPush()) {
        return queueAndroidPush(
            () => enablePushNotificationsCore(token)
        );
    }

    return enablePushNotificationsCore(token);
}

export async function disablePushNotifications(token: string) {
    if (isNativeAndroidPush()) {
        return queueAndroidPush(async () => {
            await disablePushNotificationsCore(token);
            localStorage.removeItem(androidEndpointKey);
        });
    }

    return disablePushNotificationsCore(token);
}

export async function cleanupPushOnLogout(token: string) {
    if (isNativeAndroidPush()) {
        return queueAndroidPush(async () => {
            try {
                await cleanupPushOnLogoutCore(token);
            } finally {
                localStorage.removeItem(androidEndpointKey);
            }
        });
    }

    return cleanupPushOnLogoutCore(token);
}

export function watchAndroidPushRegistration(token: string) {
    if (!isNativeAndroidPush() || !token) {
        return () => {};
    }

    let stopped = false;
    let lastAttempt = 0;

    const refresh = () => {
        if (
            stopped ||
            document.visibilityState !== 'visible' ||
            Date.now() - lastAttempt < 60000
        ) return;

        lastAttempt = Date.now();

        void queueAndroidPush(async () => {
            if (stopped) return;

            const previousEndpoint =
                localStorage.getItem(androidEndpointKey);

            if (!previousEndpoint?.startsWith('fcm:')) return;

            const permission =
                await PushNotifications.checkPermissions();

            if (permission.receive !== 'granted') return;

            const deviceToken = await registerNativeDevice();

            if (
                stopped ||
                localStorage.getItem(androidEndpointKey) !==
                    previousEndpoint
            ) return;

            const response = await fetch(
                `${BASE_URL}/api/PushSubscriptions/android-refresh`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        previousEndpoint,
                        deviceToken
                    }),
                    signal: AbortSignal.timeout(20000)
                }
            );

            if (response.status === 409) {
                console.info(
                    'Android notification registration unavailable.'
                );
                return;
            }

            if (!response.ok) {
                throw new Error(
                    'Android notification refresh failed.'
                );
            }

            localStorage.setItem(
                androidEndpointKey,
                `fcm:${deviceToken}`
            );

            console.info(
                'Android notification registration refreshed.'
            );
        }).catch(() => {
            console.warn(
                'Android notification refresh will retry later.'
            );
        });
    };

    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);

    const timer = window.setInterval(refresh, 30 * 60 * 1000);

    refresh();

    return () => {
        stopped = true;
        window.clearInterval(timer);
        document.removeEventListener('visibilitychange', refresh);
        window.removeEventListener('focus', refresh);
    };
}
