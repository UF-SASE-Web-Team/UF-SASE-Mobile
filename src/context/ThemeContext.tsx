import React, {
  createContext,
  useContext,
  useState,
  useMemo,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import {
  useColorScheme,
  StyleSheet,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { darkColors, lightColors, type Colors } from '@/theme/colors';

export type ThemeMode = 'system' | 'light' | 'dark';

const THEME_STORAGE_KEY = 'theme_mode';

async function getStoredTheme(): Promise<ThemeMode | null> {
  try {
    const val = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
    if (val === 'system' || val === 'light' || val === 'dark') {
      return val;
    }
  } catch (error) {
    console.warn('Failed to load theme preference from storage:', error);
  }
  return null;
}

async function setStoredTheme(mode: ThemeMode): Promise<void> {
  try {
    await SecureStore.setItemAsync(THEME_STORAGE_KEY, mode);
  } catch (error) {
    console.warn('Failed to save theme preference to storage:', error);
  }
}

interface ThemeContextType {
  colors: Colors;
  mode: ThemeMode;
  isDark: boolean;
  keyboardAppearance: 'dark' | 'light';
  isLoaded: boolean;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: ReactNode;
  initialMode?: ThemeMode;
}

// provides active theme colors, current mode, and setmode handler across the app
export function ThemeProvider({ children, initialMode = 'system' }: ThemeProviderProps) {
  const systemColorScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;
    getStoredTheme()
      .then((stored) => {
        if (isMounted) {
          if (stored) {
            setModeState(stored);
          }
          setIsLoaded(true);
        }
      })
      .catch(() => {
        if (isMounted) {
          setIsLoaded(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const setMode = useCallback((newMode: ThemeMode) => {
    setModeState(newMode);
    void setStoredTheme(newMode);
  }, []);

  const isDark = useMemo(() => {
    if (mode === 'system') {
      return systemColorScheme === 'dark';
    }
    return mode === 'dark';
  }, [mode, systemColorScheme]);

  const colors = isDark ? darkColors : lightColors;
  const keyboardAppearance: 'dark' | 'light' = isDark ? 'dark' : 'light';

  const value = useMemo(
    () => ({
      colors,
      mode,
      isDark,
      keyboardAppearance,
      isLoaded,
      setMode,
    }),
    [colors, mode, isDark, keyboardAppearance, isLoaded, setMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

const defaultThemeContext: ThemeContextType = {
  colors: lightColors,
  mode: 'system',
  isDark: false,
  keyboardAppearance: 'light',
  isLoaded: true,
  setMode: () => {},
};

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  return context ?? defaultThemeContext;
}

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Hook to create memoized StyleSheets using the current colors.
 * Define `stylesFn` returning the StyleSheet at module level so it stays referentially stable.
 */
export function useThemedStyles<T extends NamedStyles<T> | NamedStyles<any>>(
  stylesFn: (colors: Colors) => T,
): T {
  const { colors } = useTheme();
  return useMemo(() => StyleSheet.create(stylesFn(colors)), [colors, stylesFn]);
}
