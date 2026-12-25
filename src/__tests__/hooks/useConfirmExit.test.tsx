import { Alert, BackHandler, Platform } from 'react-native';
import { renderHook } from '@testing-library/react-native';
import { useConfirmExit } from '@/hooks/useConfirmExit';

describe('useConfirmExit', () => {
  const originalPlatform = Platform.OS;
  const remove = jest.fn();
  let addListener: jest.SpyInstance;
  let exitApp: jest.SpyInstance;
  let alert: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    addListener = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    exitApp = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    Platform.OS = originalPlatform;
  });

  it('only exits after the user confirms', async () => {
    Platform.OS = 'android';
    await renderHook(() => useConfirmExit());

    const onBack = addListener.mock.calls[0][1] as () => boolean;
    expect(onBack()).toBe(true);
    expect(exitApp).not.toHaveBeenCalled();

    const buttons = alert.mock.calls[0][2] as { style?: string; onPress?: () => void }[];
    buttons.find((button) => button.style === 'cancel')?.onPress?.();
    expect(exitApp).not.toHaveBeenCalled();
    buttons.find((button) => button.style !== 'cancel')?.onPress?.();
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  it('stops listening when the screen goes away', async () => {
    Platform.OS = 'android';
    const { unmount } = await renderHook(() => useConfirmExit());
    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('does nothing on iOS', async () => {
    Platform.OS = 'ios';
    await renderHook(() => useConfirmExit());
    expect(addListener).not.toHaveBeenCalled();
  });
});
