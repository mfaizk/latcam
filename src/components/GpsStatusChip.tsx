import React, { useEffect } from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, cancelAnimation } from 'react-native-reanimated';
import { compassPoint, gpsQuality } from '../utils/format';
import { useFontScale } from '../storage/settings';
import type { LiveLocation } from '../hooks/useLiveLocation';

const COLORS = { none: '#9AA4B2', poor: '#FF6B6B', fair: '#FFB020', good: '#3DDC84' };
const LABELS = { none: 'Searching GPS…', poor: 'Weak GPS', fair: 'Fair GPS', good: 'Strong GPS' };

/** Live GPS quality indicator; tapping it asks for location when it is off. */
export function GpsStatusChip({ loc, onPress }: { loc: LiveLocation; onPress: () => void }) {
  const fs = useFontScale();
  const off = loc.permission === 'denied' || loc.permission === 'blocked';
  const q = gpsQuality(loc.latitude === null ? null : loc.accuracy ?? 999);
  const color = off ? COLORS.poor : COLORS[q];

  const pulse = useSharedValue(1);
  useEffect(() => {
    if (q === 'none' && !off) pulse.value = withRepeat(withTiming(0.3, { duration: 700 }), -1, true);
    else {
      cancelAnimation(pulse);
      pulse.value = 1;
    }
  }, [q, off, pulse]);
  const dotStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  const label = off ? 'Location off · Tap to turn on' : LABELS[q];
  const detail = !off && loc.accuracy !== null && loc.latitude !== null ? `±${Math.round(loc.accuracy)} m` : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}${detail ? `, accuracy ${detail}` : ''}`}
      style={styles.chip}
    >
      <Animated.View style={[styles.dot, { backgroundColor: color }, dotStyle]} />
      <Text style={[styles.text, { fontSize: fs(13) }]}>{label}</Text>
      {detail && <Text style={[styles.detail, { fontSize: fs(13), color }]}>{detail}</Text>}
      {!off && loc.heading !== null && (
        <View style={styles.heading}>
          <Ionicons name="compass-outline" size={fs(14)} color="#FFFFFF" />
          <Text style={[styles.text, { fontSize: fs(12) }]}>{compassPoint(loc.heading)}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, alignSelf: 'flex-start' },
  dot: { width: 9, height: 9, borderRadius: 5 },
  text: { color: '#FFFFFF', fontWeight: '600' },
  detail: { fontWeight: '700' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 4, paddingLeft: 8, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.25)' },
});
