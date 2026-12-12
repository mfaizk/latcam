import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Switch, TextInput, Platform, TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useMonetTheme, MonetTheme } from '../theme/useMonetTheme';
import { useFontScale } from '../storage/settings';

type IconName = keyof typeof Ionicons.glyphMap;

// ─── Labelled round button (camera / viewer controls) ─────────────────────────

export function LabeledIconButton({
  icon, label, onPress, active = false, size = 48, tint = '#FFFFFF', bg = 'rgba(0,0,0,0.45)', disabled,
}: {
  icon: IconName; label: string; onPress: () => void; active?: boolean; size?: number;
  tint?: string; bg?: string; disabled?: boolean;
}) {
  const fs = useFontScale();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [styles.labeled, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}
    >
      <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: active ? '#FFD54F' : bg }]}>
        <Ionicons name={icon} size={size * 0.48} color={active ? '#1A1A1A' : tint} />
      </View>
      <Text style={[styles.btnLabel, { fontSize: fs(11), color: tint }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

// ─── Primary pill button ──────────────────────────────────────────────────────

export function PrimaryButton({
  label, onPress, icon, variant = 'filled', disabled,
}: { label: string; onPress: () => void; icon?: IconName; variant?: 'filled' | 'tonal' | 'danger'; disabled?: boolean }) {
  const t = useMonetTheme();
  const fs = useFontScale();
  const bg = variant === 'filled' ? t.primary : variant === 'danger' ? t.error : t.primaryVariant;
  const fg = variant === 'filled' ? t.onPrimary : variant === 'danger' ? '#FFFFFF' : t.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.primary, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}
    >
      {icon && <Ionicons name={icon} size={fs(20)} color={fg} />}
      <Text style={[styles.primaryText, { color: fg, fontSize: fs(16) }]}>{label}</Text>
    </Pressable>
  );
}

// ─── Settings building blocks ─────────────────────────────────────────────────

export function Section({ title, footer, children }: { title: string; footer?: string; children: React.ReactNode }) {
  const t = useMonetTheme();
  const fs = useFontScale();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: t.primary, fontSize: fs(13) }]}>{title.toUpperCase()}</Text>
      <View style={[styles.sectionCard, { backgroundColor: t.surface, borderColor: t.outlineVariant }]}>{children}</View>
      {footer && <Text style={[styles.sectionFooter, { color: t.onSurfaceVariant, fontSize: fs(12) }]}>{footer}</Text>}
    </View>
  );
}

export function ToggleRow({
  icon, label, hint, value, onChange, last,
}: { icon: IconName; label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  const t = useMonetTheme();
  const fs = useFontScale();
  return (
    <Pressable onPress={() => onChange(!value)} style={[styles.row, !last && rowDivider(t)]} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <RowIcon icon={icon} t={t} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: t.onSurface, fontSize: fs(16) }]}>{label}</Text>
        {hint && <Text style={[styles.rowHint, { color: t.onSurfaceVariant, fontSize: fs(12.5) }]}>{hint}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: t.surfaceVariant, true: t.primary }}
        thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
        ios_backgroundColor={t.surfaceVariant}
      />
    </Pressable>
  );
}

export function NavRow({
  icon, label, value, onPress, last, tint,
}: { icon: IconName; label: string; value?: string; onPress?: () => void; last?: boolean; tint?: string }) {
  const t = useMonetTheme();
  const fs = useFontScale();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, !last && rowDivider(t), pressed && { opacity: 0.6 }]}>
      <RowIcon icon={icon} t={t} tint={tint} />
      <Text style={[styles.rowLabel, { flex: 1, color: tint ?? t.onSurface, fontSize: fs(16) }]}>{label}</Text>
      {value !== undefined && (
        <Text style={[styles.rowValue, { color: t.onSurfaceVariant, fontSize: fs(14) }]} numberOfLines={1}>
          {value}
        </Text>
      )}
      {onPress && <Ionicons name="chevron-forward" size={18} color={t.onSurfaceVariant} />}
    </Pressable>
  );
}

export function InputRow({
  icon, label, last, ...input
}: { icon: IconName; label: string; last?: boolean } & TextInputProps) {
  const t = useMonetTheme();
  const fs = useFontScale();
  return (
    <View style={[styles.row, !last && rowDivider(t)]}>
      <RowIcon icon={icon} t={t} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowHint, { color: t.onSurfaceVariant, fontSize: fs(12.5) }]}>{label}</Text>
        <TextInput
          placeholderTextColor={t.onSurfaceVariant + '99'}
          style={[styles.input, { color: t.onSurface, fontSize: fs(16) }]}
          {...input}
        />
      </View>
    </View>
  );
}

export function Segmented<T extends string>({
  options, value, onChange,
}: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const t = useMonetTheme();
  const fs = useFontScale();
  return (
    <View style={[styles.segment, { backgroundColor: t.surfaceVariant }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.segmentItem, on && { backgroundColor: t.primary }]}>
            <Text style={{ color: on ? t.onPrimary : t.onSurface, fontWeight: '600', fontSize: fs(14) }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function RowIcon({ icon, t, tint }: { icon: IconName; t: MonetTheme; tint?: string }) {
  return (
    <View style={[styles.rowIcon, { backgroundColor: t.surfaceVariant }]}>
      <Ionicons name={icon} size={18} color={tint ?? t.primary} />
    </View>
  );
}

const rowDivider = (t: MonetTheme) => ({ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.outlineVariant });

// ─── Toast ────────────────────────────────────────────────────────────────────

export interface ToastMessage {
  text: string;
  sub?: string;
  icon?: IconName;
  color?: string;
}

/** Non-blocking status message; returns [element, show]. */
export function useToast(top: number): [React.ReactNode, (m: ToastMessage) => void] {
  const [msg, setMsg] = useState<(ToastMessage & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fs = useFontScale();

  const show = useCallback((m: ToastMessage) => {
    if (timer.current) clearTimeout(timer.current);
    setMsg({ ...m, key: Date.now() });
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const node = msg ? (
    <Animated.View
      key={msg.key}
      entering={FadeInUp.springify().damping(16)}
      exiting={FadeOutUp}
      pointerEvents="box-none"
      style={[styles.toastWrap, { top }]}
    >
      <Pressable onPress={() => setMsg(null)} style={styles.toast} accessibilityLiveRegion="polite">
        <Ionicons name={msg.icon ?? 'checkmark-circle'} size={fs(24)} color={msg.color ?? '#3DDC84'} />
        <View style={{ flexShrink: 1 }}>
          <Text style={[styles.toastText, { fontSize: fs(15) }]}>{msg.text}</Text>
          {msg.sub && <Text style={[styles.toastSub, { fontSize: fs(12.5) }]}>{msg.sub}</Text>}
        </View>
      </Pressable>
    </Animated.View>
  ) : null;

  return [node, show];
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  labeled: { alignItems: 'center', gap: 4, minWidth: 60 },
  circle: { alignItems: 'center', justifyContent: 'center' },
  btnLabel: { fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },

  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 100, paddingVertical: 15, paddingHorizontal: 24, minHeight: 52 },
  primaryText: { fontWeight: '700' },

  section: { marginBottom: 22 },
  sectionTitle: { fontWeight: '700', letterSpacing: 0.8, marginBottom: 8, marginLeft: 6 },
  sectionCard: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  sectionFooter: { marginTop: 8, marginHorizontal: 8, lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontWeight: '500' },
  rowHint: { marginTop: 1, lineHeight: 17 },
  rowValue: { maxWidth: '45%' },
  input: { paddingVertical: Platform.OS === 'ios' ? 4 : 0, fontWeight: '500' },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 3, margin: 12 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10 },

  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 100 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(20,24,32,0.96)', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, maxWidth: 520, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  toastText: { color: '#FFFFFF', fontWeight: '700' },
  toastSub: { color: 'rgba(255,255,255,0.75)', marginTop: 2 },
});
