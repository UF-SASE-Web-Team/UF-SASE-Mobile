import { useCallback } from 'react';
import { Alert, BackHandler, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';

/**
 * Asks before the Android Back button closes the app. Use it on the screen Back
 * would exit from; it only listens while that screen is focused, so Back still
 * works normally everywhere else.
 */
export function useConfirmExit() {
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;

      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        Alert.alert(
          'Exit app',
          'Do you want to exit the app?',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Exit', onPress: () => BackHandler.exitApp() },
          ],
          { cancelable: true },
        );
        return true;
      });
      return () => subscription.remove();
    }, []),
  );
}
