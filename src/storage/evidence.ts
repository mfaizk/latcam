/**
 * Evidence ledger — an append-only, hash-chained audit log.
 *
 * Every capture and deletion is appended as an entry whose
 * `hash` covers its own content plus the previous entry's hash. Editing or
 * removing any past entry breaks the chain, which `verifyChain()` detects.
 *
 * Each capture stores the SHA-256 of the final JPEG bytes, so anyone can
 * re-check a shared photo with `shasum -a 256 <file>` (or the in-app Verify).
 */
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import { readJson, writeJson } from './jsonFile';
import type { Profile } from './settings';

/** camera = live GPS + device clock; manual = location/time typed in by the user */
export type CaptureSource = 'camera' | 'manual';

export interface EvidenceRecord {
  evidenceId: string;
  fileName: string;
  /** SHA-256 (hex) of the saved JPEG file */
  sha256: string;
  capturedAt: string; // ISO-8601 UTC
  tzOffset: string; // e.g. GMT+05:30
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null; // metres
  altitude: number | null; // metres
  heading: number | null; // degrees, 0 = north
  address: string | null;
  mockLocation: boolean;
  capturedBy: Profile;
  project: string;
  note: string;
  device: { model: string | null; os: string | null; osVersion: string | null };
  appVersion: string | null;
  width: number;
  height: number;
  sizeBytes: number;
  /** Missing on records from older versions, which were all camera captures */
  source?: CaptureSource;
  /** When the stamp was applied (differs from capturedAt for manual entries) */
  stampedAt?: string;
}

type EntryBody =
  | { type: 'capture'; record: EvidenceRecord }
  | { type: 'delete'; evidenceId: string; fileName: string }
  // Written by earlier versions (PDF report feature, since removed); kept so old logs still verify
  | { type: 'export'; evidenceIds: string[]; format: 'pdf' };

export type LedgerEntry = EntryBody & {
  seq: number;
  at: string;
  prevHash: string;
  hash: string;
};

export interface EvidenceItem extends EvidenceRecord {
  deletedAt?: string;
}

const FILE = 'latcam_ledger.json';
const GENESIS = '0'.repeat(64);

let cache: LedgerEntry[] | null = null;
let queue: Promise<unknown> = Promise.resolve();

// ─── Hashing ──────────────────────────────────────────────────────────────────

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/^data:[^,]+,/, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** SHA-256 of the bytes encoded by a base64 string (matches `shasum -a 256`). */
export async function sha256OfBase64(b64: string): Promise<string> {
  const bytes = base64ToBytes(b64);
  return toHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes as unknown as BufferSource));
}

export async function sha256OfFile(uri: string): Promise<string> {
  const b64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
  return sha256OfBase64(b64);
}

function hashEntry(e: Omit<LedgerEntry, 'hash'>): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify(e));
}

/** Human-friendly unique reference, e.g. 7K2Q-9XMD-4HTR */
export function newEvidenceId(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 symbols, no 0/O/1/I confusion
  const bytes = Crypto.getRandomBytes(12);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

// ─── Ledger I/O ───────────────────────────────────────────────────────────────

async function load(): Promise<LedgerEntry[]> {
  if (!cache) cache = await readJson<LedgerEntry[]>(FILE, []);
  return cache;
}

function append(body: EntryBody): Promise<LedgerEntry> {
  const run = async () => {
    const entries = await load();
    const prev = entries[entries.length - 1];
    const base = {
      ...body,
      seq: (prev?.seq ?? 0) + 1,
      at: new Date().toISOString(),
      prevHash: prev?.hash ?? GENESIS,
    } as Omit<LedgerEntry, 'hash'>;
    const entry = { ...base, hash: await hashEntry(base) } as LedgerEntry;
    const next = [...entries, entry];
    await writeJson(FILE, next);
    cache = next;
    return entry;
  };
  // Serialise writes so concurrent captures never fork the chain
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}

export const recordCapture = (record: EvidenceRecord) => append({ type: 'capture', record });
export const recordDelete = (evidenceId: string, fileName: string) =>
  append({ type: 'delete', evidenceId, fileName });

/** All evidence records keyed by file name (deleted ones keep a `deletedAt`). */
export async function getEvidence(): Promise<Map<string, EvidenceItem>> {
  const map = new Map<string, EvidenceItem>();
  for (const e of await load()) {
    if (e.type === 'capture') map.set(e.record.fileName, { ...e.record });
    else if (e.type === 'delete') {
      const item = map.get(e.fileName);
      if (item) item.deletedAt = e.at;
    }
  }
  return map;
}

export async function ledgerSize(): Promise<number> {
  return (await load()).length;
}

/** Re-computes every hash link. Returns the first broken sequence number, if any. */
export async function verifyChain(): Promise<{ ok: boolean; entries: number; brokenAt?: number }> {
  const entries = await load();
  let prevHash = GENESIS;
  for (const e of entries) {
    const { hash, ...rest } = e;
    if (e.prevHash !== prevHash || (await hashEntry(rest)) !== hash) {
      return { ok: false, entries: entries.length, brokenAt: e.seq };
    }
    prevHash = hash;
  }
  return { ok: true, entries: entries.length };
}

export type IntegrityStatus = 'authentic' | 'modified' | 'unregistered' | 'missing';

export async function verifyPhoto(uri: string, record: EvidenceRecord | undefined): Promise<IntegrityStatus> {
  if (!record) return 'unregistered';
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return 'missing';
    return (await sha256OfFile(uri)) === record.sha256 ? 'authentic' : 'modified';
  } catch {
    return 'missing';
  }
}
