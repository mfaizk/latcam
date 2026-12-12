import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image, useWindowDimensions, Linking } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSequence, withTiming, withSpring } from 'react-native-reanimated';

import { EvidenceStamp, StampData } from '../components/EvidenceStamp';
import { STAMP_MARGIN, StampJob, StampOutcome, StampStage } from '../components/StampStage';
import { GpsStatusChip } from '../components/GpsStatusChip';
import { NoteSheet } from '../components/NoteSheet';
import { LabeledIconButton, PrimaryButton, useToast } from '../components/ui';
import { GalleryScreen } from './GalleryScreen';
import { SettingsScreen } from './SettingsScreen';
import { ManualStampScreen } from './ManualStampScreen';
import type { SaveResult } from '../utils/savePhoto';
import { useLiveLocation } from '../hooks/useLiveLocation';
import { useFontScale, useSettings } from '../storage/settings';
import { newEvidenceId } from '../storage/evidence';
import { loadPhotos } from '../storage/photos';
import { useMonetTheme } from '../theme/useMonetTheme';


export default function CameraScreen() {
  const theme = useMonetTheme();
  const fs = useFontScale();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const { settings } = useSettings();
  const loc = useLiveLocation();

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const [facing, setFacing] = useState<'front' | 'back'>('back');
  const [torch, setTorch] = useState(false);
  const [zoom, setZoom] = useState(0);
  const startZoom = useRef(0);
  const [now, setNow] = useState(new Date());

  const [pending, setPending] = useState<StampJob | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [lastPhoto, setLastPhoto] = useState<string | null>(null);
  const [showGallery, setShowGallery] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [showManual, setShowManual] = useState(false);

  const cameraRef = useRef<CameraView>(null);
  const [toast, showToast] = useToast(insets.top + 64);

  const flash = useSharedValue(0);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const thumbScale = useSharedValue(1);
  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ scale: thumbScale.value }] }));

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    loadPhotos().then((p) => setLastPhoto(p[0]?.uri ?? null));
  }, []);

  useEffect(() => setZoom(0), [facing]);

  const stampData: StampData = {
    latitude: loc.latitude,
    longitude: loc.longitude,
    accuracy: loc.accuracy,
    altitude: loc.altitude,
    heading: loc.heading,
    address: loc.address,
    mocked: loc.mocked,
    date: now,
    profile: settings.profile,
    project: settings.project,
    note: settings.note,
    evidenceId: null,
  };

  // ── Capture ───────────────────────────────────────────────────────────────
  const takePicture = async () => {
    if (!cameraRef.current || isCapturing) return;
    setIsCapturing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    flash.value = withSequence(withTiming(0.85, { duration: 60 }), withTiming(0, { duration: 260 }));
    // Freeze location/time at the moment the shutter is pressed
    const snapshot = { ...stampData, date: new Date(), evidenceId: newEvidenceId() };
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 1, shutterSound: false });
      if (!photo?.uri) throw new Error('No photo returned');
      setPending({ uri: photo.uri, width: photo.width, height: photo.height, data: snapshot, source: 'camera' });
    } catch (err) {
      console.error('Camera capture error:', err);
      setIsCapturing(false);
      showToast({ text: 'Could not take photo', sub: 'Please try again.', icon: 'alert-circle', color: theme.error });
    }
  };

  const onStamped = useCallback((o: StampOutcome) => {
    if (o.ok) {
      setLastPhoto(o.result.uri);
      thumbScale.value = withSequence(withSpring(1.25), withSpring(1));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        text: 'Photo saved',
        sub: `Ref ${o.result.evidenceId}${o.result.savedToLibrary ? ' · also in phone gallery' : ''}`,
        icon: 'shield-checkmark',
      });
    } else {
      showToast({ text: 'Could not save photo', sub: 'Please try again.', icon: 'alert-circle', color: theme.error });
    }
    setPending(null);
    setIsCapturing(false);
  }, [showToast, theme.error, thumbScale]);

  const onManualSaved = useCallback((r: SaveResult) => {
    setLastPhoto(r.uri);
    thumbScale.value = withSequence(withSpring(1.25), withSpring(1));
    showToast({
      text: 'Stamped photo saved',
      sub: `Ref ${r.evidenceId}${r.savedToLibrary ? ' · also in phone gallery' : ''}`,
      icon: 'create',
    });
  }, [showToast, thumbScale]);

  // ── Pinch to zoom ─────────────────────────────────────────────────────────
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onBegin(() => {
      startZoom.current = zoom;
    })
    .onUpdate((e) => {
      setZoom(Math.max(0, Math.min(startZoom.current + (e.scale - 1) * 0.25, 1)));
    });

  // ── Permission gate ───────────────────────────────────────────────────────
  if (!cameraPermission) return <View style={[styles.container, { backgroundColor: theme.background }]} />;

  if (!cameraPermission.granted) {
    const blocked = !cameraPermission.canAskAgain;
    return (
      <View style={[styles.permissionContainer, { backgroundColor: theme.background }]}>
        <View style={[styles.permissionCard, { backgroundColor: theme.surface }]}>
          <View style={[styles.permissionIcon, { backgroundColor: theme.primaryVariant }]}>
            <Ionicons name="camera" size={40} color={theme.primary} />
          </View>
          <Text style={[styles.permissionTitle, { color: theme.onSurface, fontSize: fs(24) }]}>Allow camera</Text>
          <Text style={[styles.permissionSub, { color: theme.onSurfaceVariant, fontSize: fs(16) }]}>
            LatCam needs the camera to take geo-tagged evidence photos. Photos stay on your phone.
          </Text>
          <PrimaryButton
            label={blocked ? 'Open phone settings' : 'Allow camera'}
            icon={blocked ? 'settings-outline' : 'camera-outline'}
            onPress={blocked ? () => Linking.openSettings() : requestCameraPermission}
          />
        </View>
      </View>
    );
  }

  const projectNote = [settings.project, settings.note].filter(Boolean).join(' — ');

  return (
    <View style={styles.container}>
      {/* Off-screen render stage: photo + stamp → final JPEG */}
      <StampStage job={pending} onFinish={onStamped} />

      {/* ── Live camera ── */}
      <GestureDetector gesture={pinch}>
        <View style={styles.camera}>
          <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing={facing} mode="picture" enableTorch={torch} zoom={zoom} />
        </View>
      </GestureDetector>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, flashStyle]} />

      {/* ── Top controls: status on the left, actions stacked on the right ── */}
      <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.topLeft} pointerEvents="box-none">
          <GpsStatusChip loc={loc} onPress={loc.request} />

          {loc.mocked && (
            <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.mockBanner}>
              <Ionicons name="warning" size={fs(18)} color="#1A1A1A" />
              <Text style={[styles.mockText, { fontSize: fs(13) }]}>Fake GPS app detected — photos will be flagged</Text>
            </Animated.View>
          )}

          <Pressable onPress={() => setShowNote(true)} style={styles.noteChip} accessibilityRole="button" accessibilityLabel="Add project or note">
            <Ionicons name={projectNote ? 'briefcase' : 'add-circle-outline'} size={fs(17)} color="#FFF" />
            <Text style={[styles.noteText, { fontSize: fs(14) }]} numberOfLines={1}>
              {projectNote || 'Add project / note'}
            </Text>
            {projectNote ? <Ionicons name="create-outline" size={fs(15)} color="rgba(255,255,255,0.7)" /> : null}
          </Pressable>
        </View>

        <View style={styles.topRight}>
          <LabeledIconButton icon={torch ? 'flashlight' : 'flashlight-outline'} label={torch ? 'Light on' : 'Light'} active={torch} onPress={() => setTorch((v) => !v)} size={44} />
          <LabeledIconButton icon="image-outline" label="Manual" onPress={() => setShowManual(true)} size={44} />
          <LabeledIconButton icon="settings-outline" label="Settings" onPress={() => setShowSettings(true)} size={44} />
        </View>
      </View>

      {/* ── Live stamp preview (what will be printed on the photo) ── */}
      <View style={[styles.stampPreview, { bottom: insets.bottom + 150, left: STAMP_MARGIN, right: STAMP_MARGIN }]} pointerEvents="none">
        <EvidenceStamp data={stampData} fields={settings.stamp} coordFormat={settings.coordFormat} />
      </View>

      {zoom > 0.01 && (
        <View style={[styles.zoomPill, { top: insets.top + 130 }]} pointerEvents="none">
          <Text style={styles.zoomText}>Zoom {Math.round(zoom * 100)}%</Text>
        </View>
      )}

      {/* ── Bottom controls ── */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]}>
        <Pressable onPress={() => setShowGallery(true)} style={styles.side} accessibilityRole="button" accessibilityLabel="Open gallery">
          <Animated.View style={[styles.thumb, thumbStyle]}>
            {lastPhoto ? (
              <Image source={{ uri: lastPhoto }} style={StyleSheet.absoluteFill} />
            ) : (
              <Ionicons name="images-outline" size={26} color="#FFF" />
            )}
          </Animated.View>
          <Text style={[styles.sideLabel, { fontSize: fs(12) }]}>Gallery</Text>
        </Pressable>

        <View style={styles.center}>
          {!lastPhoto && !isCapturing && (
            <Animated.Text entering={FadeIn.delay(600)} style={[styles.hint, { fontSize: fs(13) }]}>
              Tap to take photo
            </Animated.Text>
          )}
          <Pressable
            onPress={takePicture}
            disabled={isCapturing}
            accessibilityRole="button"
            accessibilityLabel="Take photo"
            style={({ pressed }) => [styles.shutterOuter, (pressed || isCapturing) && { transform: [{ scale: 0.92 }] }]}
          >
            <View style={[styles.shutterInner, isCapturing && { backgroundColor: '#9AA4B2' }]}>
              {isCapturing && <Ionicons name="hourglass-outline" size={28} color="#1A1A1A" />}
            </View>
          </Pressable>
        </View>

        <View style={styles.side}>
          <LabeledIconButton icon="camera-reverse-outline" label="Flip" onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} size={56} />
        </View>
      </View>

      {toast}

      <GalleryScreen visible={showGallery} onClose={() => setShowGallery(false)} onChanged={setLastPhoto} />
      <SettingsScreen visible={showSettings} onClose={() => setShowSettings(false)} />
      <NoteSheet visible={showNote} onClose={() => setShowNote(false)} />
      <ManualStampScreen visible={showManual} onClose={() => setShowManual(false)} onSaved={onManualSaved} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },
  flash: { backgroundColor: '#FFF' },
  offscreen: { position: 'absolute', top: 0, left: 0, opacity: 0.01, zIndex: -1 },

  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  topLeft: { flex: 1, gap: 10, alignItems: 'flex-start' },
  topRight: { gap: 12, alignItems: 'center' },
  mockBanner: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFB020', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12 },
  mockText: { color: '#1A1A1A', fontWeight: '700', flex: 1 },
  noteChip: { flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: '100%', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderStyle: 'dashed' },
  noteText: { color: '#FFF', fontWeight: '600', flexShrink: 1 },

  stampPreview: { position: 'absolute' },
  zoomPill: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14 },
  zoomText: { color: '#FFD54F', fontWeight: '800', fontSize: 14 },

  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 16, backgroundColor: 'rgba(0,0,0,0.4)' },
  side: { width: 76, alignItems: 'center', gap: 4 },
  sideLabel: { color: '#FFF', fontWeight: '600' },
  thumb: { width: 56, height: 56, borderRadius: 16, borderWidth: 2, borderColor: '#FFF', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.15)' },
  center: { alignItems: 'center', gap: 8 },
  hint: { color: '#FFF', fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  shutterOuter: { width: 88, height: 88, borderRadius: 44, borderWidth: 5, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },

  permissionContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  permissionCard: { width: '100%', maxWidth: 440, padding: 28, borderRadius: 32, alignItems: 'stretch', gap: 14 },
  permissionIcon: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 6 },
  permissionTitle: { fontWeight: '800', textAlign: 'center' },
  permissionSub: { lineHeight: 23, textAlign: 'center', marginBottom: 8 },
});
