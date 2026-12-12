import { useCallback, useEffect, useRef, useState } from 'react';
import { FALLBACK_SECTOR_CENTER } from '../data/sectorData';
import type { CitizenLocationState } from '../types/citizen';

export function useCitizenLocation() {
  const [location, setLocation] = useState<CitizenLocationState>({
    coords: FALLBACK_SECTOR_CENTER,
    accuracy: null,
    status: 'locating',
    isFallback: true,
    errorMessage: null,
    lastUpdated: null,
  });

  const watchIdRef = useRef<number | null>(null);
  const hasLiveFixRef = useRef(false);

  const startTracking = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      hasLiveFixRef.current = false;
      setLocation({
        coords: FALLBACK_SECTOR_CENTER,
        accuracy: null,
        status: 'fallback',
        isFallback: true,
        errorMessage:
          'Geolocation is not supported by this browser. Using default emergency sector.',
        lastUpdated: Date.now(),
      });
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    setLocation((prev) => ({
      ...prev,
      status: prev.status === 'live' ? 'live' : 'locating',
      errorMessage: null,
    }));

    const onSuccess = (pos: GeolocationPosition) => {
      hasLiveFixRef.current = true;
      setLocation({
        coords: {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        },
        accuracy: Math.round(pos.coords.accuracy),
        status: 'live',
        isFallback: false,
        errorMessage: null,
        lastUpdated: pos.timestamp || Date.now(),
      });
    };

    const onError = (err: GeolocationPositionError) => {
      // Keep last valid live fix if watchPosition encounters a transient timeout
      if (hasLiveFixRef.current) return;

      let message =
        'Unable to acquire live GPS signal. Showing fallback emergency sector.';
      if (err.code === err.PERMISSION_DENIED) {
        message =
          'Location permission denied. Enable browser location access for live GPS tracking; showing fallback emergency sector.';
      } else if (err.code === err.POSITION_UNAVAILABLE) {
        message =
          'GPS position unavailable. Showing fallback emergency sector until signal is restored.';
      } else if (err.code === err.TIMEOUT) {
        message =
          'GPS request timed out. Showing fallback emergency sector — tap Retry to try again.';
      }

      setLocation({
        coords: FALLBACK_SECTOR_CENTER,
        accuracy: null,
        status: 'fallback',
        isFallback: true,
        errorMessage: message,
        lastUpdated: Date.now(),
      });
    };

    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0,
    });

    watchIdRef.current = navigator.geolocation.watchPosition(
      onSuccess,
      onError,
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
      }
    );
  }, []);

  useEffect(() => {
    startTracking();
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [startTracking]);

  return {
    location,
    retryGps: startTracking,
  };
}
