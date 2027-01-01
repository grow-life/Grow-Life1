import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  Clock,
  Crosshair,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Radio,
  Route as RouteIcon,
  ShieldCheck,
  Square,
} from 'lucide-react';
import {
  isNativeAndroidRuntime,
  requestLocationPermissionAndCoords,
} from '../utils/nativeAndroidBridge.ts';
import {
  clinicianBackgroundGps,
  type BackgroundGpsStatus,
} from '../utils/backgroundGpsTracker.ts';
import type { StaffMember, VisitRecord } from '../types/grow-life.ts';

interface PatientGpsNavigationPanelProps {
  mapsApiKey: string;
  quotaExceeded: boolean;
  authToken?: string | null;
  staffMember: StaffMember | null;
  staffList: StaffMember[];
  assignedVisits: VisitRecord[];
  selectedVisitId?: string;
  onSelectVisitId?: (visitId: string) => void;
  onBroadcastLocation: (
    staffId: string,
    coords: { lat: number; lng: number; etaMinutes: number; statusLabel: string },
  ) => Promise<void>;
  onMarkArrived?: (visitId: string) => Promise<void>;
}

interface NavStepItem {
  instruction: string;
  distanceLabel: string;
}

interface GooglePolylineInstance {
  setMap: (map: unknown) => void;
  setOptions: (opts: { strokeColor?: string; strokeOpacity?: number; strokeWeight?: number }) => void;
}

interface GoogleMapsGlobal {
  maps?: {
    LatLngBounds: new () => { extend: (pt: { lat: number; lng: number }) => void };
    Polyline: new (opts: {
      path: { lat: number; lng: number }[];
      strokeColor: string;
      strokeOpacity: number;
      strokeWeight: number;
      map: unknown;
    }) => GooglePolylineInstance;
  };
}

function haversineRoadKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.max(0.2, Number((2 * R * Math.asin(Math.sqrt(h)) * 1.25).toFixed(2)));
}

function stripInstructionHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const LiveTrafficLayerOverlay: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');

  useEffect(() => {
    if (!map || !mapsLib || !enabled) return;
    const { TrafficLayer } = mapsLib as unknown as {
      TrafficLayer?: new () => { setMap: (m: unknown) => void };
    };
    if (!TrafficLayer) return;
    const layer = new TrafficLayer();
    layer.setMap(map);
    return () => {
      layer.setMap(null);
    };
  }, [enabled, map, mapsLib]);

  return null;
};

interface NavigationRouteOverlayProps {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  recenterSignal: number;
  onRouteSummary: (info: { distanceKm: number; durationMin: number; steps: NavStepItem[] }) => void;
}

const NavigationRouteOverlay: React.FC<NavigationRouteOverlayProps> = ({
  origin,
  destination,
  recenterSignal,
  onRouteSummary,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<GooglePolylineInstance[]>([]);
  const lastOriginRef = useRef<{ lat: number; lng: number } | null>(null);
  const lastDestRef = useRef<{ lat: number; lng: number } | null>(null);

  const getGoogleMaps = () => (window as unknown as { google?: GoogleMapsGlobal }).google?.maps;

  const fitBoth = useCallback(() => {
    const gmaps = getGoogleMaps();
    if (!map || !gmaps) return;
    const bounds = new gmaps.LatLngBounds();
    bounds.extend(origin);
    bounds.extend(destination);
    map.fitBounds(bounds as never, { top: 72, right: 48, bottom: 56, left: 48 });
  }, [destination, map, origin]);

  useEffect(() => {
    if (recenterSignal > 0) {
      fitBoth();
    }
  }, [fitBoth, recenterSignal]);

  useEffect(() => {
    const gmaps = getGoogleMaps();
    if (!map || !gmaps) return;

    const prevOrigin = lastOriginRef.current;
    const prevDest = lastDestRef.current;
    const sameDest =
      prevDest &&
      Math.abs(prevDest.lat - destination.lat) < 0.0001 &&
      Math.abs(prevDest.lng - destination.lng) < 0.0001;
    const movedKm = prevOrigin ? haversineRoadKm(prevOrigin, origin) : 999;

    if (sameDest && movedKm < 0.05 && polylinesRef.current.length > 0) {
      return;
    }

    let cancelled = false;
    const clearLines = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    const drawFallback = () => {
      clearLines();
      const casing = new gmaps.Polyline({
        path: [origin, destination],
        strokeColor: '#FFFFFF',
        strokeOpacity: 0.95,
        strokeWeight: 8,
        map,
      });
      const line = new gmaps.Polyline({
        path: [origin, destination],
        strokeColor: '#0284C7',
        strokeOpacity: 0.95,
        strokeWeight: 4.5,
        map,
      });
      polylinesRef.current = [casing, line];
      const km = haversineRoadKm(origin, destination);
      onRouteSummary({
        distanceKm: km,
        durationMin: Math.max(3, Math.round((km / 22) * 60)),
        steps: [
          {
            instruction: 'Head toward the nearest main arterial road toward patient doorstep',
            distanceLabel: `${(km * 0.4).toFixed(1)} km`,
          },
          {
            instruction: 'Continue straight through main junction (watch live traffic overlay)',
            distanceLabel: `${(km * 0.45).toFixed(1)} km`,
          },
          {
            instruction: 'Arrive at patient home street and confirm arrival PIN',
            distanceLabel: `${Math.max(0.1, km * 0.15).toFixed(1)} km`,
          },
        ],
      });
      fitBoth();
    };

    if (!routesLib || !(routesLib as { Route?: unknown }).Route) {
      drawFallback();
      return () => clearLines();
    }

    lastOriginRef.current = origin;
    lastDestRef.current = destination;

    const request = {
      origin,
      destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
    };

    (routesLib as { Route: { computeRoutes: (req: unknown) => Promise<{ routes?: any[] }> } }).Route
      .computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        if (!routes || routes.length === 0) {
          drawFallback();
          return;
        }
        clearLines();
        const primaryRoute = routes[0];
        const casing = primaryRoute.createPolylines();
        casing.forEach((p: GooglePolylineInstance) => {
          p.setOptions({ strokeColor: '#FFFFFF', strokeOpacity: 0.95, strokeWeight: 9 });
          p.setMap(map);
        });
        const fg = primaryRoute.createPolylines();
        fg.forEach((p: GooglePolylineInstance) => {
          p.setOptions({ strokeColor: '#0284C7', strokeOpacity: 0.95, strokeWeight: 5 });
          p.setMap(map);
        });
        polylinesRef.current = [...casing, ...fg];

        const extractedSteps: NavStepItem[] = [];
        const legs = Array.isArray(primaryRoute.legs) ? primaryRoute.legs : [];
        for (const leg of legs) {
          const steps = Array.isArray(leg.steps) ? leg.steps : [];
          for (const step of steps) {
            const cleanText = stripInstructionHtml(String(step.instructions || 'Continue ahead'));
            if (!cleanText) continue;
            const meters = Number(step.distanceMeters || 0);
            const distanceLabel =
              meters >= 1000
                ? `${(meters / 1000).toFixed(1)} km`
                : meters > 0
                  ? `${Math.round(meters)} m`
                  : 'Next';
            extractedSteps.push({
              instruction: cleanText,
              distanceLabel,
            });
          }
        }

        const km = Number((((primaryRoute.distanceMeters ?? 0) as number) / 1000).toFixed(1));
        const durMin = Math.max(
          1,
          Math.round(((primaryRoute.durationMillis ?? 60000) as number) / 60000),
        );
        onRouteSummary({
          distanceKm: km > 0 ? km : haversineRoadKm(origin, destination),
          durationMin: durMin,
          steps:
            extractedSteps.length > 0
              ? extractedSteps
              : [
                  {
                    instruction: 'Follow highlighted driving corridor to patient doorstep',
                    distanceLabel: `${km > 0 ? km : haversineRoadKm(origin, destination)} km`,
                  },
                ],
        });

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        } else {
          fitBoth();
        }
      })
      .catch(() => {
        if (!cancelled) drawFallback();
      });

    return () => {
      cancelled = true;
      clearLines();
    };
  }, [destination, fitBoth, map, onRouteSummary, origin, routesLib]);

  return null;
};

const PatientDestinationMarker: React.FC<{
  position: { lat: number; lng: number };
  patientName: string;
  address: string;
}> = ({ position, patientName, address }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        onClick={() => setOpen((o) => !o)}
        title={`Patient: ${patientName}`}
        zIndex={40}
      >
        <div className="flex flex-col items-center">
          <div className="mb-1 rounded-lg bg-emerald-800 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-md whitespace-nowrap">
            Patient: {patientName.split(' ')[0]}
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-emerald-700 text-white shadow-lg">
            <MapPin className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="p-1 min-w-[170px]">
            <p className="text-xs font-bold text-slate-900">{patientName}</p>
            <p className="text-[11px] text-slate-600 mt-0.5">{address}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const PatientGpsNavigationPanel: React.FC<PatientGpsNavigationPanelProps> = ({
  mapsApiKey,
  quotaExceeded,
  authToken = null,
  staffMember,
  staffList,
  assignedVisits,
  selectedVisitId,
  onSelectVisitId,
  onBroadcastLocation,
  onMarkArrived,
}) => {
  const activeVisits = useMemo(
    () =>
      assignedVisits.filter(
        (v) => v.status !== 'completed' && v.status !== 'cancelled',
      ),
    [assignedVisits],
  );

  const activeVisit =
    activeVisits.find((v) => v.id === selectedVisitId) || activeVisits[0] || null;

  const activeClinician =
    (activeVisit && staffList.find((s) => s.id === activeVisit.staffId)) || staffMember;

  const [trafficEnabled, setTrafficEnabled] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [routeSummary, setRouteSummary] = useState<{
    distanceKm: number;
    durationMin: number;
    steps: NavStepItem[];
  } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);
  const [bgStatus, setBgStatus] = useState<BackgroundGpsStatus>({
    active: false,
    mode: 'idle',
    staffId: '',
    visitId: '',
    patientName: '',
    updateCount: 0,
    foregroundPermissionGranted: true,
    backgroundPermissionGranted: false,
  });
  const [bgBusy, setBgBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    void clinicianBackgroundGps.getStatus().then((snap) => {
      if (mounted) setBgStatus(snap);
    });
    const unsubscribe = clinicianBackgroundGps.subscribe((evt) => {
      if (!mounted) return;
      if (evt.error) {
        setGpsFeedback(evt.error);
      }
      setBgStatus((prev) => ({
        ...prev,
        active: evt.active,
        mode: evt.active
          ? isNativeAndroidRuntime()
            ? 'android_foreground_service'
            : 'web_watch'
          : 'idle',
        staffId: evt.staffId ?? prev.staffId,
        visitId: evt.visitId ?? prev.visitId,
        lastLat: evt.lat ?? prev.lastLat,
        lastLng: evt.lng ?? prev.lastLng,
        lastEta: evt.etaMinutes ?? prev.lastEta,
        lastUpdatedAt: evt.updatedAt ?? prev.lastUpdatedAt,
        updateCount: evt.updateCount ?? prev.updateCount,
      }));
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  if (!activeVisit || !activeClinician) {
    return (
      <section className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
        <Navigation className="mx-auto w-8 h-8 text-sky-600 dark:text-sky-400" />
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          No Active Patient Visits to Navigate Right Now
        </h3>
        <p className="mx-auto max-w-md text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          When a patient books you for a home visit, open this tab to see their doorstep pin, live road traffic, and turn-by-turn GPS directions.
        </p>
      </section>
    );
  }

  const origin = {
    lat: activeClinician.currentLocation.lat,
    lng: activeClinician.currentLocation.lng,
  };
  const destination = activeVisit.patientCoords;
  const fallbackKm = activeVisit.routeMetrics?.distanceKm ?? haversineRoadKm(origin, destination);
  const fallbackEta =
    activeVisit.routeMetrics?.etaMinutes ?? Math.max(4, Math.round((fallbackKm / 22) * 60));
  const distanceKm = routeSummary?.distanceKm ?? fallbackKm;
  const etaMin = routeSummary?.durationMin ?? fallbackEta;
  const trafficCond = activeVisit.routeMetrics?.trafficCondition || 'Moderate';
  const trafficDelay = activeVisit.routeMetrics?.trafficDelayMinutes ?? 4;
  const googleMapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=driving`;
  const showInteractiveGoogleMap = Boolean(mapsApiKey) && !quotaExceeded;

  const handleUseDeviceGps = async () => {
    setGpsBusy(true);
    setGpsFeedback(null);
    const result = await requestLocationPermissionAndCoords();
    if (!result.ok || result.lat === undefined || result.lng === undefined) {
      setGpsBusy(false);
      setGpsFeedback(
        result.error ||
          'Location permission denied — use "Move 1 Step Closer" to test navigation.',
      );
      return;
    }

    try {
      const lat = result.lat;
      const lng = result.lng;
      const km = haversineRoadKm({ lat, lng }, destination);
      const nextEta = Math.max(2, Math.round((km / 22) * 60));
      await onBroadcastLocation(activeClinician.id, {
        lat,
        lng,
        etaMinutes: nextEta,
        statusLabel: `Live GPS shared · ${km} km from ${activeVisit.patientName}`,
      });
      setGpsFeedback(`Live device GPS updated (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
    } catch {
      setGpsFeedback('Unable to broadcast live GPS right now.');
    } finally {
      setGpsBusy(false);
    }
  };

  const handleStepCloser = async () => {
    setGpsBusy(true);
    setGpsFeedback(null);
    try {
      const nextLat = Number((origin.lat + (destination.lat - origin.lat) * 0.3).toFixed(5));
      const nextLng = Number((origin.lng + (destination.lng - origin.lng) * 0.3).toFixed(5));
      const nextKm = haversineRoadKm({ lat: nextLat, lng: nextLng }, destination);
      const nextEta = Math.max(1, Math.round((nextKm / 22) * 60));
      await onBroadcastLocation(activeClinician.id, {
        lat: nextLat,
        lng: nextLng,
        etaMinutes: nextEta,
        statusLabel:
          nextEta <= 2
            ? `Arriving at ${activeVisit.patientName}'s doorstep`
            : `En route to ${activeVisit.patientName} · ${nextKm} km left`,
      });
      setGpsFeedback(`Clinician GPS advanced · ${nextKm} km left (${nextEta} min ETA)`);
    } finally {
      setGpsBusy(false);
    }
  };

  const handleToggleBackgroundGps = async () => {
    setBgBusy(true);
    setGpsFeedback(null);
    try {
      if (bgStatus.active) {
        const stopped = await clinicianBackgroundGps.stopTracking();
        setBgStatus(stopped);
        setGpsFeedback('Background GPS service paused.');
        return;
      }
      if (!authToken) {
        setGpsFeedback('Sign in again to authorize background GPS sync.');
        return;
      }
      const next = await clinicianBackgroundGps.startTracking({
        staffId: activeClinician.id,
        authToken,
        visitId: activeVisit.id,
        patientName: activeVisit.patientName,
        targetLat: destination.lat,
        targetLng: destination.lng,
        statusLabel: `En route to ${activeVisit.patientName}`,
        onBroadcastFallback: (coords) => onBroadcastLocation(activeClinician.id, coords),
      });
      setBgStatus(next);
      setGpsFeedback(
        next.mode === 'android_foreground_service'
          ? 'Android Foreground Location Service active — GPS stays live when minimized or screen-locked.'
          : 'Continuous GPS watch active — keep screen awake while driving.',
      );
    } catch (err) {
      setGpsFeedback(
        err instanceof Error ? err.message : 'Unable to start background GPS service.',
      );
    } finally {
      setBgBusy(false);
    }
  };

  const handleRequestAlwaysAllow = async () => {
    const res = await clinicianBackgroundGps.requestBackgroundLocationAllTheTime();
    if (res.granted) {
      setBgStatus((prev) => ({ ...prev, backgroundPermissionGranted: true }));
      setGpsFeedback('Android "Allow all the time" background location enabled.');
    } else if (res.openedSettings) {
      setGpsFeedback(
        'Opened App Info: select Permissions -> Location -> "Allow all the time" for uninterrupted minimized tracking.',
      );
    }
  };

  return (
    <section aria-label="Patient location and GPS navigation" className="space-y-4">
      {/* Unambiguous Direction Header */}
      <div className="rounded-3xl border border-sky-200 dark:border-sky-800/70 bg-gradient-to-r from-sky-50 via-white to-emerald-50 dark:from-sky-950/60 dark:via-slate-900 dark:to-emerald-950/50 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-sky-900 dark:text-sky-300">
            Doctor / Staff Outbound GPS · Driving to Patient Doorstep
          </p>
          <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
            Navigating to {activeVisit.patientName} — {activeVisit.serviceName}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Shows your live clinician GPS, patient home location, real-time traffic roads, and turn-by-turn directions.
          </p>
        </div>
        <a
          href={googleMapsDirectionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-sky-500 hover:to-teal-500 whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Navigation className="w-4 h-4" />
          Open Turn-by-Turn GPS
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Simple Patient Selector (only shown when clinician has multiple assigned patients) */}
      {activeVisits.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {activeVisits.map((v) => {
            const isSel = v.id === activeVisit.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectVisitId?.(v.id)}
                className={`rounded-xl border px-3.5 py-2 text-left text-xs whitespace-nowrap shrink-0 transition-colors min-h-[42px] ${
                  isSel
                    ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 font-semibold text-sky-950 dark:text-sky-200'
                    : 'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {v.patientName} · {v.routeMetrics?.distanceKm ?? '—'} km ({v.routeMetrics?.trafficCondition ?? 'Live'})
              </button>
            );
          })}
        </div>
      )}

      {/* 3 Simple Metrics Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">Distance &amp; Drive Time</span>
          <span className="mt-1 block font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            {distanceKm} km · {etaMin} min
          </span>
        </div>
        <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Real-Time Traffic Status
          </span>
          <span
            className={`mt-1 block text-base font-bold tabular-nums ${
              trafficCond === 'Heavy'
                ? 'text-red-700 dark:text-red-400'
                : trafficCond === 'Moderate'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {trafficCond} Traffic (+{trafficDelay} min)
          </span>
        </div>
        <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">Patient Location</span>
          <span className="mt-1 block text-xs font-semibold text-slate-900 dark:text-white truncate">
            {activeVisit.address}
          </span>
          <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {destination.lat.toFixed(4)}, {destination.lng.toFixed(4)}
          </span>
        </div>
      </div>

      {/* Main Map + Turn-by-Turn Steps Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          <div className="relative h-[400px] w-full bg-slate-100 dark:bg-slate-950">
            {showInteractiveGoogleMap ? (
              <APIProvider
                apiKey={mapsApiKey}
                libraries={['marker', 'routes', 'maps']}
                language="en"
                region="IN"
              >
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={destination}
                  defaultZoom={14}
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                  streetViewControl={false}
                  mapTypeControl={false}
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  className="h-full w-full"
                >
                  <LiveTrafficLayerOverlay enabled={trafficEnabled} />
                  <NavigationRouteOverlay
                    origin={origin}
                    destination={destination}
                    recenterSignal={recenterSignal}
                    onRouteSummary={setRouteSummary}
                  />

                  {/* Clinician Current GPS Marker */}
                  <AdvancedMarker
                    position={origin}
                    title={`You (${activeClinician.name})`}
                    zIndex={50}
                  >
                    <div className="flex flex-col items-center">
                      <div className="mb-1 rounded-lg bg-sky-900 px-2 py-0.5 text-[10px] font-bold text-white shadow-md whitespace-nowrap">
                        You (Live GPS)
                      </div>
                      <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-sky-600 text-white shadow-lg">
                        <Navigation className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>
                  </AdvancedMarker>

                  <PatientDestinationMarker
                    position={destination}
                    patientName={activeVisit.patientName}
                    address={activeVisit.address}
                  />
                </GoogleMap>
              </APIProvider>
            ) : (
              <div className="flex h-full w-full flex-col justify-between bg-slate-100 dark:bg-slate-950 p-5 pt-16">
                <div className="relative flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <svg viewBox="0 0 600 300" className="h-full w-full">
                    <defs>
                      <pattern id="nav-grid" width="36" height="36" patternUnits="userSpaceOnUse">
                        <path d="M 36 0 L 0 0 0 36" fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="1" />
                      </pattern>
                    </defs>
                    <rect width="600" height="300" fill="url(#nav-grid)" />
                    {(() => {
                      const dx = (origin.lng - destination.lng) * 6500;
                      const dy = (destination.lat - origin.lat) * 6500;
                      const ox = Math.max(54, Math.min(546, 330 + dx));
                      const oy = Math.max(46, Math.min(254, 155 + dy));
                      const cx = (ox + 330) / 2;
                      const cy = Math.min(oy, 155) - 24;
                      return (
                        <>
                          <path
                            d={`M ${ox} ${oy} Q ${cx} ${cy} 330 155`}
                            fill="none"
                            stroke={
                              trafficCond === 'Heavy'
                                ? '#DC2626'
                                : trafficCond === 'Moderate'
                                  ? '#D97706'
                                  : '#0EA5E9'
                            }
                            strokeWidth="5"
                            strokeLinecap="round"
                          />
                          <circle cx={ox} cy={oy} r="11" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="3" />
                          <text x={ox + 15} y={oy + 4} fontSize="11" fontWeight="700" fill="currentColor" className="text-slate-900 dark:text-white">
                            You (GPS)
                          </text>
                        </>
                      );
                    })()}
                    <circle cx="330" cy="155" r="12" fill="#10B981" stroke="#FFFFFF" strokeWidth="3" />
                    <text x="346" y="159" fontSize="11" fontWeight="700" fill="currentColor" className="text-slate-900 dark:text-white">
                      Patient: {activeVisit.patientName.split(' ')[0]}
                    </text>
                  </svg>
                </div>
              </div>
            )}

            {/* Floating Map Top Controls */}
            <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
              <div className="pointer-events-auto rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white shadow-md backdrop-blur-md">
                Route: You → {activeVisit.patientName} ({distanceKm} km · {etaMin} min)
              </div>
              <div className="pointer-events-auto flex items-center gap-2">
                {showInteractiveGoogleMap && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTrafficEnabled((prev) => !prev)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold shadow-md backdrop-blur-md min-h-[38px] ${
                        trafficEnabled
                          ? 'border-sky-600 bg-sky-600 text-white'
                          : 'border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {trafficEnabled ? 'Live Traffic: On' : 'Live Traffic: Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecenterSignal((s) => s + 1)}
                      aria-label="Recenter navigation route"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 shadow-md hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Crosshair className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Simple Action Bar */}
          <div className="border-t border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={bgBusy}
                data-testid="toggle-background-gps-btn"
                onClick={() => void handleToggleBackgroundGps()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white min-h-[44px] disabled:opacity-60 ${
                  bgStatus.active
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-gradient-to-r from-sky-700 to-teal-700 hover:from-sky-600 hover:to-teal-600'
                }`}
              >
                {bgStatus.active ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop Background GPS
                  </>
                ) : (
                  <>
                    <Radio className="w-4 h-4" />
                    Start Background GPS (Minimized OK)
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={gpsBusy}
                onClick={handleUseDeviceGps}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 min-h-[44px]"
              >
                <LocateFixed className="w-4 h-4" />
                Use My Live GPS
              </button>
              <button
                type="button"
                disabled={gpsBusy}
                onClick={() => void handleStepCloser()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 min-h-[44px]"
              >
                <Navigation className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                Move 1 Step Closer
              </button>
              {onMarkArrived && activeVisit.status === 'en_route' && (
                <button
                  type="button"
                  onClick={() => void onMarkArrived(activeVisit.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 min-h-[44px]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Mark Arrived at Doorstep
                </button>
              )}
            </div>

            <div
              data-testid="clinician-background-gps-card"
              className={`rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                bgStatus.active
                  ? 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100'
                  : 'border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 text-slate-700 dark:text-slate-200'
              }`}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  <ShieldCheck
                    className={`w-4 h-4 shrink-0 ${
                      bgStatus.active
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <span>
                    {bgStatus.active
                      ? bgStatus.mode === 'android_foreground_service'
                        ? 'Android Foreground Location Service Running'
                        : 'Live GPS Watch Active'
                      : 'Android Background GPS Service Ready'}
                  </span>
                </div>
                <p className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {bgStatus.active
                    ? bgStatus.lastLat !== undefined && bgStatus.lastLng !== undefined
                      ? `${bgStatus.lastLat.toFixed(4)}, ${bgStatus.lastLng.toFixed(4)} · ETA ${bgStatus.lastEta ?? etaMin} min · ${bgStatus.updateCount} fixes sent`
                      : 'Acquiring GPS satellite lock… Safe to switch to Google Maps.'
                    : 'Keeps sending live ETA to patient when Grow-Life is minimized or screen-locked.'}
                </p>
              </div>
              {isNativeAndroidRuntime() && !bgStatus.backgroundPermissionGranted && (
                <button
                  type="button"
                  onClick={() => void handleRequestAlwaysAllow()}
                  className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 min-h-[36px] shrink-0"
                >
                  Allow All the Time
                </button>
              )}
            </div>
          </div>
          {gpsFeedback && (
            <div className="border-t border-slate-100 dark:border-slate-800 bg-sky-50/70 dark:bg-sky-950/50 px-4 py-2.5 text-xs font-medium text-sky-950 dark:text-sky-200">
              {gpsFeedback}
            </div>
          )}
        </div>

        {/* Simple Turn-by-Turn Steps Panel */}
        <div className="lg:col-span-4 rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <RouteIcon className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Turn-by-Turn Directions</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeVisit.routeMetrics?.advisory || 'Traffic-aware route to patient doorstep'}
                </p>
              </div>
            </div>

            <ol className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {(routeSummary?.steps || [
                {
                  instruction: 'Start from your live location toward patient road corridor',
                  distanceLabel: `${(distanceKm * 0.45).toFixed(1)} km`,
                },
                {
                  instruction: 'Follow main arterial road (monitor real-time traffic colors)',
                  distanceLabel: `${(distanceKm * 0.4).toFixed(1)} km`,
                },
                {
                  instruction: `Arrive at ${activeVisit.address}`,
                  distanceLabel: `${Math.max(0.1, distanceKm * 0.15).toFixed(1)} km`,
                },
              ]).map((step, idx) => (
                <li
                  key={`nav-step-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-600 text-[10px] font-bold text-white shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="text-slate-700 dark:text-slate-200 leading-snug">{step.instruction}</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {step.distanceLabel}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
            Note: This page strictly guides you to your assigned patient. To track a specialist coming for your own personal service, open <strong>Track Coming Person</strong>.
          </p>
        </div>
      </div>
    </section>
  );
};
