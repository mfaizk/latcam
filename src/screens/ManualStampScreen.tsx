import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal, View, Text, StyleSheet, ScrollView, Pressable, Image, ActivityIndicator, Alert, Platform,
  KeyboardAvoidingView, useWindowDimensions, Linking,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import DateTimePicker, { DateTimePickerAndroid, DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useMonetTheme } from '../theme/useMonetTheme';
import { useFontScale, useSettings } from '../storage/settings';
import { newEvidenceId } from '../storage/evidence';
import { EvidenceStamp, StampData } from '../components/EvidenceStamp';
import { STAMP_MARGIN, StampJob, StampOutcome, StampStage } from '../components/StampStage';
import { InputRow, PrimaryButton, Section } from '../components/ui';
import { formatAddress, formatDate, formatTime } from '../utils/format';
import type { SaveResult } from '../utils/savePhoto';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: (r: SaveResult) => void;
}

interface Picked {
  uri: string;
  width: number;
  height: number;
}

export function ManualStampScreen(props: Props) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose} statusBarTranslucent>
      <SafeAreaProvider>
        <ManualStampContent {...props} />
      </SafeAreaProvider>
    </Modal>
  );
}

// ─── EXIF helpers (pre-fill from the picked photo, if it has GPS / date) ─────

function num(v: unknown): number | null {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : null;
}

function exifPrefill(exif: Record<string, any> | null | undefined): { lat: number | null; lng: number | null; date: Date | null } {
  if (!exif) return { lat: null, lng: null, date: null };
  const gps = exif['{GPS}'] ?? {};
  let lat = num(exif.GPSLatitude ?? gps.Latitude);
  let lng = num(exif.GPSLongitude ?? gps.Longitude);
  const latRef = exif.GPSLatitudeRef ?? gps.LatitudeRef;
  const lngRef = exif.GPSLongitudeRef ?? gps.LongitudeRef;
  if (lat !== null && latRef === 'S' && lat > 0) lat = -lat;
  if (lng !== null && lngRef === 'W' && lng > 0) lng = -lng;
  if (lat === 0 && lng === 0) lat = lng = null;

  const raw: string | undefined = exif.DateTimeOriginal ?? exif['{Exif}']?.DateTimeOriginal ?? exif.DateTime;
  const m = raw?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  const date = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
  return { lat, lng, date: date && !isNaN(date.getTime()) ? date : null };
}

// ─── Screen ──────────────────────────────────────────────────────────────────

function ManualStampContent({ visible, onClose, onSaved }: Props) {
  const t = useMonetTheme();
  const fs = useFontScale();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { settings } = useSettings();

  const [photo, setPhoto] = useState<Picked | null>(null);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [address, setAddress] = useState('');
  const [date, setDate] = useState(new Date());
  const [project, setProject] = useState(settings.project);
  const [note, setNote] = useState(settings.note);
  const [busy, setBusy] = useState<null | 'locating' | 'address' | 'coords'>(null);
  const [job, setJob] = useState<StampJob | null>(null);

  // Fresh form each time the screen opens
  useEffect(() => {
    if (visible) {
      setPhoto(null);
      setLat('');
      setLng('');
      setAddress('');
      setDate(new Date());
      setProject(settings.project);
      setNote(settings.note);
      setJob(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const latN = num(lat.trim().replace(',', '.'));
  const lngN = num(lng.trim().replace(',', '.'));
  const latErr = lat.trim() !== '' && (latN === null || latN < -90 || latN > 90);
  const lngErr = lng.trim() !== '' && (lngN === null || lngN < -180 || lngN > 180);
  const coordsValid = latN !== null && lngN !== null && !latErr && !lngErr;

  // ── Actions ───────────────────────────────────────────────────────────────
  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1, exif: true, allowsEditing: false });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    setPhoto({ uri: a.uri, width: a.width, height: a.height });
    const pre = exifPrefill(a.exif);
    if (pre.lat !== null && pre.lng !== null && !lat && !lng) {
      setLat(pre.lat.toFixed(6));
      setLng(pre.lng.toFixed(6));
      lookupAddress(pre.lat, pre.lng);
    }
    if (pre.date) setDate(pre.date);
  };

  const ensureLocationPermission = async () => {
    let perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Location is off', 'Allow location access to use this.', perm.canAskAgain ? [{ text: 'OK' }] : [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
    }
    return perm.granted;
  };

  const lookupAddress = async (la: number, lo: number) => {
    setBusy('address');
    try {
      const res = await Location.reverseGeocodeAsync({ latitude: la, longitude: lo });
      if (res[0]) setAddress(formatAddress(res[0]));
      else Alert.alert('No address found', 'You can type the address yourself.');
    } catch {
      Alert.alert('Could not look up address', 'Check your internet connection, or type the address yourself.');
    } finally {
      setBusy(null);
    }
  };

  const useCurrentLocation = async () => {
    if (!(await ensureLocationPermission())) return;
    setBusy('locating');
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setLat(loc.coords.latitude.toFixed(6));
      setLng(loc.coords.longitude.toFixed(6));
      setBusy(null);
      await lookupAddress(loc.coords.latitude, loc.coords.longitude);
    } catch {
      setBusy(null);
      Alert.alert('Could not get your location', 'Please try again outdoors, or enter coordinates yourself.');
    }
  };

  const findCoordinates = async () => {
    if (!address.trim()) return Alert.alert('Enter an address first');
    setBusy('coords');
    try {
      const res = await Location.geocodeAsync(address.trim());
      if (res[0]) {
        setLat(res[0].latitude.toFixed(6));
        setLng(res[0].longitude.toFixed(6));
      } else {
        Alert.alert('Address not found', 'Try a more complete address, or enter coordinates yourself.');
      }
    } catch {
      Alert.alert('Could not search address', 'Check your internet connection.');
    } finally {
      setBusy(null);
    }
  };

  const pickDateTime = (mode: 'date' | 'time') => {
    DateTimePickerAndroid.open({
      value: date,
      mode,
      is24Hour: false,
      maximumDate: new Date(),
      onChange: (e: DateTimePickerEvent, d?: Date) => {
        if (e.type === 'set' && d) setDate(d);
      },
    });
  };

  const save = () => {
    if (!photo || !coordsValid) return;
    if (date.getTime() > Date.now() + 60_000) return Alert.alert('Date is in the future', 'Please choose a date and time that has already happened.');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setJob({ ...photo, data: { ...stampData, evidenceId: newEvidenceId() }, source: 'manual' });
  };

  const onFinish = useCallback((o: StampOutcome) => {
    setJob(null);
    if (o.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved(o.result);
      onClose();
    } else {
      Alert.alert('Could not save photo', 'Please try again.');
    }
  }, [onSaved, onClose]);

  // ── Preview ───────────────────────────────────────────────────────────────
  const stampData: StampData = {
    latitude: coordsValid ? latN : null,
    longitude: coordsValid ? lngN : null,
    accuracy: null,
    altitude: null,
    heading: null,
    address: address.trim() || null,
    mocked: false,
    date,
    profile: settings.profile,
    project: project.trim(),
    note: note.trim(),
    evidenceId: null,
  };

  let pw = screenW - 32;
  let ph = photo ? (pw * photo.height) / photo.width : 0;
  const maxH = screenH * 0.5;
  if (ph > maxH) {
    pw = (maxH * photo!.width) / photo!.height;
    ph = maxH;
  }
  const k = pw / screenW;

  const saving = job !== null;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.flex, { backgroundColor: t.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10, borderBottomColor: t.outlineVariant }]}>
        <Pressable onPress={onClose} hitSlop={10} style={[styles.headerBtn, { backgroundColor: t.surfaceVariant }]} accessibilityLabel="Close">
          <Ionicons name="close" size={22} color={t.onSurface} />
        </Pressable>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: t.onBackground, fontSize: fs(22) }]}>Manual stamp</Text>
          <Text style={{ color: t.onSurfaceVariant, fontSize: fs(13) }}>Add location & time to an existing photo</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 110 }} keyboardShouldPersistTaps="handled">
        {/* Photo + live stamp preview */}
        {photo ? (
          <View style={{ alignItems: 'center', marginBottom: 10 }}>
            <View style={{ width: pw, height: ph, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' }}>
              <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              <View style={{ flex: 1, justifyContent: 'flex-end', padding: STAMP_MARGIN * k }}>
                <EvidenceStamp data={stampData} fields={settings.stamp} coordFormat={settings.coordFormat} scale={k} />
              </View>
            </View>
            <Pressable onPress={pickPhoto} hitSlop={8} style={styles.changePhoto}>
              <Ionicons name="swap-horizontal" size={fs(16)} color={t.primary} />
              <Text style={{ color: t.primary, fontWeight: '700', fontSize: fs(15) }}>Choose a different photo</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={pickPhoto} style={[styles.pickCard, { borderColor: t.outline, backgroundColor: t.surface }]} accessibilityRole="button">
            <View style={[styles.pickIcon, { backgroundColor: t.primaryVariant }]}>
              <Ionicons name="image-outline" size={40} color={t.primary} />
            </View>
            <Text style={[styles.pickTitle, { color: t.onSurface, fontSize: fs(18) }]}>Choose a photo</Text>
            <Text style={{ color: t.onSurfaceVariant, fontSize: fs(14), textAlign: 'center' }}>
              Pick from your phone gallery. If the photo already has a location, it is filled in for you.
            </Text>
          </Pressable>
        )}

        <View style={[styles.notice, { backgroundColor: t.surfaceVariant }]}>
          <Ionicons name="information-circle-outline" size={fs(18)} color={t.onSurfaceVariant} />
          <Text style={{ color: t.onSurfaceVariant, fontSize: fs(12.5), flex: 1, lineHeight: fs(17) }}>
            Photos stamped here are labelled “Manual” in the LatCam gallery and audit log, so they are never confused with live camera captures.
          </Text>
        </View>

        {/* Location */}
        <Section title="Location">
          <InputRow
            icon="navigate-outline"
            label={latErr ? 'Latitude — must be between -90 and 90' : 'Latitude'}
            placeholder="e.g. 28.613939"
            value={lat}
            onChangeText={setLat}
            keyboardType="numbers-and-punctuation"
            autoCorrect={false}
          />
          <InputRow
            icon="navigate-outline"
            label={lngErr ? 'Longitude — must be between -180 and 180' : 'Longitude'}
            placeholder="e.g. 77.209056"
            value={lng}
            onChangeText={setLng}
            keyboardType="numbers-and-punctuation"
            autoCorrect={false}
          />
          <InputRow
            icon="location-outline"
            label="Address"
            placeholder="Street, area, city"
            value={address}
            onChangeText={setAddress}
            multiline
            last
          />
        </Section>
        <View style={styles.chips}>
          <Chip icon="locate" label="Use my location" busy={busy === 'locating'} onPress={useCurrentLocation} disabled={!!busy} t={t} fs={fs} />
          <Chip icon="home-outline" label="Get address" busy={busy === 'address'} onPress={() => coordsValid && lookupAddress(latN!, lngN!)} disabled={!!busy || !coordsValid} t={t} fs={fs} />
          <Chip icon="search" label="Find coordinates" busy={busy === 'coords'} onPress={findCoordinates} disabled={!!busy || !address.trim()} t={t} fs={fs} />
        </View>

        {/* Date & time */}
        <Section title="Date & time">
          {Platform.OS === 'ios' ? (
            <View style={styles.iosPicker}>
              <Ionicons name="calendar-outline" size={20} color={t.primary} />
              <Text style={{ color: t.onSurface, fontSize: fs(16), flex: 1 }}>Taken on</Text>
              <DateTimePicker value={date} mode="datetime" display="compact" maximumDate={new Date()} onChange={(_, d) => d && setDate(d)} />
            </View>
          ) : (
            <View style={styles.dateRow}>
              <Pressable onPress={() => pickDateTime('date')} style={[styles.dateBtn, { backgroundColor: t.surfaceVariant }]}>
                <Ionicons name="calendar-outline" size={fs(18)} color={t.primary} />
                <Text style={{ color: t.onSurface, fontSize: fs(15), fontWeight: '600' }}>{formatDate(date)}</Text>
              </Pressable>
              <Pressable onPress={() => pickDateTime('time')} style={[styles.dateBtn, { backgroundColor: t.surfaceVariant }]}>
                <Ionicons name="time-outline" size={fs(18)} color={t.primary} />
                <Text style={{ color: t.onSurface, fontSize: fs(15), fontWeight: '600' }}>{formatTime(date)}</Text>
              </Pressable>
            </View>
          )}
        </Section>

        {/* Details */}
        <Section title="Project & note">
          <InputRow icon="briefcase-outline" label="Project / site / case no." placeholder="Optional" value={project} onChangeText={setProject} maxLength={80} />
          <InputRow icon="create-outline" label="Note" placeholder="Optional" value={note} onChangeText={setNote} maxLength={140} last />
        </Section>
      </ScrollView>

      {/* Save */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: t.surface, borderTopColor: t.outlineVariant }]}>
        {saving ? (
          <View style={styles.savingRow}>
            <ActivityIndicator color={t.primary} />
            <Text style={{ color: t.onSurface, fontWeight: '600', fontSize: fs(15) }}>Saving stamped photo…</Text>
          </View>
        ) : (
          <PrimaryButton
            label={!photo ? 'Choose a photo first' : !coordsValid ? 'Enter latitude & longitude' : 'Save stamped photo'}
            icon="checkmark-circle-outline"
            disabled={!photo || !coordsValid}
            onPress={save}
          />
        )}
      </View>

      <StampStage job={job} onFinish={onFinish} />
    </KeyboardAvoidingView>
  );
}

function Chip({ icon, label, onPress, busy, disabled, t, fs }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; busy: boolean; disabled: boolean;
  t: ReturnType<typeof useMonetTheme>; fs: (n: number) => number;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.chip, { backgroundColor: t.primaryVariant, opacity: disabled && !busy ? 0.45 : 1 }]}>
      {busy ? <ActivityIndicator size="small" color={t.primary} /> : <Ionicons name={icon} size={fs(16)} color={t.primary} />}
      <Text style={{ color: t.primary, fontWeight: '700', fontSize: fs(13.5) }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: '800' },
  pickCard: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 20, padding: 28, alignItems: 'center', gap: 10, marginBottom: 12 },
  pickIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  pickTitle: { fontWeight: '800' },
  changePhoto: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  notice: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 14, marginBottom: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -12, marginBottom: 22 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18 },
  iosPicker: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  dateRow: { flexDirection: 'row', gap: 10, padding: 12 },
  dateBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  savingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 52 },
});
