import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as LegacyMediaLibrary from 'expo-media-library/legacy';
import { EvidenceItem, getEvidence, recordDelete } from './evidence';
import { dateFromFileName } from '../utils/format';

export interface GalleryPhoto {
  uri: string;
  fileName: string;
  date: Date;
  record?: EvidenceItem;
}

/** All LatCam photos on disk, newest first, joined with their evidence records. */
export async function loadPhotos(): Promise<GalleryPhoto[]> {
  const dir = FileSystem.documentDirectory;
  if (!dir) return [];
  const [files, evidence] = await Promise.all([FileSystem.readDirectoryAsync(dir), getEvidence()]);
  return files
    .filter((f) => f.startsWith('latcam_') && f.endsWith('.jpg'))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    .map((fileName) => {
      const uri = `${dir}${fileName}`;
      const record = evidence.get(fileName);
      return {
        uri,
        fileName,
        record,
        date: record ? new Date(record.capturedAt) : dateFromFileName(uri) ?? new Date(0),
      };
    });
}

/** Deletes the file but keeps an audit trail entry in the ledger. */
export async function deletePhoto(p: GalleryPhoto): Promise<void> {
  await FileSystem.deleteAsync(p.uri, { idempotent: true });
  if (p.record) await recordDelete(p.record.evidenceId, p.fileName);
}

export function matchesSearch(p: GalleryPhoto, q: string): boolean {
  if (!q) return true;
  const r = p.record;
  const hay = [
    p.fileName,
    p.date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }),
    r?.evidenceId, r?.address, r?.project, r?.note, r?.capturedBy.name, r?.capturedBy.organization,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}

export type GalleryPermission = 'granted' | 'denied' | 'blocked';

/** Write-only access is enough to add photos to the phone's Photos / Gallery app. */
export async function ensureGalleryPermission(): Promise<GalleryPermission> {
  let perm = await MediaLibrary.getPermissionsAsync(true);
  if (!perm.granted && perm.canAskAgain) perm = await MediaLibrary.requestPermissionsAsync(true);
  return perm.granted ? 'granted' : perm.canAskAgain ? 'denied' : 'blocked';
}

/**
 * Adds one file to the phone's Photos / Gallery app.
 *
 * Since SDK 58 the root `expo-media-library` export is the new API and the old
 * `saveToLibraryAsync` there only throws. Use `Asset.create()` and fall back to
 * the legacy add-only save, which works with write-only permission everywhere.
 */
export async function addToPhoneGallery(uri: string): Promise<void> {
  try {
    await MediaLibrary.Asset.create(uri);
  } catch (e) {
    console.warn('Asset.create failed, using legacy save', e);
    await LegacyMediaLibrary.saveToLibraryAsync(uri);
  }
}

/** Copies photos to the phone gallery one by one, reporting progress. */
export async function saveToPhoneGallery(
  list: GalleryPhoto[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ saved: number; failed: number }> {
  let saved = 0;
  let failed = 0;
  for (const p of list) {
    try {
      await addToPhoneGallery(p.uri);
      saved++;
    } catch (e) {
      console.warn('Could not save to gallery', p.fileName, e);
      failed++;
    }
    onProgress?.(saved + failed, list.length);
  }
  return { saved, failed };
}
