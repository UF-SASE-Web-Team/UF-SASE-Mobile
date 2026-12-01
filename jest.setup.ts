import '@testing-library/react-native';
import 'react-native-gesture-handler/jestSetup';
import React from 'react';

// Testing Library's waitFor/findBy turn React's act environment off while they poll,
// sometimes before the act() scope opened by render() has finished draining. React
// then logs this for each state update in that gap. It's harmless and drowns out real
// errors, so it's the one message filtered here; everything else still prints.
const consoleError = console.error;
console.error = (...args: unknown[]) => {
  if (
    typeof args[0] === 'string' &&
    args[0].includes('The current testing environment is not configured to support act(')
  ) {
    return;
  }
  consoleError(...args);
};

process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://mock.supabase.co';
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'mock-anon-key';

// Mock expo-router
jest.mock('expo-router', () => ({
  useRouter: jest.fn(() => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  })),
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: jest.fn(() => ({ dispatch: jest.fn() })),
  useSegments: jest.fn(() => []),
  usePathname: jest.fn(() => ''),
  // Runs once on mount, like a screen coming into focus.
  useFocusEffect: jest.fn((effect: () => void | (() => void)) => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    require('react').useEffect(effect, []);
  }),
  ThemeProvider: ({ children }: { children?: React.ReactNode }) => children ?? null,
  DarkTheme: {
    dark: true,
    colors: {
      primary: '#0A84FF',
      background: '#000000',
      card: '#121212',
      text: '#FFFFFF',
      border: '#272729',
      notification: '#FF453A',
    },
  },
  DefaultTheme: {
    dark: false,
    colors: {
      primary: '#007AFF',
      background: '#FFFFFF',
      card: '#FFFFFF',
      text: '#1C1C1E',
      border: '#D8D8D8',
      notification: '#FF3B30',
    },
  },
  Stack: Object.assign(
    jest.fn(({ children }: { children?: React.ReactNode }) => children ?? null),
    { Screen: jest.fn(() => null) },
  ),
  Tabs: Object.assign(
    jest.fn(({ children }: { children?: React.ReactNode }) => children ?? null),
    { Screen: jest.fn(() => null) },
  ),
  Link: jest.fn(({ children, ...props }: any) => children ?? null),
}));

// Mock posthog-react-native
jest.mock('posthog-react-native', () => {
  const mockPostHogInstance = {
    capture: jest.fn(),
    identify: jest.fn(),
    reset: jest.fn(),
    screen: jest.fn(),
  };
  const MockPostHog = jest.fn().mockImplementation(() => mockPostHogInstance);
  return {
    __esModule: true,
    default: MockPostHog,
    PostHog: MockPostHog,
    PostHogProvider: ({ children }: { children?: React.ReactNode }) => children ?? null,
    usePostHog: () => mockPostHogInstance,
  };
});

// Mock expo-router/unstable-native-tabs
const createTriggerSubcomponent = (name: string) => {
  const comp = jest.fn(() => null);
  Object.assign(comp, { displayName: name });
  return comp;
};

const MockTrigger = Object.assign(
  jest.fn(({ children }: { children?: React.ReactNode }) => children ?? null),
  {
    Label: createTriggerSubcomponent('NativeTabs.Trigger.Label'),
    Icon: createTriggerSubcomponent('NativeTabs.Trigger.Icon'),
    Badge: createTriggerSubcomponent('NativeTabs.Trigger.Badge'),
    VectorIcon: createTriggerSubcomponent('NativeTabs.Trigger.VectorIcon'),
  },
);

const MockNativeTabs = Object.assign(
  jest.fn(({ children }: { children?: React.ReactNode }) => children ?? null),
  {
    Trigger: MockTrigger,
    BottomAccessory: jest.fn(() => null),
  },
);

jest.mock('expo-router/unstable-native-tabs', () => ({
  NativeTabs: MockNativeTabs,
  NativeTabTrigger: MockTrigger,
}));

// Mock expo-secure-store
jest.mock('expo-secure-store', () => {
  const store: Record<string, string> = {};
  return {
    getItemAsync: jest.fn(async (key: string) => store[key] ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store[key] = value;
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      delete store[key];
    }),
  };
});

// Mock expo-clipboard
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
  getStringAsync: jest.fn().mockResolvedValue(''),
  hasStringAsync: jest.fn().mockResolvedValue(false),
}));

// Mock supabase client
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      setSession: jest.fn().mockResolvedValue({ error: null }),
      signUp: jest.fn(),
      verifyOtp: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      resend: jest.fn(),
      updateUser: jest.fn(),
      signOut: jest.fn().mockResolvedValue({ error: null }),
      getUser: jest.fn().mockResolvedValue({ data: { user: null }, error: null }),
      onAuthStateChange: jest.fn(() => ({
        data: { subscription: { unsubscribe: jest.fn() } },
      })),
    },
    rpc: jest.fn(),
    functions: { invoke: jest.fn() },
  },
}));

// Mock AuthContext
jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(() => ({
    session: null,
    user: null,
    isLoading: false,
    isRecovering: false,
    setIsRecovering: jest.fn(),
    signOut: jest.fn().mockResolvedValue(undefined),
  })),
  AuthProvider: ({ children }: { children?: React.ReactNode }) => children ?? null,
}));

// Mock expo-camera
jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    CameraView: jest.fn(({ children, onBarcodeScanned, testID, ...props }: any) =>
      React.createElement(View, { testID: testID || 'camera-view', ...props }, children),
    ),
    useCameraPermissions: jest.fn(() => [
      { granted: true, canAskAgain: true, status: 'granted' },
      jest.fn().mockResolvedValue({ granted: true }),
    ]),
  };
});

// Mock @react-native-masked-view/masked-view
jest.mock('@react-native-masked-view/masked-view', () => {
  const React = require('react');
  const { View } = require('react-native');
  return jest.fn(({ maskElement, children, ...props }: any) =>
    React.createElement(View, props, maskElement),
  );
});

// Mock expo-audio. Every player is listed on `__players` so tests can check
// what was played.
jest.mock('expo-audio', () => {
  const React = require('react');
  const players: { source: unknown; play: jest.Mock; seekTo: jest.Mock; pause: jest.Mock }[] = [];
  return {
    __players: players,
    useAudioPlayer: jest.fn((source: unknown) =>
      React.useMemo(() => {
        const player = {
          source,
          play: jest.fn(),
          pause: jest.fn(),
          seekTo: jest.fn().mockResolvedValue(undefined),
        };
        players.push(player);
        return player;
      }, [source]),
    ),
    createAudioPlayer: jest.fn((source: unknown) => {
      const player = {
        source,
        play: jest.fn(),
        pause: jest.fn(),
        remove: jest.fn(),
        seekTo: jest.fn().mockResolvedValue(undefined),
      };
      players.push(player);
      return player;
    }),
    setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  };
});

// Capturing a view and the native share sheet need native code.
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn().mockResolvedValue('file:///tmp/wrapped.jpg'),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));

// Reanimated and its worklets runtime need native code; use their official mocks.
// useReducedMotion is missing from the Reanimated mock, so it is added here.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
// Reanimated 4.7's native initializer registers a CSS event handler that its JS
// fallback (used under Jest) throws on, so load the web initializer instead.
jest.mock('react-native-reanimated/src/initializers', () =>
  jest.requireActual('react-native-reanimated/src/initializers.ts'),
);
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  return { ...mock, useReducedMotion: () => false };
});
