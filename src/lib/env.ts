import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

/**
 * Where UploadThing serves the app's images: https://<app id>.ufs.sh/f.
 * When unset, images are served from Supabase storage instead.
 */
export function getImagesBaseUrl(): string | null {
  const value = process.env.EXPO_PUBLIC_IMAGES_URL?.trim();
  return value ? value.replace(/\/+$/, '') : null;
}

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export function getSupabaseEnvironment() {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local and add the development values.',
    );
  }

  let resolvedUrl = supabaseUrl;
  if (Platform.OS === 'android') {
    resolvedUrl = resolvedUrl.replace('127.0.0.1', '10.0.2.2').replace('localhost', '10.0.2.2');
  }

  return {
    supabaseUrl: resolvedUrl,
    supabasePublishableKey,
  };
}
