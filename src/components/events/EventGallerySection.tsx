import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CloseButton } from '@/components/ui/CloseButton';
import { Text } from '@/components/ui/Text';
import { useThemedStyles } from '@/context/ThemeContext';
import { getEventPhotos } from '@/services/events';
import { type Colors, radius, space } from '@/theme';
import type { EventPhoto } from '@/types/events';

const THUMBNAIL_SIZE = space['1200'] * 3;

export interface EventGallerySectionProps {
  eventId: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * An event's photo gallery: a row of thumbnails that open a swipeable
 * full-screen viewer. Loads its own photos and renders nothing when the event
 * has none (or they can't be loaded), so the event screen never waits on it.
 */
export function EventGallerySection({ eventId, style }: EventGallerySectionProps) {
  const styles = useThemedStyles(createStyles);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [photos, setPhotos] = useState<EventPhoto[]>([]);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    getEventPhotos(eventId)
      .then((result) => {
        if (active) setPhotos(result);
      })
      .catch(() => {
        if (active) setPhotos([]);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  if (photos.length === 0) return null;

  return (
    <View style={style} testID="event-gallery">
      <Text variant="bodyStrong" accessibilityRole="header" style={styles.title}>
        Photos
      </Text>
      <FlatList
        horizontal
        data={photos}
        keyExtractor={(photo) => photo.id}
        showsHorizontalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        renderItem={({ item, index }) => (
          <Pressable
            onPress={() => setOpenIndex(index)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Photo ${index + 1} of ${photos.length}`}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Image
              source={{ uri: item.thumbUrl }}
              style={styles.thumbnail}
              contentFit="cover"
              cachePolicy="memory-disk"
              recyclingKey={item.id}
              transition={150}
            />
          </Pressable>
        )}
      />

      <Modal
        visible={openIndex !== null}
        animationType="fade"
        onRequestClose={() => setOpenIndex(null)}
        statusBarTranslucent
      >
        <View style={styles.viewer} testID="event-gallery-viewer">
          <FlatList
            horizontal
            pagingEnabled
            data={photos}
            keyExtractor={(photo) => photo.id}
            initialScrollIndex={openIndex ?? 0}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            showsHorizontalScrollIndicator={false}
            windowSize={3}
            renderItem={({ item, index }) => (
              <Image
                source={{ uri: item.url }}
                // The thumbnail is already on the phone; show it until the full photo arrives.
                placeholder={{ uri: item.thumbUrl }}
                placeholderContentFit="contain"
                cachePolicy="memory-disk"
                style={{ width, height }}
                contentFit="contain"
                accessibilityLabel={`Photo ${index + 1} of ${photos.length}`}
              />
            )}
          />
          <CloseButton
            variant="onMedia"
            onPress={() => setOpenIndex(null)}
            accessibilityLabel="Close photos"
            style={[styles.close, { top: insets.top + space['200'] }]}
          />
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    title: {
      color: colors.content.onBase.primary,
      marginBottom: space['300'],
    },
    gap: {
      width: space['200'],
    },
    thumbnail: {
      width: THUMBNAIL_SIZE,
      height: THUMBNAIL_SIZE,
      borderRadius: radius.md,
      backgroundColor: colors.surface.base.tertiary,
    },
    pressed: {
      opacity: 0.7,
    },
    viewer: {
      flex: 1,
      backgroundColor: colors.surface.media.backdrop,
    },
    close: {
      position: 'absolute',
      right: space['400'],
    },
  });
