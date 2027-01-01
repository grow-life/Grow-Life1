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
  Bike,
  Check,
  Crosshair,
  Home,
  Lock,
  MessageSquare,
  Navigation,
  Pause,
  Phone,
  Play,
  Share2,
  ShieldCheck,
  Star,
} from 'lucide-react';
import type { StaffMember, UserProfile, VisitRecord } from '../types/grow-life.ts';
import {
  AnimatedStatusLabel,
  DoorstepVisitStatusBadge,
  LivePulseIndicator,
  MotionCard,
} from './MotionCard.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { VisitInfoAndCallModal } from './VisitInfoAndCallModal.tsx';
import { AppointmentProgressStepper } from './overview/AppointmentProgressStepper.tsx';
import { CareEmptyState } from './CareEmptyState.tsx';

interface LiveTrackingMapProps {
  mapsApiKey: string;
  quotaExceeded: boolean;
  staffList: StaffMember[];
  patientCoords: { lat: number; lng: number };
  currentUser: UserProfile | null;
  authToken: string | null;
  wsConnected: boolean;
  selectedStaffId?: string;
  onSelectStaffId?: (staffId: string) => void;
  visits?: VisitRecord[];
  onBroadcastStep: (
    staffId: string,
    coords: { lat: number; lng: number; etaMinutes: number; statusLabel: string },
  ) => Promise<void>;
  onSimulateStep?: (staffId: string, target: { lat: number; lng: number }) => Promise<void>;
  onOpenChat: (staffId: string, visitId?: string, patientId?: string) => void;
  onOpenPatientNav?: () => void;
  onOpenAuth?: (portal?: 'patient' | 'staff') => void;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function computePinCode(seed: string): string[] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 9000;
  }
  const code = String(1000 + hash);
  return code.split('');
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

interface RouteOverlayProps {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  recenterSignal: number;
  onRouteInfo: (info: { distanceKm: number; durationMin: number } | null) => void;
}

const IncomingTrafficLayer: React.FC<{ enabled: boolean }> = ({ enabled }) => {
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

const RapidoRouteOverlay: React.FC<RouteOverlayProps> = ({
  origin,
  destination,
  recenterSignal,
  onRouteInfo,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<GooglePolylineInstance[]>([]);
  const lastRouteOriginRef = useRef<{ lat: number; lng: number } | null>(null);
  const boundsFittedRef = useRef(false);

  const getGoogleMaps = () => (window as unknown as { google?: GoogleMapsGlobal }).google?.maps;

  const fitOriginAndDest = useCallback(() => {
    const gmaps = getGoogleMaps();
    if (!map || !gmaps) return;
    const bounds = new gmaps.LatLngBounds();
    bounds.extend(origin);
    bounds.extend(destination);
    map.fitBounds(bounds as never, { top: 72, right: 48, bottom: 56, left: 48 });
  }, [destination, map, origin]);

  useEffect(() => {
    if (recenterSignal > 0) {
      fitOriginAndDest();
    }
  }, [fitOriginAndDest, recenterSignal]);

  useEffect(() => {
    const gmaps = getGoogleMaps();
    if (!map || !gmaps) return;

    // Avoid re-calling Routes API if specialist moved less than ~40m since last route computation
    const prev = lastRouteOriginRef.current;
    const movedKm = prev ? haversineKm(prev, origin) : 999;
    if (prev && movedKm < 0.04 && polylinesRef.current.length > 0) {
      return;
    }

    let cancelled = false;
    const clearLines = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    const drawFallbackLine = () => {
      clearLines();
      const bgLine = new gmaps.Polyline({
        path: [origin, destination],
        strokeColor: '#FFFFFF',
        strokeOpacity: 0.9,
        strokeWeight: 8,
        map,
      });
      const fgLine = new gmaps.Polyline({
        path: [origin, destination],
        strokeColor: '#047857',
        strokeOpacity: 0.95,
        strokeWeight: 4.5,
        map,
      });
      polylinesRef.current = [bgLine, fgLine];
      const km = haversineKm(origin, destination);
      onRouteInfo({
        distanceKm: Number(km.toFixed(1)),
        durationMin: Math.max(1, Math.round((km / 24) * 60)),
      });
      if (!boundsFittedRef.current) {
        boundsFittedRef.current = true;
        fitOriginAndDest();
      }
    };

    if (!routesLib || !(routesLib as { Route?: unknown }).Route) {
      drawFallbackLine();
      return () => clearLines();
    }

    lastRouteOriginRef.current = origin;
    const request = {
      origin,
      destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    (routesLib as { Route: { computeRoutes: (req: unknown) => Promise<{ routes?: any[] }> } }).Route
      .computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        if (!routes || routes.length === 0) {
          drawFallbackLine();
          return;
        }
        clearLines();
        const primaryRoute = routes[0];
        const casingLines: GooglePolylineInstance[] = primaryRoute.createPolylines();
        casingLines.forEach((p) => {
          p.setOptions({ strokeColor: '#FFFFFF', strokeOpacity: 0.95, strokeWeight: 9 });
          p.setMap(map);
        });
        const mainLines: GooglePolylineInstance[] = primaryRoute.createPolylines();
        mainLines.forEach((p) => {
          p.setOptions({ strokeColor: '#047857', strokeOpacity: 0.95, strokeWeight: 5 });
          p.setMap(map);
        });
        polylinesRef.current = [...casingLines, ...mainLines];

        const distKm = (primaryRoute.distanceMeters ?? 0) / 1000;
        const durMin = Math.max(1, Math.round((primaryRoute.durationMillis ?? 60000) / 60000));
        onRouteInfo({
          distanceKm: Number(distKm.toFixed(1)),
          durationMin: durMin,
        });

        if (!boundsFittedRef.current) {
          boundsFittedRef.current = true;
          if (primaryRoute.viewport) {
            map.fitBounds(primaryRoute.viewport);
          } else {
            fitOriginAndDest();
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          drawFallbackLine();
        }
      });

    return () => {
      cancelled = true;
      clearLines();
    };
  }, [destination, fitOriginAndDest, map, onRouteInfo, origin, routesLib]);

  return null;
};

interface StaffMarkerProps {
  staff: StaffMember;
  position: { lat: number; lng: number };
  selected: boolean;
  infoOpen: boolean;
  onSelect: (staffId: string) => void;
  onCloseInfo: () => void;
}

const RapidoSpecialistMarker: React.FC<StaffMarkerProps> = ({
  staff,
  position,
  selected,
  infoOpen,
  onSelect,
  onCloseInfo,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const handleClick = useCallback(() => {
    onSelect(staff.id);
  }, [onSelect, staff.id]);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        onClick={handleClick}
        title={`${staff.name} (${staff.currentLocation.etaMinutes} min)`}
        zIndex={selected ? 50 : 10}
      >
        <div className="relative flex flex-col items-center">
          {selected && (
            <div className="mb-1 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white shadow-md whitespace-nowrap tabular-nums">
              <LivePulseIndicator tone="live" size="xs" testId="map-marker-live-pulse" />
              <AnimatedStatusLabel statusKey={`marker-eta-${staff.id}-${staff.currentLocation.etaMinutes}`}>
                {staff.currentLocation.etaMinutes} min
              </AnimatedStatusLabel>
            </div>
          )}
          <div className="relative flex items-center justify-center">
            {selected && (
              <span
                aria-hidden="true"
                className="grow-life-eta-ripple pointer-events-none absolute -inset-2 rounded-full border-2 border-emerald-400/75"
              />
            )}
            <div
              className={`relative flex items-center justify-center rounded-full border-2 border-white shadow-lg transition-transform ${
                selected
                  ? 'h-10 w-10 bg-amber-400 text-slate-900 scale-110'
                  : staff.verificationStatus === 'verified'
                    ? 'h-8 w-8 bg-emerald-700 text-white'
                    : 'h-8 w-8 bg-amber-600 text-white'
              }`}
              style={{
                transform: selected ? `rotate(${Math.min(25, Math.max(-25, staff.currentLocation.headingDeg % 45 - 20))}deg)` : undefined,
              }}
            >
              <Bike className={selected ? 'w-5 h-5' : 'w-4 h-4'} aria-hidden="true" />
            </div>
          </div>
        </div>
      </AdvancedMarker>
      {infoOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={onCloseInfo}>
          <div className="p-1 min-w-[180px]">
            <p className="text-xs font-bold text-slate-900">{staff.name}</p>
            <p className="text-[11px] text-slate-600">{staff.roleTitle}</p>
            <p className="mt-1 text-[11px] font-semibold text-emerald-800 tabular-nums">
              {staff.currentLocation.etaMinutes} min away · {staff.currentLocation.speedKmh} km/h
            </p>
            <p className="text-[11px] text-slate-500">{staff.currentLocation.statusLabel}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const LiveTrackingMap: React.FC<LiveTrackingMapProps> = ({
  mapsApiKey,
  quotaExceeded,
  staffList,
  patientCoords,
  currentUser,
  authToken,
  wsConnected,
  selectedStaffId: controlledStaffId,
  onSelectStaffId,
  visits = [],
  onBroadcastStep,
  onSimulateStep,
  onOpenChat,
  onOpenPatientNav,
  onOpenAuth,
}) => {
  const { t } = useLanguage();
  const isSignedIn = Boolean(currentUser);
  const personalBookedVisits = useMemo(
    () =>
      currentUser
        ? visits.filter(
            (v) =>
              v.patientId === currentUser.id &&
              v.status !== 'cancelled' &&
              v.status !== 'completed',
          )
        : [],
    [currentUser, visits],
  );

  const incomingStaffOptions = useMemo(() => {
    const others = currentUser?.staffId
      ? staffList.filter((s) => s.id !== currentUser.staffId)
      : staffList;
    return others.length > 0 ? others : staffList;
  }, [currentUser?.staffId, staffList]);

  const [internalStaffId, setInternalStaffId] = useState<string>(
    personalBookedVisits[0]?.staffId || incomingStaffOptions[0]?.id || 'staff-doc-1',
  );
  const rawSelectedId = controlledStaffId || internalStaffId;
  const effectiveSelectedId =
    currentUser?.staffId && rawSelectedId === currentUser.staffId
      ? personalBookedVisits[0]?.staffId || incomingStaffOptions[0]?.id || rawSelectedId
      : rawSelectedId;

  const selectStaff = useCallback(
    (id: string) => {
      setInternalStaffId(id);
      if (onSelectStaffId) onSelectStaffId(id);
      setInfoOpenStaffId(id);
    },
    [onSelectStaffId],
  );

  const [infoOpenStaffId, setInfoOpenStaffId] = useState<string>('');
  const [broadcasting, setBroadcasting] = useState(false);
  const [liveRideActive, setLiveRideActive] = useState(true);
  const [trafficEnabled, setTrafficEnabled] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [routeInfo, setRouteInfo] = useState<{ distanceKm: number; durationMin: number } | null>(null);
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const activeStaff =
    incomingStaffOptions.find((s) => s.id === effectiveSelectedId) ||
    incomingStaffOptions[0] ||
    staffList[0];

  // Smooth Rapido-style marker glide interpolation between GPS ticks
  const [smoothPos, setSmoothPos] = useState<{ lat: number; lng: number }>(() =>
    activeStaff
      ? { lat: activeStaff.currentLocation.lat, lng: activeStaff.currentLocation.lng }
      : patientCoords,
  );
  const animFromRef = useRef<{ lat: number; lng: number }>(smoothPos);
  const prevStaffIdRef = useRef<string>(activeStaff?.id || '');

  useEffect(() => {
    if (!activeStaff) return;
    const target = {
      lat: activeStaff.currentLocation.lat,
      lng: activeStaff.currentLocation.lng,
    };
    if (prevStaffIdRef.current !== activeStaff.id) {
      prevStaffIdRef.current = activeStaff.id;
      animFromRef.current = target;
      setSmoothPos(target);
      return;
    }
    const start = animFromRef.current;
    const startTime = performance.now();
    const duration = 900;
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = {
        lat: start.lat + (target.lat - start.lat) * eased,
        lng: start.lng + (target.lng - start.lng) * eased,
      };
      animFromRef.current = cur;
      setSmoothPos(cur);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeStaff?.id, activeStaff?.currentLocation.lat, activeStaff?.currentLocation.lng]);

  // Auto live-ride simulation loop (calls backend WebSocket simulation when authenticated)
  const simInFlightRef = useRef(false);
  useEffect(() => {
    if (!liveRideActive || !activeStaff || !authToken || !onSimulateStep) return;
    const timer = setInterval(() => {
      if (simInFlightRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      simInFlightRef.current = true;
      void onSimulateStep(activeStaff.id, patientCoords)
        .catch(() => {})
        .finally(() => {
          simInFlightRef.current = false;
        });
    }, 2800);
    return () => {
      clearInterval(timer);
      simInFlightRef.current = false;
    };
  }, [activeStaff?.id, authToken, liveRideActive, onSimulateStep, patientCoords]);

  const handleAdvanceStaffPosition = async (staff: StaffMember) => {
    setBroadcasting(true);
    try {
      const dLat = (patientCoords.lat - staff.currentLocation.lat) * 0.25;
      const dLng = (patientCoords.lng - staff.currentLocation.lng) * 0.25;
      const nextEta = Math.max(1, staff.currentLocation.etaMinutes - 2);
      await onBroadcastStep(staff.id, {
        lat: Number((staff.currentLocation.lat + dLat).toFixed(5)),
        lng: Number((staff.currentLocation.lng + dLng).toFixed(5)),
        etaMinutes: nextEta,
        statusLabel: nextEta <= 2 ? 'Arriving at your doorstep now' : `On the way · ${nextEta} min away`,
      });
    } finally {
      setBroadcasting(false);
    }
  };

  const handleShareTracking = async () => {
    if (!activeStaff) return;
    const summary = `Grow-Life Live Care: ${activeStaff.name} (${activeStaff.roleTitle}) arriving in ${activeStaff.currentLocation.etaMinutes} min.`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(summary);
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const activeVisit = useMemo(
    () =>
      currentUser
        ? visits.find(
            (v) =>
              v.staffId === activeStaff?.id &&
              v.patientId === currentUser.id &&
              (v.status === 'en_route' || v.status === 'scheduled' || v.status === 'in_progress'),
          ) || null
        : null,
    [activeStaff?.id, currentUser, visits],
  );

  const pinDigits = useMemo(
    () => computePinCode(activeVisit?.id || activeStaff?.id || 'grow-life'),
    [activeStaff?.id, activeVisit?.id],
  );

  const distanceDisplayKm = useMemo(() => {
    if (routeInfo) return routeInfo.distanceKm;
    if (!activeStaff) return 1.2;
    return Number(haversineKm(smoothPos, patientCoords).toFixed(1));
  }, [activeStaff, patientCoords, routeInfo, smoothPos]);

  const canBroadcast =
    Boolean(activeStaff) &&
    (currentUser?.role === 'admin' || currentUser?.staffId === activeStaff?.id);
  const showInteractiveGoogleMap = Boolean(mapsApiKey) && !quotaExceeded;

  return (
    <div className="space-y-4">
      <MotionCard delayIndex={0} className="rounded-3xl border border-emerald-200 dark:border-emerald-800/70 bg-gradient-to-r from-emerald-50 via-white to-teal-50 dark:from-emerald-950/60 dark:via-slate-900 dark:to-teal-950/50 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
            {!isSignedIn
              ? 'Specialist Coverage Preview · Sign In to Track Your Care'
              : currentUser?.role === 'staff'
                ? 'Your Personal Booked Care · Coming to Your Location'
                : 'Live Specialist Tracking · Coming to Your Doorstep'}
          </p>
          <h2 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
            {isSignedIn
              ? 'Track Specialist Coming to You (With Live Traffic)'
              : 'Sign In to Track Upcoming Visits & Live Arrival'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            {!isSignedIn
              ? 'Upcoming visits, arrival PINs, and live GPS routes are kept private until you sign in. Below is a preview of nearby verified care coverage.'
              : currentUser?.role === 'staff'
                ? 'Strictly shows the doctor, nurse, or technician traveling to your own home or clinic. For navigating to assigned patients, open Doctor & Staff Profile.'
                : 'Follow your assigned specialist in real time with Google Maps traffic, live ETA, and arrival PIN.'}
          </p>
        </div>
        {!isSignedIn && onOpenAuth && (
          <button
            type="button"
            onClick={() => onOpenAuth('patient')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            Sign In to Track
          </button>
        )}
        {currentUser?.role === 'staff' && onOpenPatientNav && (
          <button
            type="button"
            onClick={onOpenPatientNav}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 dark:border-sky-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-sky-900 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <Navigation className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            Navigate to My Patients →
          </button>
        )}
      </MotionCard>

      <section aria-label="Live specialist tracking" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Rapido-style Map Canvas with Floating ETA Bar & Recenter Controls */}
      <MotionCard delayIndex={1} className="lg:col-span-8 rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
        <div className="relative h-[460px] w-full bg-slate-100 dark:bg-slate-950">
          {showInteractiveGoogleMap ? (
            <APIProvider apiKey={mapsApiKey} libraries={['marker', 'routes', 'maps']} language="en" region="IN">
              <GoogleMap
                mapId="grow-life-live-map"
                defaultCenter={patientCoords}
                defaultZoom={14}
                gestureHandling="greedy"
                disableDefaultUI={false}
                streetViewControl={false}
                mapTypeControl={false}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="h-full w-full"
              >
                <IncomingTrafficLayer enabled={trafficEnabled} />
                {isSignedIn && activeStaff && (
                  <RapidoRouteOverlay
                    origin={smoothPos}
                    destination={patientCoords}
                    recenterSignal={recenterSignal}
                    onRouteInfo={setRouteInfo}
                  />
                )}

                {/* Patient Home Marker */}
                {isSignedIn && (
                  <AdvancedMarker position={patientCoords} title="Your Doorstep" zIndex={30}>
                    <div className="flex flex-col items-center">
                      <div className="mb-1 rounded-lg bg-white px-2 py-0.5 text-[10px] font-bold text-slate-900 shadow-md border border-slate-200 whitespace-nowrap">
                        Your Home
                      </div>
                      <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow-lg">
                        <Home className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>
                  </AdvancedMarker>
                )}

                {/* Active & Nearby Specialists */}
                {staffList.map((staff) => {
                  const isSel = staff.id === activeStaff?.id;
                  const pos = isSel
                    ? smoothPos
                    : { lat: staff.currentLocation.lat, lng: staff.currentLocation.lng };
                  return (
                    <RapidoSpecialistMarker
                      key={staff.id}
                      staff={staff}
                      position={pos}
                      selected={isSel}
                      infoOpen={infoOpenStaffId === staff.id}
                      onSelect={selectStaff}
                      onCloseInfo={() => setInfoOpenStaffId('')}
                    />
                  );
                })}
              </GoogleMap>
            </APIProvider>
          ) : (
            <div className="flex h-full w-full flex-col justify-between bg-slate-100 dark:bg-slate-950 p-5 pt-20">
              <div className="relative flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <svg viewBox="0 0 600 300" className="h-full w-full">
                  <defs>
                    <pattern id="rapido-grid" width="36" height="36" patternUnits="userSpaceOnUse">
                      <path d="M 36 0 L 0 0 0 36" fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="600" height="300" fill="url(#rapido-grid)" />
                  {/* Road-like curve between selected specialist and home (only when signed in) */}
                  {isSignedIn && activeStaff && (() => {
                    const dx = (smoothPos.lng - patientCoords.lng) * 6500;
                    const dy = (patientCoords.lat - smoothPos.lat) * 6500;
                    const x = Math.max(48, Math.min(540, 320 + dx));
                    const y = Math.max(44, Math.min(256, 155 + dy));
                    const cx = (x + 320) / 2;
                    const cy = Math.min(y, 155) - 24;
                    return (
                      <path
                        d={`M ${x} ${y} Q ${cx} ${cy} 320 155`}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    );
                  })()}

                  {/* Home Marker (only when signed in) */}
                  {isSignedIn && (
                    <>
                      <circle cx="320" cy="155" r="12" fill="#065F46" stroke="#FFFFFF" strokeWidth="3" />
                      <text x="338" y="159" fontSize="12" fontWeight="600" fill="currentColor" className="text-slate-900 dark:text-white" fontFamily="DM Sans, sans-serif">
                        Your Home
                      </text>
                    </>
                  )}

                  {/* Specialist Markers */}
                  {staffList.map((s) => {
                    const isSelected = s.id === activeStaff?.id;
                    const pos = isSelected
                      ? smoothPos
                      : { lat: s.currentLocation.lat, lng: s.currentLocation.lng };
                    const dx = (pos.lng - patientCoords.lng) * 6500;
                    const dy = (patientCoords.lat - pos.lat) * 6500;
                    const x = Math.max(48, Math.min(540, 320 + dx));
                    const y = Math.max(44, Math.min(256, 155 + dy));
                    return (
                      <g
                        key={s.id}
                        onClick={() => selectStaff(s.id)}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle
                            cx={x}
                            cy={y}
                            r="20"
                            fill="rgba(16, 185, 129, 0.22)"
                            stroke="#10B981"
                            strokeWidth="1.5"
                            className="grow-life-eta-halo"
                            style={{ transformOrigin: `${x}px ${y}px` }}
                          />
                        )}
                        <circle
                          cx={x}
                          cy={y}
                          r={isSelected ? 13 : 8}
                          fill={isSelected ? '#FBBF24' : s.verificationStatus === 'verified' ? '#10B981' : '#F59E0B'}
                          stroke="#FFFFFF"
                          strokeWidth="2.5"
                        />
                        <text
                          x={x + 16}
                          y={y + 4}
                          fontSize="11"
                          fontWeight={isSelected ? '700' : '500'}
                          fill="currentColor"
                          className="text-slate-900 dark:text-white"
                          fontFamily="DM Sans, sans-serif"
                        >
                          {s.name.split(',')[0]} ({s.currentLocation.etaMinutes}m)
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          )}

          {/* Rapido Floating Top ETA Header Overlay */}
          {activeStaff && (
            <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
              {!isSignedIn ? (
                <div
                  data-testid="map-guest-preview-badge"
                  className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-4 py-2.5 shadow-lg backdrop-blur-md"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shrink-0">
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Coverage Preview · Sign In Required
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Live visit ETA &amp; arrival tracking appear after sign in
                    </p>
                  </div>
                </div>
              ) : (
                <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-4 py-2.5 shadow-lg backdrop-blur-md">
                  <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-slate-900 font-bold shrink-0">
                    {liveRideActive && (
                      <span
                        aria-hidden="true"
                        className="grow-life-eta-halo pointer-events-none absolute -inset-1 rounded-xl bg-amber-400/35"
                      />
                    )}
                    <div className="relative text-center leading-none">
                      <AnimatedStatusLabel
                        statusKey={`map-eta-box-${activeStaff.id}-${activeStaff.currentLocation.etaMinutes}`}
                        className="block text-sm tabular-nums justify-center"
                      >
                        {activeStaff.currentLocation.etaMinutes}
                      </AnimatedStatusLabel>
                      <span className="text-[9px] uppercase tracking-wider">min</span>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <LivePulseIndicator
                        tone={
                          activeVisit?.status === 'in_progress' || activeStaff.currentLocation.etaMinutes <= 2
                            ? 'arrived'
                            : 'live'
                        }
                        size="xs"
                        testId="map-eta-live-pulse"
                      />
                      <AnimatedStatusLabel
                        statusKey={`map-status-${activeVisit?.status === 'in_progress' || activeStaff.currentLocation.etaMinutes <= 2 ? 'arriving' : 'enroute'}`}
                      >
                        {activeVisit?.status === 'in_progress'
                          ? 'Clinician Arrived'
                          : activeVisit
                            ? activeStaff.currentLocation.etaMinutes <= 2
                              ? t.track.arrivingNow
                              : t.track.specialistOnTheWay
                            : 'Nearby Coverage Estimate'}
                      </AnimatedStatusLabel>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">{distanceDisplayKm} km</span>
                      {activeVisit && (
                        <DoorstepVisitStatusBadge
                          status={
                            activeVisit.status === 'in_progress'
                              ? 'in_progress'
                              : activeStaff.currentLocation.etaMinutes <= 2
                                ? 'arriving_now'
                                : 'en_route'
                          }
                          label={
                            activeVisit.status === 'in_progress'
                              ? 'At Doorstep'
                              : activeStaff.currentLocation.etaMinutes <= 2
                                ? 'Arriving Now'
                                : 'En Route · Live'
                          }
                          size="xs"
                          testId="map-clinician-arrival-badge"
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[230px] sm:max-w-xs">
                      <AnimatedStatusLabel statusKey={`map-label-${activeStaff.currentLocation.statusLabel}`}>
                        {activeVisit ? activeStaff.currentLocation.statusLabel : 'No active booking with this specialist yet'}
                      </AnimatedStatusLabel>
                    </p>
                  </div>
                </div>
              )}

              <div className="pointer-events-auto flex items-center gap-2">
                {authToken && onSimulateStep && (
                  <button
                    type="button"
                    onClick={() => setLiveRideActive((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-md backdrop-blur-md min-h-[40px] transition-colors duration-200 ${
                      liveRideActive
                        ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-500'
                        : 'border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {liveRideActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <AnimatedStatusLabel statusKey={`live-ride-btn-${liveRideActive ? 'on' : 'off'}`}>
                      {liveRideActive ? t.track.liveTrackingOn : t.track.resumeLive}
                    </AnimatedStatusLabel>
                  </button>
                )}

                {showInteractiveGoogleMap && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTrafficEnabled((prev) => !prev)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold shadow-md backdrop-blur-md min-h-[40px] ${
                        trafficEnabled
                          ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-500'
                          : 'border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {trafficEnabled ? t.track.trafficOn : t.track.trafficOff}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecenterSignal((s) => s + 1)}
                      aria-label="Recenter map route"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 shadow-md hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Crosshair className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Rapido-Style Active Specialist Bottom Card (strictly gated when signed out) */}
        {!isSignedIn ? (
          <div className="border-t border-[#E6EEE9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
            <CareEmptyState
              illustration="tracking"
              layout="split"
              compact
              testId="tracking-signin-gate"
              title="Sign in to see your upcoming visit & live tracking"
              description="For your privacy, booked visits, arrival PINs, live doorstep progress, and clinician chat are only visible after you sign in."
              action={
                onOpenAuth ? (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('patient')}
                    className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 whitespace-nowrap shrink-0 min-h-[44px]"
                  >
                    Sign In
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : activeStaff ? (
          <div className="border-t border-[#E6EEE9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            {/* Handshake Arrival PIN + Live Status (only when user has an active visit) */}
            {activeVisit && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F4F8F5] dark:bg-slate-800/65 px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{t.track.sharePinTitle}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.track.sharePinHintPrefix} {activeStaff.name.split(' ')[0]} {t.track.sharePinHintSuffix}
                  </p>
                </div>
                <div className="flex items-center gap-1.5" aria-label={`Arrival PIN ${pinDigits.join(' ')}`}>
                  {pinDigits.map((digit, idx) => (
                    <span
                      key={idx}
                      className="flex h-9 w-8 items-center justify-center rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold text-emerald-900 dark:text-emerald-300 tabular-nums"
                    >
                      {digit}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Live Visit Tracking Bar */}
            {activeVisit ? (
              <AppointmentProgressStepper status={activeVisit.status} />
            ) : (
              <div
                className="rounded-2xl bg-[#F4F8F5] dark:bg-slate-800/65 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                data-testid="map-no-active-visit-note"
              >
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  No active visit booked with {activeStaff.name.split(' ')[0]} right now
                </span>
                <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  Est. {activeStaff.currentLocation.etaMinutes} min away · {distanceDisplayKm} km
                </span>
              </div>
            )}

            {/* Specialist Profile & Route Summary */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white font-bold text-base shrink-0">
                  {activeStaff.name
                    .replace(/^(Dr\.|Vaidya)\s+/i, '')
                    .split(' ')
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join('')}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">{activeStaff.name}</h3>
                    <span className="inline-flex items-center gap-0.5 text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                      {activeStaff.rating.toFixed(1)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    {activeStaff.roleTitle} · ID {activeStaff.registrationNumber}
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1 mt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    {t.track.verified} · {activeStaff.completedVisits} {t.track.visitsCompleted}
                  </p>
                </div>
              </div>

              {/* 1-Tap Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCallModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[42px]"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  {t.actions.call}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const matchedVisit = currentUser
                      ? visits.find(
                          (v) =>
                            v.staffId === activeStaff.id &&
                            v.status !== 'cancelled' &&
                            v.patientId === currentUser.id,
                        )
                      : undefined;
                    onOpenChat(activeStaff.id, matchedVisit?.id, matchedVisit?.patientId);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[42px]"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Profile &amp; Chat
                </button>

                {activeVisit && (
                  <button
                    type="button"
                    onClick={() => void handleShareTracking()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[42px]"
                  >
                    {copiedLink ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {copiedLink ? 'Copied' : 'Share ETA'}
                  </button>
                )}
              </div>
            </div>

            {/* Route Timeline Strip (only when there is an active visit) */}
            {activeVisit && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="flex items-start gap-2.5">
                  <span className="mt-1 h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Live Specialist Position</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      Moving at {activeStaff.currentLocation.speedKmh} km/h · {distanceDisplayKm} km from home
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="mt-1 h-2.5 w-2.5 rounded-sm bg-slate-900 dark:bg-sky-400 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Drop Destination</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 truncate block">
                      {currentUser?.address || 'Your Doorstep'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </MotionCard>

      {/* Right Column: Personal Booked Care Coming to You + Care Team + Dispatch Controls */}
      <div className="lg:col-span-4 flex flex-col gap-4">
        {!isSignedIn ? (
          <MotionCard
            delayIndex={2}
            className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-3"
          >
            <CareEmptyState
              illustration="tracking"
              compact
              tone="plain"
              testId="tracking-upcoming-auth-card"
              title="No Upcoming Visits Shown"
              description="Sign in with your mobile OTP or Grow-Life ID to view booked visits and track who is coming to you."
              action={
                onOpenAuth ? (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('patient')}
                    className="w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[42px]"
                  >
                    Sign In to View Visits
                  </button>
                ) : undefined
              }
            />
          </MotionCard>
        ) : personalBookedVisits.length > 0 && (
          <MotionCard delayIndex={2} className="rounded-3xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/35 p-5 space-y-2.5">
            <div>
              <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                Booked Services Coming to You ({personalBookedVisits.length})
              </h3>
              <p className="text-[11px] text-emerald-800 dark:text-emerald-400 mt-0.5">
                Tap a booking to track the person arriving at your location
              </p>
            </div>
            <div className="space-y-2">
              {personalBookedVisits.map((visit) => {
                const isSel = visit.staffId === activeStaff?.id;
                return (
                  <button
                    key={visit.id}
                    type="button"
                    onClick={() => selectStaff(visit.staffId)}
                    className={`w-full rounded-2xl border p-3 text-left transition-colors ${
                      isSel
                        ? 'border-emerald-600 bg-white dark:bg-slate-900 shadow-xs'
                        : 'border-emerald-200/80 dark:border-emerald-800/60 bg-white/85 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {visit.serviceName}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <DoorstepVisitStatusBadge
                          status={visit.status}
                          label={
                            visit.status === 'in_progress'
                              ? 'Arrived'
                              : visit.status === 'en_route'
                                ? `${visit.routeMetrics?.etaMinutes ?? 10} min`
                                : 'Confirmed'
                          }
                          size="xs"
                          testId={`tracking-booked-visit-badge-${visit.id}`}
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                      Coming: {visit.staffName} · {visit.routeMetrics?.distanceKm ?? '—'} km
                    </p>
                  </button>
                );
              })}
            </div>
          </MotionCard>
        )}

        <MotionCard delayIndex={2} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isSignedIn ? 'Incoming Care Team' : 'Nearby Verified Care Team'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isSignedIn ? 'Tap any specialist to follow live' : 'Coverage preview — sign in to book & track'}
              </p>
            </div>
            <span
              data-testid="tracking-ws-live-badge"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs tabular-nums font-semibold transition-colors duration-200 ${
                isSignedIn && wsConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-[#DCE5DF] bg-[#F9FBFA] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <LivePulseIndicator
                tone={isSignedIn && wsConnected ? 'live' : 'scheduled'}
                size="xs"
                testId="tracking-ws-live-pulse"
              />
              <AnimatedStatusLabel statusKey={`ws-${isSignedIn && wsConnected ? 'live' : 'ready'}`}>
                {isSignedIn ? (wsConnected ? 'Live' : 'Ready') : 'Preview'}
              </AnimatedStatusLabel>
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {incomingStaffOptions.map((staff) => {
              const isSelected = staff.id === activeStaff?.id;
              return (
                <button
                  key={staff.id}
                  type="button"
                  onClick={() => selectStaff(staff.id)}
                  className={`w-full py-3 text-left transition-colors rounded-2xl px-3.5 border ${
                    isSelected
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600/40 dark:border-emerald-600'
                      : 'bg-white dark:bg-slate-900 border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{staff.name}</span>
                    {isSignedIn && (
                      <span className="inline-flex items-center gap-1.5 text-xs tabular-nums font-bold text-emerald-800 dark:text-emerald-400 shrink-0">
                        {isSelected && (
                          <LivePulseIndicator
                            tone={staff.currentLocation.etaMinutes <= 2 ? 'arrived' : 'live'}
                            size="xs"
                            testId={`tracking-staff-live-pulse-${staff.id}`}
                          />
                        )}
                        <AnimatedStatusLabel statusKey={`staff-eta-${staff.id}-${staff.currentLocation.etaMinutes}`}>
                          {staff.currentLocation.etaMinutes} min
                        </AnimatedStatusLabel>
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{staff.roleTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        staff.verificationStatus === 'verified'
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium shrink-0'
                          : 'text-amber-700 dark:text-amber-400 shrink-0'
                      }
                    >
                      {staff.verificationStatus === 'verified' ? 'Verified' : 'In Review'}
                    </span>
                  </div>
                  {isSignedIn && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 truncate">{staff.currentLocation.statusLabel}</p>
                  )}
                </button>
              );
            })}
          </div>
        </MotionCard>

        {isSignedIn && activeStaff && (
          <MotionCard delayIndex={3} className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Live Arrival Step</h4>
            {canBroadcast ? (
              <button
                type="button"
                disabled={broadcasting}
                onClick={() => void handleAdvanceStaffPosition(activeStaff)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-3 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 min-h-[44px]"
              >
                <Navigation className="w-4 h-4" />
                {broadcasting ? 'Sending GPS Update…' : 'Advance Specialist Along Route'}
              </button>
            ) : authToken && onSimulateStep ? (
              <button
                type="button"
                onClick={() => void onSimulateStep(activeStaff.id, patientCoords)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-slate-700 min-h-[44px]"
              >
                <Navigation className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Move Specialist Closer Now
              </button>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Live GPS updates appear automatically once a booked visit is dispatched.
              </p>
            )}
          </MotionCard>
        )}
      </div>
    </section>

    <VisitInfoAndCallModal
      open={isSignedIn && callModalOpen && Boolean(activeStaff)}
      mode="voice_call"
      visit={
        currentUser
          ? visits.find(
              (v) =>
                v.staffId === activeStaff?.id &&
                v.status !== 'cancelled' &&
                v.patientId === currentUser.id,
            ) || null
          : null
      }
      staff={activeStaff || null}
      currentUser={currentUser}
      onClose={() => setCallModalOpen(false)}
      onSwitchMode={() => {}}
      onOpenChat={onOpenChat}
    />
    </div>
  );
};
