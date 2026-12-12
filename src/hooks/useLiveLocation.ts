import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import * as Location from 'expo-location';
import { formatAddress } from '../utils/format';

export interface LiveLocation {
  permission: 'unknown' | 'granted' | 'denied' | 'blocked';
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  altitude: number | null;
  heading: number | null;
  address: string | null;
  mocked: boolean;
  /** ms since epoch of the last GPS fix */
  fixTime: number | null;
}

const GEOCODE_MIN_DISTANCE_M = 25;
const GEOCODE_MIN_INTERVAL_MS = 15000;

function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function useLiveLocation(): LiveLocation & { request: () => Promise<void> } {
  const [state, setState] = useState<LiveLocation>({
    permission: 'unknown',
    latitude: null,
    longitude: null,
    accuracy: null,
    altitude: null,
    heading: null,
    address: null,
    mocked: false,
    fixTime: null,
  });
  const lastGeocode = useRef<{ lat: number; lng: number; at: number } | null>(null);

  const checkPermission = useCallback(async (ask: boolean) => {
    let perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted && ask && perm.canAskAgain) {
      perm = await Location.requestForegroundPermissionsAsync();
    }
    setState((s) => ({
      ...s,
      permission: perm.granted ? 'granted' : perm.canAskAgain ? 'denied' : 'blocked',
    }));
  }, []);

  useEffect(() => {
    checkPermission(true);
  }, [checkPermission]);

  const request = useCallback(async () => {
    const perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted && !perm.canAskAgain) {
      await Linking.openSettings();
      return;
    }
    await checkPermission(true);
  }, [checkPermission]);

  useEffect(() => {
    if (state.permission !== 'granted') return;
    let cancelled = false;
    const subs: Location.LocationSubscription[] = [];

    const geocode = async (lat: number, lng: number) => {
      const last = lastGeocode.current;
      const now = Date.now();
      if (
        last &&
        distanceM(last.lat, last.lng, lat, lng) < GEOCODE_MIN_DISTANCE_M &&
        now - last.at < GEOCODE_MIN_INTERVAL_MS
      ) {
        return;
      }
      lastGeocode.current = { lat, lng, at: now };
      try {
        const res = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        if (!cancelled && res.length > 0) setState((s) => ({ ...s, address: formatAddress(res[0]) || s.address }));
      } catch {
        // Offline or geocoder unavailable — coordinates are still recorded
      }
    };

    const onFix = (loc: Location.LocationObject) => {
      if (cancelled) return;
      setState((s) => ({
        ...s,
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        accuracy: loc.coords.accuracy,
        altitude: loc.coords.altitude,
        mocked: !!loc.mocked,
        fixTime: loc.timestamp,
      }));
      geocode(loc.coords.latitude, loc.coords.longitude);
    };

    (async () => {
      // Show something quickly, then refine with high-accuracy updates
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (last) onFix(last);
      subs.push(
        await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2000, distanceInterval: 1 },
          onFix,
        ),
      );
      try {
        subs.push(
          await Location.watchHeadingAsync((h) => {
            if (cancelled) return;
            const deg = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
            setState((s) => (s.heading !== null && Math.abs(s.heading - deg) < 2 ? s : { ...s, heading: deg }));
          }),
        );
      } catch {
        // No compass on this device
      }
      if (cancelled) subs.forEach((s) => s.remove());
    })();

    return () => {
      cancelled = true;
      subs.forEach((s) => s.remove());
    };
  }, [state.permission]);

  return { ...state, request };
}
