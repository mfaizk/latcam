import * as FileSystem from 'expo-file-system/legacy';

/** Small JSON persistence helpers backed by files in the app's document directory. */

export function docPath(name: string): string {
  return `${FileSystem.documentDirectory}${name}`;
}

export async function readJson<T>(name: string, fallback: T): Promise<T> {
  try {
    const path = docPath(name);
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return fallback;
    return JSON.parse(await FileSystem.readAsStringAsync(path)) as T;
  } catch (e) {
    console.warn(`Could not read ${name}`, e);
    return fallback;
  }
}

/** Write via a temp file + move so a crash mid-write never leaves a corrupt file. */
export async function writeJson(name: string, data: unknown): Promise<void> {
  const path = docPath(name);
  const tmp = `${path}.tmp`;
  await FileSystem.writeAsStringAsync(tmp, JSON.stringify(data));
  await FileSystem.deleteAsync(path, { idempotent: true });
  await FileSystem.moveAsync({ from: tmp, to: path });
}
