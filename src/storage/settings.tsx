import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { CoordFormat } from '../utils/format';
import { readJson, writeJson } from './jsonFile';

export interface Profile {
  name: string;
  organization: string;
  employeeId: string;
}

export interface StampFields {
  address: boolean;
  coords: boolean;
  accuracy: boolean;
  altitude: boolean;
  heading: boolean;
  dateTime: boolean;
  capturedBy: boolean;
  projectNote: boolean;
  evidenceId: boolean;
}

export interface Settings {
  onboarded: boolean;
  profile: Profile;
  stamp: StampFields;
  coordFormat: CoordFormat;
  /** Bigger text and buttons for easier reading */
  largeText: boolean;
  /** Also save a copy to the phone's Photos / Gallery app */
  saveToGallery: boolean;
  /** Require fingerprint / face / device PIN to open the app */
  appLock: boolean;
  /** Current project / site, stamped on every photo until changed */
  project: string;
  /** Current note, stamped on every photo until cleared */
  note: string;
}

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  profile: { name: '', organization: '', employeeId: '' },
  stamp: {
    address: true,
    coords: true,
    accuracy: true,
    altitude: false,
    heading: true,
    dateTime: true,
    capturedBy: true,
    projectNote: true,
    evidenceId: true,
  },
  coordFormat: 'decimal',
  largeText: false,
  saveToGallery: true,
  appLock: false,
  project: '',
  note: '',
};

const FILE = 'latcam_settings.json';

interface SettingsContextValue {
  settings: Settings;
  loaded: boolean;
  update: (patch: Partial<Settings>) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(settings);

  useEffect(() => {
    readJson<Partial<Settings>>(FILE, {}).then((saved) => {
      // Merge so settings added in later versions get their defaults
      const merged: Settings = {
        ...DEFAULT_SETTINGS,
        ...saved,
        profile: { ...DEFAULT_SETTINGS.profile, ...saved.profile },
        stamp: { ...DEFAULT_SETTINGS.stamp, ...saved.stamp },
      };
      latest.current = merged;
      setSettings(merged);
      setLoaded(true);
    });
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setSettings(next);
    writeJson(FILE, next).catch((e) => console.warn('Could not save settings', e));
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, loaded, update }}>{children}</SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}

/** Font-size helper honouring the "larger text" setting. */
export function useFontScale(): (size: number) => number {
  const { settings } = useSettings();
  const k = settings.largeText ? 1.25 : 1;
  return useCallback((size: number) => Math.round(size * k), [k]);
}
