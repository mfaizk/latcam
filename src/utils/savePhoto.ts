import * as FileSystem from 'expo-file-system/legacy';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { addExifMetadata } from './metadataHelper';
import { tzOffset } from './format';
import { CaptureSource, EvidenceRecord, recordCapture, sha256OfBase64 } from '../storage/evidence';
import type { StampData } from '../components/EvidenceStamp';
import { addToPhoneGallery, ensureGalleryPermission } from '../storage/photos';

export interface SaveResult {
  uri: string;
  evidenceId: string;
  savedToLibrary: boolean;
}

/**
 * Takes the stamped image rendered by view-shot, embeds EXIF, stores it,
 * fingerprints it (SHA-256) and appends it to the evidence ledger.
 */
export async function saveEvidencePhoto(
  stampedUri: string,
  data: StampData & { evidenceId: string },
  size: { width: number; height: number },
  saveToGallery: boolean,
  source: CaptureSource = 'camera',
): Promise<SaveResult> {
  const raw = await FileSystem.readAsStringAsync(stampedUri, { encoding: 'base64' });

  const capturedBy = [data.profile.name, data.profile.organization, data.profile.employeeId]
    .filter(Boolean)
    .join(', ');
  const description = [`Ref ${data.evidenceId}`, source === 'manual' ? 'Location and time entered manually' : null, data.project, data.note, data.address]
    .filter(Boolean)
    .join(' | ');

  const final = addExifMetadata(raw, {
    latitude: data.latitude,
    longitude: data.longitude,
    altitude: data.altitude,
    accuracy: data.accuracy,
    heading: data.heading,
    date: data.date,
    evidenceId: data.evidenceId,
    capturedBy,
    description,
  });

  // Use the save time, not the stamped time, so manual entries with the same date never overwrite each other
  const fileName = `latcam_${Date.now()}.jpg`;
  const uri = `${FileSystem.documentDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, final, { encoding: 'base64' });
  FileSystem.deleteAsync(stampedUri, { idempotent: true }).catch(() => undefined);

  const info = await FileSystem.getInfoAsync(uri);
  const record: EvidenceRecord = {
    evidenceId: data.evidenceId,
    fileName,
    sha256: await sha256OfBase64(final),
    capturedAt: data.date.toISOString(),
    tzOffset: tzOffset(data.date),
    latitude: data.latitude,
    longitude: data.longitude,
    accuracy: data.accuracy,
    altitude: data.altitude,
    heading: data.heading,
    address: data.address,
    mockLocation: data.mocked,
    capturedBy: data.profile,
    project: data.project,
    note: data.note,
    device: { model: Device.modelName, os: Platform.OS, osVersion: Device.osVersion },
    appVersion: Constants.expoConfig?.version ?? null,
    width: size.width,
    height: size.height,
    sizeBytes: info.exists ? info.size : 0,
    source,
    stampedAt: new Date().toISOString(),
  };
  await recordCapture(record);

  let savedToLibrary = false;
  if (saveToGallery) {
    try {
      if ((await ensureGalleryPermission()) === 'granted') {
        await addToPhoneGallery(uri);
        savedToLibrary = true;
      }
    } catch {
      // Gallery copy is optional — the evidence copy is already safe
    }
  }

  return { uri, evidenceId: data.evidenceId, savedToLibrary };
}
