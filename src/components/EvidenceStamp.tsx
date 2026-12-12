import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { Profile, StampFields } from '../storage/settings';
import { compassPoint, CoordFormat, formatCoords, formatDate, formatTime, tzOffset } from '../utils/format';

export interface StampData {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  altitude: number | null;
  heading: number | null;
  address: string | null;
  mocked: boolean;
  date: Date;
  profile: Profile;
  project: string;
  note: string;
  /** null while previewing — the id is assigned at capture */
  evidenceId: string | null;
}

interface Props {
  data: StampData;
  fields: StampFields;
  coordFormat: CoordFormat;
  /** 1 = on-screen preview size; the saved photo uses a larger scale */
  scale?: number;
}

const SEP = '   |   ';

/** Plain, neutral data strip printed on the photo — no app branding. */
export const EvidenceStamp: React.FC<Props> = ({ data, fields, coordFormat, scale = 1 }) => {
  const s = (n: number) => n * scale;
  const base = { fontSize: s(10.5), lineHeight: s(14.5) };
  const hasFix = data.latitude !== null && data.longitude !== null;

  const position = [
    fields.coords ? (hasFix ? formatCoords(data.latitude!, data.longitude!, coordFormat) : 'Acquiring position…') : null,
    fields.accuracy && hasFix && data.accuracy !== null ? `Accuracy ±${Math.round(data.accuracy)} m` : null,
    fields.altitude && data.altitude !== null ? `Alt ${Math.round(data.altitude)} m` : null,
    fields.heading && data.heading !== null ? `Bearing ${Math.round(data.heading)}° ${compassPoint(data.heading)}` : null,
  ].filter(Boolean).join(SEP);

  const capturedBy = [data.profile.name, data.profile.organization, data.profile.employeeId && `ID ${data.profile.employeeId}`]
    .filter(Boolean)
    .join(', ');
  const projectNote = [data.project, data.note].filter(Boolean).join(' — ');
  const dateTime = `${formatDate(data.date)}  ${formatTime(data.date)}  ${tzOffset(data.date)}`;

  const T = ({ children, style }: { children: React.ReactNode; style?: object }) => (
    <Text style={[styles.text, base, style]} allowFontScaling={false}>
      {children}
    </Text>
  );

  return (
    <View style={[styles.strip, { borderRadius: s(3), paddingVertical: s(7), paddingHorizontal: s(9) }]}>
      {fields.address && data.address && (
        <T style={[styles.primary, { fontSize: s(12), lineHeight: s(16), marginBottom: s(2) }]}>{data.address}</T>
      )}
      {position !== '' && <T style={styles.mono}>{position}</T>}
      {(fields.dateTime || fields.evidenceId) && (
        <View style={styles.split}>
          <T style={[styles.mono, { flex: 1 }]}>{fields.dateTime ? dateTime : ''}</T>
          {fields.evidenceId && (
            <T style={[styles.mono, styles.muted]}>Ref {data.evidenceId ?? '····-····-····'}</T>
          )}
        </View>
      )}
      {fields.capturedBy && capturedBy !== '' && <T>{capturedBy}</T>}
      {fields.projectNote && projectNote !== '' && <T>{projectNote}</T>}
      {data.mocked && <T style={styles.warn}>Location source: simulated (mock provider detected)</T>}
    </View>
  );
};

const styles = StyleSheet.create({
  strip: { backgroundColor: 'rgba(0, 0, 0, 0.58)', alignSelf: 'stretch' },
  text: { color: 'rgba(255,255,255,0.92)', fontWeight: '400', letterSpacing: 0.15 },
  primary: { color: '#FFFFFF', fontWeight: '600' },
  mono: { fontVariant: ['tabular-nums'] },
  muted: { color: 'rgba(255,255,255,0.7)' },
  split: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  warn: { color: '#FFC107', fontWeight: '600' },
});
