import React, { useCallback, useEffect, useRef } from 'react';
import { View, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { EvidenceStamp, StampData } from './EvidenceStamp';
import { useSettings } from '../storage/settings';
import { saveEvidencePhoto, SaveResult } from '../utils/savePhoto';
import type { CaptureSource } from '../storage/evidence';

/** Width (in layout units) of the off-screen canvas the final photo is rendered on. */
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
 * Renders photo + stamp off-screen, flattens it into a JPEG and saves it as evidence.
 * The stamp is laid out at screen-preview size and scaled, so the saved photo matches the preview.
 */
export function StampStage({ job, onFinish }: { job: StampJob | null; onFinish: (o: StampOutcome) => void }) {
  const { settings } = useSettings();
  const { width: screenW } = useWindowDimensions();
  const stageRef = useRef<React.ComponentRef<typeof View>>(null);
  const processing = useRef(false);

  useEffect(() => {
    processing.current = false;
  }, [job]);

  const process = useCallback(async () => {
    if (!job || !stageRef.current || processing.current) return;
    processing.current = true;
    try {
      // Wait for the decoded photo and stamp to actually be drawn before capturing
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 250))));
      const stamped = await captureRef(stageRef, { format: 'jpg', quality: 0.92, result: 'tmpfile' });
      const result = await saveEvidencePhoto(stamped, job.data, { width: job.width, height: job.height }, settings.saveToGallery, job.source);
      onFinish({ ok: true, result });
    } catch (error) {
      console.error('Stamp/save error', error);
      onFinish({ ok: false, error });
    }
  }, [job, settings.saveToGallery, onFinish]);

  // Fallback in case the image's onLoadEnd never fires
  useEffect(() => {
    if (!job) return;
    const timer = setTimeout(process, 2500);
    return () => clearTimeout(timer);
  }, [job, process]);

  if (!job) return null;
  const k = STAGE_WIDTH / screenW;

  return (
    <View style={styles.offscreen} pointerEvents="none">
      <View ref={stageRef} collapsable={false} style={{ width: STAGE_WIDTH, height: (job.height / job.width) * STAGE_WIDTH, backgroundColor: '#000' }}>
        {/* fadeDuration=0: Android fades images in over 300 ms by default; capturing mid-fade
            blends the photo with the black background and makes the saved photo darker. */}
        <Image source={{ uri: job.uri }} style={StyleSheet.absoluteFill} fadeDuration={0} onLoadEnd={process} />
        <View style={{ flex: 1, justifyContent: 'flex-end', padding: STAMP_MARGIN * k }}>
          <EvidenceStamp data={job.data} fields={settings.stamp} coordFormat={settings.coordFormat} scale={k} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', top: 0, left: 0, opacity: 0.01, zIndex: -1 },
});
