import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, useWindowDimensions, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, SharedValue, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, Extrapolation } from 'react-native-reanimated';
import { useMonetTheme } from '../theme/useMonetTheme';
import { useFontScale, useSettings } from '../storage/settings';
import { InputRow, PrimaryButton, ToggleRow } from '../components/ui';

type IconName = keyof typeof Ionicons.glyphMap;

const SLIDES: { icon: IconName; title: string; body: string; points: { icon: IconName; text: string }[] }[] = [
  {
    icon: 'location',
    title: 'Photos with proof of place & time',
    body: 'Every photo is stamped with the address, GPS coordinates, accuracy, compass direction, date and time.',
    points: [
      { icon: 'checkmark-circle', text: 'Works for site visits, inspections and field surveys' },
      { icon: 'checkmark-circle', text: 'Coordinates are also saved inside the photo file' },
    ],
  },
  {
    icon: 'shield-checkmark',
    title: 'Tamper-proof evidence',
    body: 'Each photo gets a unique Evidence ID and a digital fingerprint. If anyone edits the photo, LatCam shows it.',
    points: [
      { icon: 'finger-print', text: 'SHA-256 fingerprint saved at capture' },
      { icon: 'list', text: 'Audit log records every capture and deletion' },
      { icon: 'warning', text: 'Fake GPS apps are detected and flagged' },
    ],
  },
  {
    icon: 'images',
    title: 'Organised & secure',
    body: 'Find any photo by place, project, note or reference, and share the original file straight from the gallery.',
    points: [
      { icon: 'search', text: 'Search the gallery and swipe through photos' },
      { icon: 'checkmark-done', text: 'Long-press photos to select several' },
      { icon: 'lock-closed', text: 'Optional app lock with fingerprint or face' },
    ],
  },
];

export function OnboardingScreen() {
  const t = useMonetTheme();
  const fs = useFontScale();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { settings, update } = useSettings();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const [profile, setProfile] = useState(settings.profile);
  const scrollX = useSharedValue(0);
  const total = SLIDES.length + 1;
  const last = page === total - 1;

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  const goTo = (i: number) => {
    scrollRef.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };

  const finish = () => update({ onboarded: true, profile: { name: profile.name.trim(), organization: profile.organization.trim(), employeeId: profile.employeeId.trim() } });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.flex, { backgroundColor: t.background }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <View style={styles.brand}>
          <Ionicons name="camera" size={22} color={t.primary} />
          <Text style={[styles.brandText, { color: t.onBackground, fontSize: fs(20) }]}>LatCam</Text>
        </View>
        {!last && (
          <Pressable onPress={() => goTo(total - 1)} hitSlop={12}>
            <Text style={{ color: t.primary, fontWeight: '700', fontSize: fs(16) }}>Skip</Text>
          </Pressable>
        )}
      </View>

      <Animated.ScrollView
        ref={scrollRef as any}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {SLIDES.map((s, i) => (
          <View key={s.title} style={[styles.page, { width }]}>
            <SlideIcon icon={s.icon} index={i} scrollX={scrollX} width={width} />
            <Text style={[styles.title, { color: t.onBackground, fontSize: fs(28) }]}>{s.title}</Text>
            <Text style={[styles.body, { color: t.onSurfaceVariant, fontSize: fs(17) }]}>{s.body}</Text>
            <View style={styles.points}>
              {s.points.map((p) => (
                <View key={p.text} style={[styles.point, { backgroundColor: t.surface, borderColor: t.outlineVariant }]}>
                  <Ionicons name={p.icon} size={fs(22)} color={t.primary} />
                  <Text style={[styles.pointText, { color: t.onSurface, fontSize: fs(15) }]}>{p.text}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}

        {/* Profile page */}
        <ScrollView style={{ width }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          <Animated.View entering={FadeInDown} style={[styles.heroIcon, { backgroundColor: t.primaryVariant }]}>
            <Ionicons name="person" size={52} color={t.primary} />
          </Animated.View>
          <Text style={[styles.title, { color: t.onBackground, fontSize: fs(28) }]}>Who is taking photos?</Text>
          <Text style={[styles.body, { color: t.onSurfaceVariant, fontSize: fs(16) }]}>
            Your details are printed on each photo. You can skip this and add them later in Settings.
          </Text>
          <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.outlineVariant }]}>
            <InputRow icon="person-outline" label="Full name" placeholder="e.g. Priya Sharma" value={profile.name} onChangeText={(name) => setProfile((p) => ({ ...p, name }))} maxLength={60} />
            <InputRow icon="business-outline" label="Organisation / department" placeholder="e.g. Public Works Dept." value={profile.organization} onChangeText={(organization) => setProfile((p) => ({ ...p, organization }))} maxLength={80} />
            <InputRow icon="id-card-outline" label="Employee / badge ID (optional)" placeholder="e.g. PWD-2041" value={profile.employeeId} onChangeText={(employeeId) => setProfile((p) => ({ ...p, employeeId }))} maxLength={30} last />
          </View>
          <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.outlineVariant, marginTop: 14 }]}>
            <ToggleRow icon="text-outline" label="Larger text & buttons" hint="Easier to read" value={settings.largeText} onChange={(v) => update({ largeText: v })} last />
          </View>
        </ScrollView>
      </Animated.ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.dots}>
          {Array.from({ length: total }, (_, i) => (
            <Dot key={i} index={i} scrollX={scrollX} width={width} color={t.primary} />
          ))}
        </View>
        <PrimaryButton
          label={last ? 'Start taking photos' : 'Next'}
          icon={last ? 'camera' : 'arrow-forward'}
          onPress={last ? finish : () => goTo(page + 1)}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function SlideIcon({ icon, index, scrollX, width }: { icon: IconName; index: number; scrollX: SharedValue<number>; width: number }) {
  const t = useMonetTheme();
  const style = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      transform: [
        { scale: interpolate(scrollX.value, input, [0.5, 1, 0.5], Extrapolation.CLAMP) },
        { rotate: `${interpolate(scrollX.value, input, [-30, 0, 30], Extrapolation.CLAMP)}deg` },
      ],
      opacity: interpolate(scrollX.value, input, [0, 1, 0], Extrapolation.CLAMP),
    };
  });
  return (
    <Animated.View style={[styles.heroIcon, { backgroundColor: t.primaryVariant }, style]}>
      <Ionicons name={icon} size={56} color={t.primary} />
    </Animated.View>
  );
}

function Dot({ index, scrollX, width, color }: { index: number; scrollX: SharedValue<number>; width: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      width: interpolate(scrollX.value, input, [8, 26, 8], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.value, input, [0.35, 1, 0.35], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, paddingBottom: 6 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: { fontWeight: '800' },
  page: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24, alignItems: 'stretch' },
  heroIcon: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 28 },
  title: { fontWeight: '800', textAlign: 'center', lineHeight: 36 },
  body: { textAlign: 'center', lineHeight: 25, marginTop: 12, marginBottom: 22 },
  points: { gap: 10 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  pointText: { flex: 1, fontWeight: '500', lineHeight: 21 },
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  footer: { paddingHorizontal: 24, gap: 18 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { height: 8, borderRadius: 4 },
});
