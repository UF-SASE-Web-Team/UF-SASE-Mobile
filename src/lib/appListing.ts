import { Alert, Linking, Platform, Share } from 'react-native';
import { posthog } from '@/lib/posthog';

/** The app's public store pages. */
export const storeListings = {
  ios: 'https://apps.apple.com/app/id6816337504',
  android: 'https://play.google.com/store/apps/details?id=com.ufsase.app',
} as const;

const shareMessage = [
  'Check out the UF SASE app! See upcoming events, RSVP, check in for points and explore programs.',
  `iPhone: ${storeListings.ios}`,
  `Android: ${storeListings.android}`,
].join('\n\n');

/** Opens the system share sheet with an invite to download the app. */
export async function shareApp(): Promise<void> {
  try {
    const { action } = await Share.share({ message: shareMessage });
    if (action === Share.sharedAction) posthog?.capture('app_shared');
  } catch {
    Alert.alert('Could not share the app', 'Please try again.');
  }
}

/**
 * Opens the store page so the user can leave a rating. A button must not use
 * the native review prompt (`lib/storeReview`): the OS limits how often that
 * shows, so a tap could do nothing.
 */
export async function openStoreRating(): Promise<void> {
  posthog?.capture('rate_app_pressed');

  const isIos = Platform.OS === 'ios';
  const webUrl = isIos ? `${storeListings.ios}?action=write-review` : storeListings.android;

  try {
    if (isIos) {
      await Linking.openURL(webUrl);
    } else {
      // Phones without the Play Store reject market:// links; use the web page there.
      await Linking.openURL('market://details?id=com.ufsase.app').catch(() =>
        Linking.openURL(webUrl),
      );
    }
  } catch {
    Alert.alert('Could not open the store', `Please visit ${webUrl} in your browser.`);
  }
}
