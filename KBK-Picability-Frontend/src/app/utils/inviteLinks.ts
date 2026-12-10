import { Capacitor } from '@capacitor/core';

const WEBSITE_URL = 'https://picability.vercel.app';

const STORE_URLS: Partial<Record<string, string>> = {
    ios: 'https://apps.apple.com/us/app/picability/id6825587739',

    // Enable Android after Picability is published on Google Play.
    // android: 'https://play.google.com/store/apps/details?id=com.picability.app',
};

export function getInviteUrl(
    platform: string = Capacitor.getPlatform()
): string {
    return STORE_URLS[platform] ?? WEBSITE_URL;
}
