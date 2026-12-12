import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useMonetTheme, MonetTheme } from '../theme/useMonetTheme';
import { useFontScale, useSettings } from '../storage/settings';
import { IntegrityStatus, verifyPhoto } from '../storage/evidence';
import type { GalleryPhoto } from '../storage/photos';
import { compassPoint, formatBytes, formatCoords, formatDateTime, mapsUrl } from '../utils/format';

type IconName = keyof typeof Ionicons.glyphMap;

const STATUS: Record<IntegrityStatus, { icon: IconName; title: string; body: string; key: 'success' | 'error' | 'warning' }> = {
  authentic: { icon: 'shield-checkmark', title: 'Verified authentic', body: 'This file is exactly as it was when captured.', key: 'success' },
  modified: { icon: 'warning', title: 'File modified', body: 'The fingerprint no longer matches. This photo was changed after capture.', key: 'error' },
  unregistered: { icon: 'help-circle', title: 'No evidence record', body: 'Taken before evidence tracking was added, so it cannot be verified.', key: 'warning' },
  missing: { icon: 'alert-circle', title: 'File missing', body: 'The photo file could not be read.', key: 'error' },
};

// Smooth, no-overshoot motion
const OPEN = SlideInDown.duration(240).easing(Easing.out(Easing.cubic));
const CLOSE = SlideOutDown.duration(180).easing(Easing.in(Easing.cubic));

export function EvidenceDetails({ photo, onClose, bottomInset }: { photo: GalleryPhoto; onClose: () => void; bottomInset: number }) {
  const t = useMonetTheme();
  const fs = useFontScale();
  const { settings } = useSettings();
  const [status, setStatus] = useState<IntegrityStatus | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const r = photo.record;

  const verify = async () => {
    setStatus(null);
    const s = await verifyPhoto(photo.uri, r);
    setStatus(s);
    Haptics.notificationAsync(s === 'authentic' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
  };

  useEffect(() => {
    // Start checking after the sheet has finished sliding in
    const timer = setTimeout(verify, 260);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo.uri]);

  const copy = async (label: string, value: string) => {
    await Clipboard.setStringAsync(value);
    Haptics.selectionAsync();
    setCopied(label);
    setTimeout(() => setCopied(null), 1500);
  };

  const hasFix = r && r.latitude !== null && r.longitude !== null;
  const by = r ? [r.capturedBy.name, r.capturedBy.organization, r.capturedBy.employeeId && `ID ${r.capturedBy.employeeId}`].filter(Boolean).join(' · ') : '';
  const st = status ? STATUS[status] : null;
  const statusColor = st ? t[st.key] : t.onSurfaceVariant;

  return (
    <>
      <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(180)} style={StyleSheet.absoluteFill}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }]} onPress={onClose} />
      </Animated.View>
      <Animated.View
        entering={OPEN}
        exiting={CLOSE}
        style={[styles.sheet, { backgroundColor: t.background, paddingBottom: bottomInset + 16 }]}
      >
        <View style={[styles.handle, { backgroundColor: t.outline }]} />
        <View style={styles.headRow}>
          <Text style={[styles.title, { color: t.onBackground, fontSize: fs(22) }]}>Photo details</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close details">
            <Ionicons name="close-circle" size={30} color={t.onSurfaceVariant} />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Integrity — same layout while checking and after, so the sheet never changes size */}
          <View style={[styles.status, { backgroundColor: st ? statusColor + '1F' : t.surfaceVariant, borderColor: st ? statusColor : t.outline }]}>
            <View style={[styles.statusRow, { minHeight: fs(26) }]}>
              {st ? <Ionicons name={st.icon} size={fs(26)} color={statusColor} /> : <ActivityIndicator color={t.primary} style={{ width: fs(26) }} />}
              <Text style={[styles.statusTitle, { color: st ? statusColor : t.onSurface, fontSize: fs(17) }]}>
                {st ? st.title : 'Checking fingerprint…'}
              </Text>
            </View>
            <Text style={[styles.statusBody, { color: t.onSurface, fontSize: fs(13.5), lineHeight: fs(19), minHeight: fs(19) * 2 }]} numberOfLines={2}>
              {st ? st.body : 'Comparing this file with the fingerprint saved at capture.'}
            </Text>
            <Pressable onPress={verify} disabled={!st || !r} style={[styles.reverify, { opacity: st && r ? 1 : 0 }]} hitSlop={8}>
              <Ionicons name="refresh" size={fs(15)} color={t.primary} />
              <Text style={{ color: t.primary, fontWeight: '700', fontSize: fs(14) }}>Check again</Text>
            </Pressable>
          </View>

          {r?.source === 'manual' && (
            <View style={[styles.status, { backgroundColor: t.warning + '1F', borderColor: t.warning }]}>
              <View style={styles.statusRow}>
                <Ionicons name="create" size={fs(22)} color={t.warning} />
                <Text style={[styles.statusTitle, { color: t.warning, fontSize: fs(15) }]}>Location and time entered manually</Text>
              </View>
              <Text style={[styles.statusBody, { color: t.onSurface, fontSize: fs(13.5), lineHeight: fs(19) }]}>
                Not captured by the device's GPS or clock. Stamped on {formatDateTime(new Date(r.stampedAt ?? r.capturedAt))}.
              </Text>
            </View>
          )}

          {r?.mockLocation && (
            <View style={[styles.status, { backgroundColor: t.warning + '1F', borderColor: t.warning }]}>
              <View style={styles.statusRow}>
                <Ionicons name="warning" size={fs(22)} color={t.warning} />
                <Text style={[styles.statusTitle, { color: t.warning, fontSize: fs(15) }]}>Mock location was detected at capture</Text>
              </View>
            </View>
          )}

          <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.outlineVariant }]}>
            {r && <Item t={t} fs={fs} icon="finger-print-outline" label="Evidence reference" value={r.evidenceId} onCopy={() => copy('id', r.evidenceId)} copied={copied === 'id'} />}
            <Item t={t} fs={fs} icon="time-outline" label="Captured" value={formatDateTime(photo.date)} />
            {by !== '' && <Item t={t} fs={fs} icon="person-outline" label="Captured by" value={by} />}
            {r?.address && <Item t={t} fs={fs} icon="location-outline" label="Address" value={r.address} />}
            {hasFix && (
              <Item
                t={t} fs={fs} icon="navigate-outline" label="Coordinates"
                value={formatCoords(r!.latitude!, r!.longitude!, settings.coordFormat)}
                onCopy={() => copy('coords', `${r!.latitude}, ${r!.longitude}`)} copied={copied === 'coords'}
                action={{ label: 'Open in Maps', onPress: () => Linking.openURL(mapsUrl(r!.latitude!, r!.longitude!)) }}
              />
            )}
            {r?.accuracy != null && <Item t={t} fs={fs} icon="radio-outline" label="GPS accuracy" value={`±${Math.round(r.accuracy)} m`} />}
            {r?.altitude != null && <Item t={t} fs={fs} icon="trending-up-outline" label="Altitude" value={`${Math.round(r.altitude)} m`} />}
            {r?.heading != null && <Item t={t} fs={fs} icon="compass-outline" label="Bearing" value={`${Math.round(r.heading)}° ${compassPoint(r.heading)}`} />}
            {r?.project ? <Item t={t} fs={fs} icon="briefcase-outline" label="Project / site" value={r.project} /> : null}
            {r?.note ? <Item t={t} fs={fs} icon="create-outline" label="Note" value={r.note} /> : null}
            {r && <Item t={t} fs={fs} icon="phone-portrait-outline" label="Device" value={[r.device.model, r.device.os, r.device.osVersion].filter(Boolean).join(' ') || '—'} />}
            {r && <Item t={t} fs={fs} icon="document-outline" label="File" value={`${photo.fileName} · ${formatBytes(r.sizeBytes)}`} />}
            {r && <Item t={t} fs={fs} icon="key-outline" label="SHA-256 fingerprint" value={r.sha256} mono onCopy={() => copy('hash', r.sha256)} copied={copied === 'hash'} last />}
          </View>
        </ScrollView>
      </Animated.View>
    </>
  );
}

function Item({
  t, fs, icon, label, value, mono, onCopy, copied, action, last,
}: {
  t: MonetTheme; fs: (n: number) => number; icon: IconName; label: string; value: string; mono?: boolean;
  onCopy?: () => void; copied?: boolean; action?: { label: string; onPress: () => void }; last?: boolean;
}) {
  return (
    <View style={[styles.item, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.outlineVariant }]}>
      <Ionicons name={icon} size={fs(19)} color={t.primary} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.itemLabel, { color: t.onSurfaceVariant, fontSize: fs(12) }]}>{label}</Text>
        <Text selectable style={[styles.itemValue, { color: t.onSurface, fontSize: fs(mono ? 12 : 15) }, mono && styles.mono]}>{value}</Text>
        {action && (
          <Pressable onPress={action.onPress} hitSlop={8}>
            <Text style={{ color: t.primary, fontWeight: '700', marginTop: 6, fontSize: fs(14) }}>{action.label} ›</Text>
          </Pressable>
        )}
      </View>
      {onCopy && (
        <Pressable onPress={onCopy} hitSlop={10} accessibilityLabel={`Copy ${label}`}>
          <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={fs(19)} color={copied ? t.success : t.onSurfaceVariant} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '82%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 10 },
  handle: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontWeight: '800' },
  status: { borderWidth: 1.5, borderRadius: 18, padding: 14, marginBottom: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusTitle: { fontWeight: '800', flexShrink: 1 },
  statusBody: { marginTop: 6 },
  reverify: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', marginBottom: 8 },
  item: { flexDirection: 'row', gap: 12, padding: 14 },
  itemLabel: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 },
  itemValue: { fontWeight: '500', lineHeight: 21 },
  mono: { fontFamily: 'monospace', lineHeight: 17 },
});
