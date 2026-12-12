import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import { useMonetTheme } from '../theme/useMonetTheme';
import { useFontScale, useSettings } from '../storage/settings';
import { PrimaryButton } from './ui';

/** Re-lock only after the app has been in the background this long (share sheets, permission dialogs, etc. are shorter). */
const RELOCK_AFTER_MS = 30_000;

export function AppLockGate({ children }: { children: React.ReactNode }) {
  const t = useMonetTheme();
  const fs = useFontScale();
  const { settings } = useSettings();
  const [locked, setLocked] = useState(settings.appLock);
  const backgroundedAt = useRef<number | null>(null);
  const authenticating = useRef(false);

  const unlock = useCallback(async () => {
    if (authenticating.current) return;
    authenticating.current = true;
    try {
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock LatCam', cancelLabel: 'Cancel' });
      if (res.success) setLocked(false);
    } finally {
      authenticating.current = false;
    }
  }, []);

  useEffect(() => {
    if (!settings.appLock) setLocked(false);
  }, [settings.appLock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') backgroundedAt.current = Date.now();
      if (s === 'active' && settings.appLock && backgroundedAt.current && Date.now() - backgroundedAt.current > RELOCK_AFTER_MS) {
        setLocked(true);
      }
      if (s === 'active') backgroundedAt.current = null;
    });
    return () => sub.remove();
  }, [settings.appLock]);

  useEffect(() => {
    if (locked) unlock();
  }, [locked, unlock]);

  if (!locked) return <>{children}</>;

  return (
    <View style={[styles.container, { backgroundColor: t.background }]}>
      <View style={[styles.icon, { backgroundColor: t.primaryVariant }]}>
        <Ionicons name="lock-closed" size={48} color={t.primary} />
      </View>
      <Text style={[styles.title, { color: t.onBackground, fontSize: fs(26) }]}>LatCam is locked</Text>
      <Text style={[styles.sub, { color: t.onSurfaceVariant, fontSize: fs(16) }]}>Use your fingerprint, face or phone PIN to open your evidence photos.</Text>
      <View style={{ alignSelf: 'stretch' }}>
        <PrimaryButton label="Unlock" icon="finger-print" onPress={unlock} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 },
  icon: { width: 110, height: 110, borderRadius: 55, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  title: { fontWeight: '800' },
  sub: { textAlign: 'center', lineHeight: 23, marginBottom: 12 },
});
