import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Image, Pressable, FlatList, useWindowDimensions, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation, FadeIn, FadeOut, SharedValue, interpolate, useAnimatedScrollHandler, useAnimatedStyle,
  useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { GalleryPhoto } from '../storage/photos';
import { useFontScale } from '../storage/settings';
import { formatDate, formatTime } from '../utils/format';
import { LabeledIconButton } from './ui';
import { EvidenceDetails } from './EvidenceDetails';
import { ZoomableImage } from './ZoomableImage';

interface Props {
  photos: GalleryPhoto[];
  initialIndex: number;
  onClose: () => void;
  onShare: (p: GalleryPhoto) => void;
  onSave: (p: GalleryPhoto) => void;
  saving: boolean;
  onDelete: (p: GalleryPhoto) => void;
  /** Lets the gallery ask the viewer to handle Android Back (closes the details panel first) */
  backHandler?: React.MutableRefObject<(() => boolean) | null>;
}

const THUMB = 52;
const DISMISS_DISTANCE = 140;

export function PhotoViewer({ photos, initialIndex, onClose, onShare, onSave, saving, onDelete, backHandler }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const fs = useFontScale();
  const [index, setIndex] = useState(initialIndex);
  const [chrome, setChrome] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const [details, setDetails] = useState(false);
  if (backHandler) {
    backHandler.current = () => {
      if (details) {
        setDetails(false);
        return true;
      }
      return false;
    };
  }
  const listRef = useRef<FlatList<GalleryPhoto>>(null);
  const thumbsRef = useRef<FlatList<GalleryPhoto>>(null);

  const scrollX = useSharedValue(initialIndex * W);
  const dragY = useSharedValue(0);

  // Keep index valid after deletions
  useEffect(() => {
    if (photos.length === 0) onClose();
    else if (index > photos.length - 1) setIndex(photos.length - 1);
  }, [photos.length, index, onClose]);

  useEffect(() => {
    if (photos.length > 0) thumbsRef.current?.scrollToIndex({ index: Math.min(index, photos.length - 1), animated: true, viewPosition: 0.5 });
  }, [index, photos.length]);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  const goTo = useCallback((i: number) => {
    listRef.current?.scrollToIndex({ index: i, animated: true });
    setIndex(i);
    setZoomed(false);
    Haptics.selectionAsync();
  }, []);

  // ── Swipe up / down to close ───────────────────────────────────────────────
  const pan = Gesture.Pan()
    .enabled(!zoomed)
    .maxPointers(1)
    .activeOffsetY([-14, 14])
    .failOffsetX([-14, 14])
    .onUpdate((e) => {
      dragY.value = e.translationY;
    })
    .onEnd((e) => {
      if (Math.abs(e.translationY) > DISMISS_DISTANCE || Math.abs(e.velocityY) > 1000) {
        const dir = e.translationY >= 0 ? 1 : -1;
        dragY.value = withTiming(dir * H, { duration: 180 }, () => scheduleOnRN(onClose));
      } else {
        dragY.value = withSpring(0, { damping: 18, stiffness: 180 });
      }
    });

  const containerStyle = useAnimatedStyle(() => {
    const p = Math.min(Math.abs(dragY.value) / H, 1);
    return { transform: [{ translateY: dragY.value }, { scale: 1 - p * 0.25 }] };
  });
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(dragY.value), [0, H * 0.5], [1, 0], Extrapolation.CLAMP),
  }));
  const chromeDragStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(dragY.value), [0, 80], [1, 0], Extrapolation.CLAMP),
  }));

  const current = photos[Math.min(index, photos.length - 1)];
  if (!current) return null;
  const r = current.record;

  return (
    <View style={StyleSheet.absoluteFill}>
      <StatusBar hidden={!chrome} barStyle="light-content" />
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />

      <GestureDetector gesture={pan}>
        <Animated.View style={[StyleSheet.absoluteFill, containerStyle]}>
          <Animated.FlatList
            ref={listRef as any}
            data={photos}
            keyExtractor={(p: GalleryPhoto) => p.uri}
            horizontal
            pagingEnabled
            scrollEnabled={!zoomed}
            extraData={index}
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={initialIndex}
            getItemLayout={(_: unknown, i: number) => ({ length: W, offset: W * i, index: i })}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onMomentumScrollEnd={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / W);
              if (i !== index) {
                setIndex(i);
                setZoomed(false);
                Haptics.selectionAsync();
              }
            }}
            windowSize={3}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            renderItem={({ item, index: i }: { item: GalleryPhoto; index: number }) => (
              <Page
                uri={item.uri}
                index={i}
                active={i === index}
                scrollX={scrollX}
                width={W}
                height={H}
                onTap={() => setChrome((c) => !c)}
                onZoomChange={(z) => i === index && setZoomed(z)}
              />
            )}
          />
        </Animated.View>
      </GestureDetector>

      {chrome && (
        <>
          {/* Top bar */}
          <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={[styles.top, { paddingTop: insets.top + 8 }, chromeDragStyle]}>
            <Pressable onPress={onClose} style={styles.roundBtn} hitSlop={8} accessibilityLabel="Close photo">
              <Ionicons name="chevron-down" size={26} color="#FFF" />
            </Pressable>
            <View style={{ alignItems: 'center', flex: 1 }}>
              <Text style={[styles.topTitle, { fontSize: fs(16) }]}>{formatDate(current.date)}</Text>
              <Text style={[styles.topSub, { fontSize: fs(12.5) }]}>
                {formatTime(current.date)} · {index + 1} of {photos.length}
              </Text>
            </View>
            {(() => {
              const manual = r?.source === 'manual';
              const color = r && !manual ? '#3DDC84' : '#FFB020';
              return (
                <View style={[styles.badge, { backgroundColor: r && !manual ? 'rgba(61,220,132,0.18)' : 'rgba(255,176,32,0.18)' }]}>
                  <Ionicons name={!r ? 'help-circle' : manual ? 'create' : 'shield-checkmark'} size={14} color={color} />
                  <Text style={[styles.badgeText, { color, fontSize: fs(11) }]}>{!r ? 'Legacy' : manual ? 'Manual' : r.evidenceId}</Text>
                </View>
              );
            })()}
          </Animated.View>

          {/* Bottom: summary, thumbnails, actions */}
          <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={[styles.bottom, { paddingBottom: insets.bottom + 12 }, chromeDragStyle]}>
            {r?.address ? (
              <View style={styles.summary}>
                <Ionicons name="location" size={fs(15)} color="#4C9AFF" />
                <Text style={[styles.summaryText, { fontSize: fs(13.5) }]} numberOfLines={2}>{r.address}</Text>
              </View>
            ) : null}

            {photos.length > 1 && (
              <FlatList
                ref={thumbsRef}
                data={photos}
                horizontal
                keyExtractor={(p) => p.uri}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: W / 2 - THUMB / 2, gap: 6 }}
                getItemLayout={(_, i) => ({ length: THUMB + 6, offset: (THUMB + 6) * i, index: i })}
                onScrollToIndexFailed={() => undefined}
                renderItem={({ item, index: i }) => (
                  <Pressable onPress={() => goTo(i)} accessibilityLabel={`Photo ${i + 1}`}>
                    <Image source={{ uri: item.uri }} style={[styles.thumb, i === index && styles.thumbActive]} />
                  </Pressable>
                )}
                style={{ marginBottom: 12, flexGrow: 0 }}
              />
            )}

            <View style={styles.actions}>
              <LabeledIconButton icon="information-circle-outline" label="Details" onPress={() => setDetails(true)} bg="rgba(255,255,255,0.14)" />
              <LabeledIconButton icon="share-social-outline" label="Share" onPress={() => onShare(current)} bg="rgba(255,255,255,0.14)" />
              <LabeledIconButton icon="download-outline" label={saving ? 'Saving…' : 'Save'} onPress={() => onSave(current)} disabled={saving} bg="rgba(255,255,255,0.14)" />
              <LabeledIconButton icon="trash-outline" label="Delete" onPress={() => onDelete(current)} bg="rgba(255,59,48,0.25)" tint="#FF8A80" />
            </View>
          </Animated.View>

          {index > 0 && (
            <Pressable onPress={() => goTo(index - 1)} style={[styles.navArrow, { left: 10, top: H / 2 - 24 }]} accessibilityLabel="Previous photo">
              <Ionicons name="chevron-back" size={26} color="#FFF" />
            </Pressable>
          )}
          {index < photos.length - 1 && (
            <Pressable onPress={() => goTo(index + 1)} style={[styles.navArrow, { right: 10, top: H / 2 - 24 }]} accessibilityLabel="Next photo">
              <Ionicons name="chevron-forward" size={26} color="#FFF" />
            </Pressable>
          )}
        </>
      )}

      {details && <EvidenceDetails photo={current} onClose={() => setDetails(false)} bottomInset={insets.bottom} />}
    </View>
  );
}

// ─── Page with depth effect while swiping ─────────────────────────────────────

function Page({ uri, index, active, scrollX, width, height, onTap, onZoomChange }: {
  uri: string; index: number; active: boolean; scrollX: SharedValue<number>; width: number; height: number;
  onTap: () => void; onZoomChange: (zoomed: boolean) => void;
}) {
  const style = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      opacity: interpolate(scrollX.value, input, [0.35, 1, 0.35], Extrapolation.CLAMP),
      transform: [
        { perspective: 1200 },
        { scale: interpolate(scrollX.value, input, [0.82, 1, 0.82], Extrapolation.CLAMP) },
        { rotateY: `${interpolate(scrollX.value, input, [14, 0, -14], Extrapolation.CLAMP)}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[{ width, height, overflow: 'hidden' }, style]}>
      <ZoomableImage uri={uri} width={width} height={height} active={active} onTap={onTap} onZoomChange={onZoomChange} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: '#000' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 12, backgroundColor: 'rgba(0,0,0,0.45)' },
  roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  topTitle: { color: '#FFF', fontWeight: '700' },
  topSub: { color: 'rgba(255,255,255,0.75)', marginTop: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 14 },
  badgeText: { fontWeight: '700' },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingTop: 12, backgroundColor: 'rgba(0,0,0,0.5)' },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, marginBottom: 12 },
  summaryText: { color: '#FFF', flex: 1, fontWeight: '500' },
  thumb: { width: THUMB, height: THUMB, borderRadius: 10, opacity: 0.6 },
  thumbActive: { opacity: 1, borderWidth: 2.5, borderColor: '#FFF' },
  actions: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 8 },
  navArrow: { position: 'absolute', width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
});
