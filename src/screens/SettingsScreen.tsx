import React, { useEffect, useState } from 'react';
import { Modal, View, Text, StyleSheet, ScrollView, Pressable, Alert, ActivityIndicator, Platform, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import * as FileSystem from 'expo-file-system/legacy';
import Constants from 'expo-constants';
import { useMonetTheme } from '../theme/useMonetTheme';
import { StampFields, useFontScale, useSettings } from '../storage/settings';
import { getEvidence, verifyChain, verifyPhoto } from '../storage/evidence';
import { InputRow, NavRow, Section, Segmented, ToggleRow } from '../components/ui';

interface Props {
  visible: boolean;
  onClose: () => void;
}

const STAMP_ROWS: { key: keyof StampFields; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { key: 'address', label: 'Address', icon: 'location-outline' },
  { key: 'coords', label: 'Latitude & longitude', icon: 'navigate-outline' },
  { key: 'accuracy', label: 'GPS accuracy (± metres)', icon: 'radio-outline' },
  { key: 'altitude', label: 'Altitude', icon: 'trending-up-outline' },
  { key: 'heading', label: 'Compass direction', icon: 'compass-outline' },
  { key: 'dateTime', label: 'Date, time & time zone', icon: 'time-outline' },
  { key: 'capturedBy', label: 'Your name & organisation', icon: 'person-outline' },
  { key: 'projectNote', label: 'Project & note', icon: 'briefcase-outline' },
  { key: 'evidenceId', label: 'Evidence ID', icon: 'finger-print-outline' },
];

export function SettingsScreen({ visible, onClose }: Props) {
  const t = useMonetTheme();
  const fs = useFontScale();
  const insets = useSafeAreaInsets();
  const { settings, update } = useSettings();
  const [audit, setAudit] = useState<{ ok: boolean; entries: number } | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (visible) verifyChain().then(setAudit);
  }, [visible]);

  const setProfile = (k: keyof typeof settings.profile, v: string) => update({ profile: { ...settings.profile, [k]: v } });
  const setStamp = (k: keyof StampFields, v: boolean) => update({ stamp: { ...settings.stamp, [k]: v } });

  const toggleAppLock = async (on: boolean) => {
    if (!on) {
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm to turn off app lock' });
      if (res.success) update({ appLock: false });
      return;
    }
    const [hw, enrolled] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()]);
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if ((!hw || !enrolled) && level === LocalAuthentication.SecurityLevel.NONE) {
      Alert.alert('Set up a screen lock first', 'Add a fingerprint, face unlock or PIN in your phone settings, then try again.');
      return;
    }
    const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm to turn on app lock' });
    if (res.success) update({ appLock: true });
  };

  const verifyAll = async () => {
    setChecking(true);
    try {
      const chain = await verifyChain();
      const records = await getEvidence();
      let ok = 0, bad = 0, missing = 0;
      for (const r of records.values()) {
        if (r.deletedAt) continue;
        const s = await verifyPhoto(`${FileSystem.documentDirectory}${r.fileName}`, r);
        if (s === 'authentic') ok++;
        else if (s === 'modified') bad++;
        else missing++;
      }
      setAudit(chain);
      Alert.alert(
        bad === 0 && missing === 0 && chain.ok ? '✅ All evidence verified' : '⚠️ Problems found',
        [
          `${ok} photo(s) unchanged since capture.`,
          bad ? `${bad} photo(s) have been modified.` : null,
          missing ? `${missing} photo file(s) are missing.` : null,
          chain.ok ? 'Audit log is intact.' : `Audit log was tampered with (entry ${chain.brokenAt}).`,
        ].filter(Boolean).join('\n'),
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: t.background }}>
        <View style={[styles.header, { paddingTop: Platform.OS === 'android' ? insets.top + 12 : 18, borderBottomColor: t.outlineVariant }]}>
          <Text style={[styles.title, { color: t.onBackground, fontSize: fs(26) }]}>Settings</Text>
          <Pressable onPress={onClose} hitSlop={10} style={[styles.done, { backgroundColor: t.primaryVariant }]}>
            <Text style={{ color: t.primary, fontWeight: '700', fontSize: fs(16) }}>Done</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
          <Section title="Your details" footer="Printed on each photo so reviewers know who captured it.">
            <InputRow icon="person-outline" label="Full name" placeholder="e.g. Priya Sharma" value={settings.profile.name} onChangeText={(v) => setProfile('name', v)} maxLength={60} />
            <InputRow icon="business-outline" label="Organisation / department" placeholder="e.g. Public Works Dept." value={settings.profile.organization} onChangeText={(v) => setProfile('organization', v)} maxLength={80} />
            <InputRow icon="id-card-outline" label="Employee / badge ID" placeholder="Optional" value={settings.profile.employeeId} onChangeText={(v) => setProfile('employeeId', v)} maxLength={30} last />
          </Section>

          <Section title="What to print on photos">
            {STAMP_ROWS.map((r, i) => (
              <ToggleRow key={r.key} icon={r.icon} label={r.label} value={settings.stamp[r.key]} onChange={(v) => setStamp(r.key, v)} last={i === STAMP_ROWS.length - 1} />
            ))}
          </Section>

          <Section title="Coordinate format" footer={settings.coordFormat === 'dms' ? 'Example: 28°36\'50.2"N 77°12\'32.6"E' : 'Example: 28.613939° N, 77.209056° E'}>
            <Segmented
              options={[{ value: 'decimal', label: 'Decimal' }, { value: 'dms', label: 'Degrees (DMS)' }]}
              value={settings.coordFormat}
              onChange={(v) => update({ coordFormat: v })}
            />
          </Section>

          <Section title="Easy use">
            <ToggleRow icon="text-outline" label="Larger text & buttons" hint="Easier to read outdoors and for older eyes" value={settings.largeText} onChange={(v) => update({ largeText: v })} />
            <ToggleRow icon="images-outline" label="Also save to phone gallery" hint="Keeps a copy even if LatCam is uninstalled" value={settings.saveToGallery} onChange={(v) => update({ saveToGallery: v })} last />
          </Section>

          <Section
            title="Security & compliance"
            footer="Every photo gets a unique Evidence ID and a SHA-256 fingerprint at capture. Captures and deletions are written to a hash-chained audit log, so any later change to a photo or to the log is detected."
          >
            <ToggleRow icon="lock-closed-outline" label="App lock" hint="Fingerprint, face or phone PIN to open LatCam" value={settings.appLock} onChange={toggleAppLock} />
            <NavRow
              icon={audit && !audit.ok ? 'warning-outline' : 'shield-checkmark-outline'}
              tint={audit ? (audit.ok ? t.success : t.error) : undefined}
              label="Audit log"
              value={audit ? `${audit.entries} entries · ${audit.ok ? 'Intact' : 'Tampered'}` : '…'}
            />
            {checking ? (
              <View style={styles.checking}><ActivityIndicator color={t.primary} /><Text style={{ color: t.onSurfaceVariant, fontSize: fs(14) }}>Checking every photo…</Text></View>
            ) : (
              <NavRow icon="checkmark-done-outline" label="Verify all photos now" onPress={verifyAll} last />
            )}
          </Section>

          <Section title="About">
            <NavRow icon="information-circle-outline" label="Version" value={Constants.expoConfig?.version ?? '—'} />
            <NavRow icon="refresh-outline" label="Show welcome guide again" onPress={() => { update({ onboarded: false }); onClose(); }} last />
          </Section>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontWeight: '800' },
  done: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 20 },
  checking: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 56 },
});
