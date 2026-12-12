import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, View, Text, StyleSheet, Image, Pressable, TextInput, Alert, ActivityIndicator, useWindowDimensions, Platform, Linking } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import Animated, { FadeIn, LinearTransition, ZoomIn, ZoomOut } from 'react-native-reanimated';
import { useMonetTheme } from '../theme/useMonetTheme';
import { useFontScale } from '../storage/settings';
import { GalleryPhoto, deletePhoto, ensureGalleryPermission, loadPhotos, matchesSearch, saveToPhoneGallery } from '../storage/photos';
import { formatDate } from '../utils/format';
import { PhotoViewer } from '../components/PhotoViewer';
import { PrimaryButton, useToast } from '../components/ui';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Called with the newest remaining photo (or null) after changes */
  onChanged: (latest: string | null) => void;
}

const COLUMNS = 3;
const GAP = 3;

export function GalleryScreen(props: Props) {
  const backHandler: BackHandlerRef = useRef(null);
  return (
    <Modal
      visible={props.visible}
      animationType="slide"
      // Android Back: step out one level (details → photo → grid) before leaving the gallery
      onRequestClose={() => {
        if (!backHandler.current?.()) props.onClose();
      }}
      statusBarTranslucent
    >
      {/* Modals render outside the app root, so gestures and insets need their own providers */}
      <SafeAreaProvider>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <GalleryContent {...props} backHandler={backHandler} />
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </Modal>
  );
}

/** Returns true when it handled Back itself. */
export type BackHandlerRef = React.MutableRefObject<(() => boolean) | null>;

function GalleryContent({ visible, onClose, onChanged, backHandler }: Props & { backHandler: BackHandlerRef }) {
  const t = useMonetTheme();
  const fs = useFontScale();
  const insets = useSafeAreaInsets();
  const [toast, showToast] = useToast(insets.top + 12);
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);
  const { width } = useWindowDimensions();
  const [photos, setPhotos] = useState<GalleryPhoto[] | null>(null);
  const [query, setQuery] = useState('');
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const selecting = selected.size > 0;
  const viewerBack = useRef<(() => boolean) | null>(null);

  backHandler.current = () => {
    if (viewerIndex !== null) {
      if (!viewerBack.current?.()) setViewerIndex(null);
      return true;
    }
    if (selecting) {
      setSelected(new Set());
      return true;
    }
    return false;
  };

  const tile = (width - GAP * (COLUMNS - 1)) / COLUMNS;

  const refresh = useCallback(async () => {
    const list = await loadPhotos();
    setPhotos(list);
    onChanged(list[0]?.uri ?? null);
    return list;
  }, [onChanged]);

  useEffect(() => {
    if (visible) refresh();
    else {
      setViewerIndex(null);
      setSelected(new Set());
      setQuery('');
    }
  }, [visible, refresh]);

  const filtered = useMemo(() => (photos ?? []).filter((p) => matchesSearch(p, query.trim())), [photos, query]);

  const toggleSelect = (p: GalleryPhoto) => {
    Haptics.selectionAsync();
    setSelected((s) => {
      const n = new Set(s);
      n.has(p.uri) ? n.delete(p.uri) : n.add(p.uri);
      return n;
    });
  };

  // ── Actions ───────────────────────────────────────────────────────────────
  const share = async (p: GalleryPhoto) => {
    if (!(await Sharing.isAvailableAsync())) return Alert.alert('Sharing is not available on this device.');
    await Sharing.shareAsync(p.uri, { mimeType: 'image/jpeg', dialogTitle: 'Share original photo' });
  };

  const saveToGallery = async (list: GalleryPhoto[]) => {
    if (saving || list.length === 0) return;
    const perm = await ensureGalleryPermission();
    if (perm !== 'granted') {
      Alert.alert(
        'Allow access to Photos',
        'LatCam needs permission to add photos to your phone gallery.',
        perm === 'blocked'
          ? [{ text: 'Cancel', style: 'cancel' }, { text: 'Open settings', onPress: () => Linking.openSettings() }]
          : [{ text: 'OK' }],
      );
      return;
    }
    setSaving({ done: 0, total: list.length });
    try {
      const { saved, failed } = await saveToPhoneGallery(list, (done, total) => setSaving({ done, total }));
      if (failed === 0) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast({ text: saved === 1 ? 'Saved to phone gallery' : `${saved} photos saved to phone gallery`, icon: 'download' });
        setSelected(new Set());
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        showToast({
          text: saved > 0 ? `${saved} saved, ${failed} failed` : 'Could not save to phone gallery',
          sub: 'Please try again.',
          icon: 'alert-circle',
          color: t.error,
        });
      }
    } finally {
      setSaving(null);
    }
  };

  const remove = (list: GalleryPhoto[]) => {
    const one = list.length === 1;
    Alert.alert(
      one ? 'Delete this photo?' : `Delete ${list.length} photos?`,
      'The photo is removed from LatCam. A record that it was deleted stays in the audit log. Copies in your phone gallery are not affected.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            for (const p of list) await deletePhoto(p);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setSelected(new Set());
            await refresh();
          },
        },
      ],
    );
  };

  const selectedPhotos = filtered.filter((p) => selected.has(p.uri));

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <View style={[styles.flex, { backgroundColor: t.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable onPress={selecting ? () => setSelected(new Set()) : onClose} hitSlop={10} style={[styles.headerBtn, { backgroundColor: t.surfaceVariant }]} accessibilityLabel={selecting ? 'Cancel selection' : 'Back to camera'}>
          <Ionicons name={selecting ? 'close' : 'arrow-back'} size={22} color={t.onSurface} />
        </Pressable>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: t.onBackground, fontSize: fs(24) }]}>
            {selecting ? `${selected.size} selected` : 'Evidence gallery'}
          </Text>
          {!selecting && photos && (
            <Text style={{ color: t.onSurfaceVariant, fontSize: fs(13) }}>
              {photos.length} photo{photos.length === 1 ? '' : 's'} · long-press to select
            </Text>
          )}
        </View>
        {selecting && (
          <Pressable
            onPress={() => setSelected(new Set(filtered.map((p) => p.uri)))}
            hitSlop={10}
          >
            <Text style={{ color: t.primary, fontWeight: '700', fontSize: fs(15) }}>Select all</Text>
          </Pressable>
        )}
      </View>

      {/* Search */}
      {photos && photos.length > 0 && (
        <View style={[styles.search, { backgroundColor: t.surfaceVariant }]}>
          <Ionicons name="search" size={fs(18)} color={t.onSurfaceVariant} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search place, project, note or ID"
            placeholderTextColor={t.onSurfaceVariant}
            style={[styles.searchInput, { color: t.onSurface, fontSize: fs(15) }]}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {query !== '' && Platform.OS === 'android' && (
            <Pressable onPress={() => setQuery('')} hitSlop={10}>
              <Ionicons name="close-circle" size={fs(18)} color={t.onSurfaceVariant} />
            </Pressable>
          )}
        </View>
      )}

      {/* Content */}
      {photos === null ? (
        <ActivityIndicator style={styles.flex} color={t.primary} />
      ) : photos.length === 0 ? (
        <Animated.View entering={FadeIn} style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: t.primaryVariant }]}>
            <Ionicons name="camera-outline" size={48} color={t.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: t.onBackground, fontSize: fs(22) }]}>No photos yet</Text>
          <Text style={[styles.emptySub, { color: t.onSurfaceVariant, fontSize: fs(15) }]}>
            Photos you take appear here with their location, time and a tamper-proof fingerprint.
          </Text>
          <PrimaryButton label="Take a photo" icon="camera" onPress={onClose} />
        </Animated.View>
      ) : (
        <Animated.FlatList
          data={filtered}
          keyExtractor={(p: GalleryPhoto) => p.uri}
          numColumns={COLUMNS}
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={{ gap: GAP, paddingBottom: insets.bottom + (selecting ? 120 : 24) }}
          itemLayoutAnimation={LinearTransition}
          ListEmptyComponent={
            <Text style={[styles.noMatch, { color: t.onSurfaceVariant, fontSize: fs(15) }]}>No photos match “{query}”.</Text>
          }
          renderItem={({ item, index }: { item: GalleryPhoto; index: number }) => {
            const isSel = selected.has(item.uri);
            return (
              <Animated.View entering={FadeIn.delay(Math.min(index, 18) * 25).duration(250)}>
                <Pressable
                  onPress={() => (selecting ? toggleSelect(item) : setViewerIndex(index))}
                  onLongPress={() => toggleSelect(item)}
                  delayLongPress={300}
                  accessibilityLabel={`Photo from ${formatDate(item.date)}${item.record?.address ? `, ${item.record.address}` : ''}`}
                  style={({ pressed }) => ({ transform: [{ scale: pressed || isSel ? 0.93 : 1 }] })}
                >
                  <Image source={{ uri: item.uri }} style={{ width: tile, height: tile, borderRadius: isSel ? 12 : 2 }} />
                  <View style={styles.tileFooter}>
                    <Text style={[styles.tileDate, { fontSize: fs(10.5) }]}>{formatDate(item.date)}</Text>
                    {item.record && (item.record.source === 'manual'
                      ? <Ionicons name="create" size={12} color="#FFB020" />
                      : <Ionicons name="shield-checkmark" size={12} color="#3DDC84" />)}
                  </View>
                  {selecting && (
                    <View style={[styles.check, isSel && { backgroundColor: t.primary, borderColor: t.primary }]}>
                      {isSel && (
                        <Animated.View entering={ZoomIn.duration(150)} exiting={ZoomOut.duration(100)}>
                          <Ionicons name="checkmark" size={16} color={t.onPrimary} />
                        </Animated.View>
                      )}
                    </View>
                  )}
                </Pressable>
              </Animated.View>
            );
          }}
        />
      )}

      {/* Selection action bar */}
      {selecting && (
        <Animated.View entering={FadeIn} style={[styles.selBar, { backgroundColor: t.surface, borderColor: t.outlineVariant, paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.flex}>
            <PrimaryButton
              label={saving ? `Saving ${saving.done}/${saving.total}` : 'Save to gallery'}
              icon="download-outline"
              disabled={!!saving}
              onPress={() => saveToGallery(selectedPhotos)}
            />
          </View>
          <View style={styles.flex}>
            <PrimaryButton label="Delete" icon="trash-outline" variant="danger" disabled={!!saving} onPress={() => remove(selectedPhotos)} />
          </View>
        </Animated.View>
      )}

      {/* Full-screen viewer */}
      {viewerIndex !== null && filtered.length > 0 && (
        <PhotoViewer
          backHandler={viewerBack}
          photos={filtered}
          initialIndex={Math.min(viewerIndex, filtered.length - 1)}
          onClose={() => setViewerIndex(null)}
          onShare={share}
          onSave={(p) => saveToGallery([p])}
          saving={!!saving}
          onDelete={(p) => remove([p])}
        />
      )}

      {toast}

    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  headerBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: '800' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 14, borderRadius: 14, minHeight: 46 },
  searchInput: { flex: 1, paddingVertical: 10 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 },
  emptyIcon: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontWeight: '800' },
  emptySub: { textAlign: 'center', lineHeight: 22, marginBottom: 10 },
  noMatch: { textAlign: 'center', marginTop: 40 },
  tileFooter: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 4, backgroundColor: 'rgba(0,0,0,0.45)' },
  tileDate: { color: '#FFF', fontWeight: '600' },
  check: { position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#FFF', backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center' },
  selBar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
