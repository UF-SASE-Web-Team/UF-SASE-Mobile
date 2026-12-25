import { Alert, Linking, Platform, Share } from 'react-native';
import { openStoreRating, shareApp, storeListings } from '@/lib/appListing';

describe('lib/appListing', () => {
  const originalPlatform = Platform.OS;

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    Platform.OS = originalPlatform;
  });

  it('shares links to both stores', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await shareApp();
    const { message } = share.mock.calls[0][0] as { message: string };
    expect(message).toContain(storeListings.ios);
    expect(message).toContain(storeListings.android);
  });

  it('alerts when sharing fails', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('boom'));
    await expect(shareApp()).resolves.toBeUndefined();
    expect(Alert.alert).toHaveBeenCalled();
  });

  it('opens the Play Store app on Android, falling back to the web page', async () => {
    Platform.OS = 'android';
    const openURL = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValueOnce(new Error('no handler'))
      .mockResolvedValueOnce(true as any);
    await openStoreRating();
    expect(openURL.mock.calls.map(([url]) => url)).toEqual([
      'market://details?id=com.ufsase.app',
      storeListings.android,
    ]);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('opens the App Store review page on iOS and alerts when it cannot', async () => {
    Platform.OS = 'ios';
    const openURL = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('boom'));
    await openStoreRating();
    expect(openURL).toHaveBeenCalledWith(`${storeListings.ios}?action=write-review`);
    expect(Alert.alert).toHaveBeenCalled();
  });
});
