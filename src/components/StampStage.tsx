import React, { useCallback, useEffect, useRef } from 'react';
import { View, StyleSheet, useWindowDimensions, Platform } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { EvidenceStamp, StampData } from './EvidenceStamp';
import { useSettings } from '../storage/settings';
import { saveEvidencePhoto, SaveResult } from '../utils/savePhoto';
import { compositeStamp, normalizePhoto, readBase64 } from '../utils/composite';
import type { CaptureSource } from '../storage/evidence';

/** Layout width the stamp is rendered at before being scaled onto the photo. */
const STAGE_WIDTH = 1080;
/** Gap between the stamp and the photo edge, at on-screen preview size. */
export const STAMP_MARGIN = 12;

export interface StampJob {
  uri: string;
  width: number;
  height: number;
  data: StampData & { evidenceId: string };
  source: CaptureSource;
}

export type StampOutcome = { ok: true; result: SaveResult } | { ok: false; error: unknown };

/**
 * Saves a stamped photo:
 *  1. renders ONLY the stamp off-screen and captures it as a transparent PNG,
 *  2. draws it onto the photo's original pixels with Skia (the photo itself is never
 *     screenshotted, so its brightness and colours are untouched),
 *  3. stores it as evidence.
 * The stamp is laid out at screen-preview proportions, so the result matches the preview.
 */
export function StampStage({ job, onFinish }: { job: StampJob | null; onFinish: (o: StampOutcome) => void }) {
  const { settings } = useSettings();
  const { width: screenW } = useWindowDimensions();
  const stampRef = useRef<React.ComponentRef<typeof View>>(null);
  const processing = useRef(false);

  useEffect(() => {
    processing.current = false;
  }, [job]);

  const process = useCallback(async () => {
    if (!job || !stampRef.current || processing.current) return;
    processing.current = true;
    try {
      // Let the stamp finish layout and paint
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))));
      const stampPng = await captureRef(stampRef, { format: 'png', result: 'base64' });

      // Android camera photos are already upright JPEGs; picked photos (and iOS captures)
      // may rely on an EXIF rotation flag or be HEIC, so bake them into an upright JPEG first
      const photoUri = job.source === 'manual' || Platform.OS === 'ios' ? await normalizePhoto(job.uri) : job.uri;
      const out = compositeStamp(await readBase64(photoUri), stampPng);

      const result = await saveEvidencePhoto(out.base64, job.data, { width: out.width, height: out.height }, settings.saveToGallery, job.source);
      onFinish({ ok: true, result });
    } catch (error) {
      console.error('Stamp/save error', error);
      onFinish({ ok: false, error });
    }
  }, [job, settings.saveToGallery, onFinish]);

  // Fallback in case onLayout never fires
  useEffect(() => {
    if (!job) return;
    const timer = setTimeout(process, 1500);
    return () => clearTimeout(timer);
  }, [job, process]);

  if (!job) return null;
  const k = STAGE_WIDTH / screenW;

  return (
    <View style={styles.offscreen} pointerEvents="none">
      {/* Transparent, full photo-width strip: margins + stamp. Captured as PNG with alpha. */}
      <View
        ref={stampRef}
        collapsable={false}
        onLayout={process}
        style={{ width: STAGE_WIDTH, paddingHorizontal: STAMP_MARGIN * k, paddingBottom: STAMP_MARGIN * k, backgroundColor: 'transparent' }}
      >
        <EvidenceStamp data={job.data} fields={settings.stamp} coordFormat={settings.coordFormat} scale={k} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', top: 0, left: 0, opacity: 0.01, zIndex: -1 },
});
