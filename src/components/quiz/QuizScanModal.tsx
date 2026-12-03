import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { Text } from '@/components/ui/Text';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { type Colors, borderWidth, iconSize, radius, space } from '@/theme';

/** The six-digit join code inside the projector's QR link, or a bare code. */
export function quizCodeFromScan(data: string): string | null {
  const match = /(?:[?&]code=|^)([0-9]{6})(?:$|&)/.exec(data.trim());
  return match ? match[1] : null;
}

interface QuizScanModalProps {
  visible: boolean;
  onClose: () => void;
  /** Called once with the code from the projector's QR. */
  onCode: (code: string) => void;
}

/** Full-screen camera for scanning the QR code on the projector. */
export function QuizScanModal({ visible, onClose, onCode }: QuizScanModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [permission, requestPermission] = useCameraPermissions();
  const scannedRef = useRef(false);

  useEffect(() => {
    if (visible) scannedRef.current = false;
  }, [visible]);

  const handleScan = ({ data }: { data: string }) => {
    if (scannedRef.current) return;
    const code = quizCodeFromScan(data);
    if (!code) return;
    scannedRef.current = true;
    onCode(code);
  };

  const onStage = colors.content.onSaseBlue.secondary;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text variant="bodyStrong" color={onStage} accessibilityRole="header" style={styles.flex}>
            Scan the code on the screen
          </Text>
          <CloseButton variant="onMedia" onPress={onClose} accessibilityLabel="Close scanner" />
        </View>
        <View style={styles.viewport}>
          {permission === null ? (
            <ActivityIndicator color={onStage} />
          ) : !permission.granted ? (
            <View style={styles.permission}>
              <Ionicons name="camera-outline" size={iconSize.lg} color={onStage} />
              <Text variant="body" color={onStage} style={styles.centered}>
                Allow the camera to scan the QR code.
              </Text>
              <Button onPress={requestPermission}>Enable camera</Button>
            </View>
          ) : (
            <>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={handleScan}
                testID="quiz-scan-camera"
              />
              <View style={styles.reticle} pointerEvents="none" />
            </>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.surface.saseBlue.secondary,
    },
    flex: {
      flex: 1,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space['300'],
      paddingHorizontal: space['400'],
      paddingVertical: space['200'],
    },
    viewport: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      margin: space['300'],
      overflow: 'hidden',
      borderRadius: radius.lg,
      backgroundColor: colors.surface.media.backdrop,
    },
    permission: {
      alignItems: 'center',
      gap: space['400'],
      padding: space['600'],
    },
    centered: {
      textAlign: 'center',
    },
    reticle: {
      width: '70%',
      aspectRatio: 1,
      borderRadius: radius.md,
      borderWidth: borderWidth.lg,
      borderColor: colors.surface.media.light,
    },
  });
