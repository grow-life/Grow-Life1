import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Ambulance,
  CheckCircle2,
  Clock,
  Crosshair,
  FileCheck2,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Truck,
  XCircle,
} from 'lucide-react';
import type {
  AmbulanceDispatchCall,
  AmbulanceFleetPayload,
  AmbulanceFleetVehicle,
  StaffMember,
  UserProfile,
  VisitRecord,
  VisitStatus,
} from '../types/grow-life.ts';
import { LivePulseIndicator, MotionCard } from './MotionCard.tsx';
import {
  AmbulanceEmergencyAlertBanner,
  type IncomingEmergencyDispatchItem,
} from './AmbulanceEmergencyAlertBanner.tsx';
import { playAmbulanceSirenBurst } from '../utils/alertSoundEngine.ts';

export interface AmbulanceFleetMapSectionProps {
  currentUser: UserProfile | null;
  authToken: string | null;
  mapsApiKey: string;
  quotaExceeded: boolean;
  wsConnected?: boolean;
  staffList?: StaffMember[];
  visits?: VisitRecord[];
  onVisitDispatchDecision?: (
    visitId: string,
    action: 'accept' | 'reject',
    reason?: string,
  ) => Promise<void>;
  onUpdateVisitStatus?: (visitId: string, status: VisitRecord['status']) => Promise<void>;
  onBroadcastLocation?: (
    staffId: string,
    coords: { lat: number; lng: number; etaMinutes: number; statusLabel: string },
  ) => Promise<void>;
  onOpenCredentials?: () => void;
  onRefreshParent?: () => Promise<void>;
  onShowToast?: (msg: string) => void;
}

type FleetFilterMode = 'all' | 'en_route' | 'standby' | 'active_calls';

interface GoogleMapsGlobal {
  maps?: {
    LatLngBounds: new () => { extend: (pt: { lat: number; lng: number }) => void };
    Polyline: new (opts: {
      path: { lat: number; lng: number }[];
      strokeColor: string;
      strokeOpacity: number;
      strokeWeight: number;
      map: unknown;
    }) => { setMap: (map: unknown) => void };
  };
}

const FleetTrafficAndRoutesLayer: React.FC<{
  vehicles: AmbulanceFleetVehicle[];
  calls: AmbulanceDispatchCall[];
  selectedVehicleId: string | null;
  selectedCallId: string | null;
  recenterNonce: number;
}> = ({ vehicles, calls, selectedVehicleId, selectedCallId, recenterNonce }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');

  useEffect(() => {
    if (!map || !mapsLib) return;
    const { TrafficLayer } = mapsLib as unknown as {
      TrafficLayer?: new () => { setMap: (m: unknown) => void };
    };
    if (!TrafficLayer) return;
    const traffic = new TrafficLayer();
    traffic.setMap(map);
    return () => {
      traffic.setMap(null);
    };
  }, [map, mapsLib]);

  useEffect(() => {
    const gmaps = (window as unknown as { google?: GoogleMapsGlobal }).google?.maps;
    if (!map || !gmaps) return;

    const bounds = new gmaps.LatLngBounds();
    let pointCount = 0;
    for (const v of vehicles) {
      bounds.extend({ lat: v.currentLocation.lat, lng: v.currentLocation.lng });
      pointCount += 1;
    }
    for (const c of calls) {
      bounds.extend(c.patientCoords);
      pointCount += 1;
    }
    if (pointCount >= 2) {
      map.fitBounds(bounds as never, { top: 64, right: 48, bottom: 56, left: 48 });
    }
  }, [calls, map, recenterNonce, vehicles]);

  useEffect(() => {
    const gmaps = (window as unknown as { google?: GoogleMapsGlobal }).google?.maps;
    if (!map || !gmaps) return;

    const lines: Array<{ setMap: (m: unknown) => void }> = [];
    for (const call of calls) {
      const unit = vehicles.find((v) => v.staffId === call.staffId);
      if (!unit) continue;
      const isFocused = call.id === selectedCallId || unit.staffId === selectedVehicleId;
      const poly = new gmaps.Polyline({
        path: [
          { lat: unit.currentLocation.lat, lng: unit.currentLocation.lng },
          call.patientCoords,
        ],
        strokeColor: isFocused ? '#dc2626' : '#0284c7',
        strokeOpacity: isFocused ? 0.92 : 0.45,
        strokeWeight: isFocused ? 4 : 2.5,
        map,
      });
      lines.push(poly);
    }

    return () => {
      for (const l of lines) {
        l.setMap(null);
      }
    };
  }, [calls, map, selectedCallId, selectedVehicleId, vehicles]);

  return null;
};

const UNIT_STATUS_META: Record<
  string,
  { label: string; dotColor: string; textClass: string; bgClass: string }
> = {
  en_route: {
    label: 'En Route',
    dotColor: '#dc2626',
    textClass: 'text-rose-700 dark:text-rose-300',
    bgClass: 'bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800/60',
  },
  on_duty: {
    label: 'On Standby',
    dotColor: '#059669',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800/60',
  },
  on_break: {
    label: 'On Break',
    dotColor: '#d97706',
    textClass: 'text-amber-700 dark:text-amber-300',
    bgClass: 'bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800/60',
  },
  offline: {
    label: 'Offline / Pending',
    dotColor: '#64748b',
    textClass: 'text-slate-600 dark:text-slate-400',
    bgClass: 'bg-slate-100 border-slate-200 dark:bg-slate-800 dark:border-slate-700',
  },
};

export const AmbulanceFleetMapSection: React.FC<AmbulanceFleetMapSectionProps> = ({
  currentUser,
  authToken,
  mapsApiKey,
  quotaExceeded,
  wsConnected = false,
  staffList,
  visits,
  onVisitDispatchDecision,
  onUpdateVisitStatus,
  onBroadcastLocation,
  onOpenCredentials,
  onRefreshParent,
  onShowToast,
}) => {
  const [fleet, setFleet] = useState<AmbulanceFleetPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FleetFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);
  const [reassignDraft, setReassignDraft] = useState<string>('');
  const [recenterNonce, setRecenterNonce] = useState<number>(0);
  const [mapAuthError, setMapAuthError] = useState<boolean>(false);
  const [openInfoId, setOpenInfoId] = useState<string | null>(null);

  const initialLoadDoneRef = useRef(false);

  const fetchFleet = useCallback(
    async (silent = false) => {
      if (!authToken) {
        setLoading(false);
        return;
      }
      if (!silent) {
        if (!initialLoadDoneRef.current) setLoading(true);
        else setRefreshing(true);
      }
      try {
        const res = await fetch('/api/ambulance/fleet', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const body = (await res.json().catch(() => ({}))) as Partial<AmbulanceFleetPayload> & {
          error?: string;
          code?: string;
        };
        if (!res.ok) {
          setErrorCode(body.code || null);
          setErrorMsg(body.error || 'Unable to load live ambulance fleet map.');
          setFleet(null);
          return;
        }
        const payload = body as AmbulanceFleetPayload;
        setErrorMsg(null);
        setErrorCode(null);
        setFleet(payload);
        initialLoadDoneRef.current = true;

        setSelectedCallId((prev) => {
          if (prev && payload.activeCalls.some((c) => c.id === prev)) return prev;
          return payload.activeCalls[0]?.id ?? null;
        });
        setSelectedVehicleId((prev) => {
          if (prev && payload.vehicles.some((v) => v.staffId === prev)) return prev;
          return payload.viewerStaffId || payload.vehicles[0]?.staffId || null;
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Network error loading fleet telemetry.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authToken],
  );

  useEffect(() => {
    void fetchFleet(false);
  }, [fetchFleet]);

  // Sync automatically whenever live WebSocket updates mutate staffList or visits in parent
  const staffSyncSignature = useMemo(() => {
    if (!staffList) return '';
    return staffList
      .filter((s) => s.discipline === 'ambulance')
      .map(
        (s) =>
          `${s.id}:${s.currentLocation.lat}:${s.currentLocation.lng}:${s.dutyStatus || ''}:${s.verificationStatus}`,
      )
      .join('|');
  }, [staffList]);

  const visitsSyncSignature = useMemo(() => {
    if (!visits) return '';
    return visits
      .filter((v) => v.serviceId === 'ambulance-service')
      .map((v) => `${v.id}:${v.status}:${v.staffId}:${v.dispatchDecision || ''}`)
      .join('|');
  }, [visits]);

  useEffect(() => {
    if (!initialLoadDoneRef.current) return;
    void fetchFleet(true);
  }, [fetchFleet, staffSyncSignature, visitsSyncSignature]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prevAuthFailure = (window as unknown as { gm_authFailure?: () => void }).gm_authFailure;
    (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
      setMapAuthError(true);
      prevAuthFailure?.();
    };
    return () => {
      (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = prevAuthFailure;
    };
  }, []);

  const filteredVehicles = useMemo(() => {
    if (!fleet) return [];
    const q = searchQuery.trim().toLowerCase();
    return fleet.vehicles.filter((v) => {
      const hasEnRouteCall = fleet.activeCalls.some(
        (c) => c.staffId === v.staffId && c.status === 'en_route',
      );
      const hasAnyActiveCall = Boolean(v.activeCallId);
      if (filterMode === 'en_route' && !hasEnRouteCall) return false;
      if (
        filterMode === 'standby' &&
        (hasEnRouteCall || v.dutyStatus !== 'on_duty' || v.verificationStatus !== 'verified')
      ) {
        return false;
      }
      if (filterMode === 'active_calls' && !hasAnyActiveCall) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.vehicleNumber.toLowerCase().includes(q) ||
        v.registrationNumber.toLowerCase().includes(q) ||
        v.unitType.toLowerCase().includes(q)
      );
    });
  }, [filterMode, fleet, searchQuery]);

  const filteredCalls = useMemo(() => {
    if (!fleet) return [];
    const q = searchQuery.trim().toLowerCase();
    return fleet.activeCalls.filter((c) => {
      if (filterMode === 'en_route' && c.status !== 'en_route') return false;
      if (filterMode === 'standby') return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.staffName.toLowerCase().includes(q) ||
        (c.vehicleNumber || '').toLowerCase().includes(q) ||
        c.areaLabel.toLowerCase().includes(q) ||
        c.patientDisplayName.toLowerCase().includes(q)
      );
    });
  }, [filterMode, fleet, searchQuery]);

  const selectedCall = useMemo(
    () =>
      fleet?.activeCalls.find((c) => c.id === selectedCallId) ||
      (selectedVehicleId
        ? fleet?.activeCalls.find((c) => c.staffId === selectedVehicleId)
        : undefined) ||
      null,
    [fleet?.activeCalls, selectedCallId, selectedVehicleId],
  );

  const selectedVehicle = useMemo(
    () =>
      fleet?.vehicles.find((v) => v.staffId === selectedVehicleId) ||
      (selectedCall ? fleet?.vehicles.find((v) => v.staffId === selectedCall.staffId) : undefined) ||
      fleet?.vehicles[0] ||
      null,
    [fleet?.vehicles, selectedCall, selectedVehicleId],
  );

  useEffect(() => {
    if (selectedCall) {
      setReassignDraft(selectedCall.staffId);
    }
  }, [selectedCall]);

  const verifiedAmbulanceOptions = useMemo(
    () => (fleet?.vehicles || []).filter((v) => v.verificationStatus === 'verified'),
    [fleet?.vehicles],
  );

  // Dynamic coordinate projection for crisp SVG telemetry map fallback
  const svgProjection = useMemo(() => {
    const pts: Array<{ lat: number; lng: number }> = [];
    for (const v of filteredVehicles) {
      pts.push({ lat: v.currentLocation.lat, lng: v.currentLocation.lng });
    }
    for (const c of filteredCalls) {
      pts.push(c.patientCoords);
    }
    if (pts.length === 0) {
      pts.push({ lat: 12.9789, lng: 77.6321 }, { lat: 12.9614, lng: 77.6512 });
    }

    let minLat = Math.min(...pts.map((p) => p.lat));
    let maxLat = Math.max(...pts.map((p) => p.lat));
    let minLng = Math.min(...pts.map((p) => p.lng));
    let maxLng = Math.max(...pts.map((p) => p.lng));

    const padLat = Math.max(0.012, (maxLat - minLat) * 0.28);
    const padLng = Math.max(0.014, (maxLng - minLng) * 0.28);
    minLat -= padLat;
    maxLat += padLat;
    minLng -= padLng;
    maxLng += padLng;

    const width = 760;
    const height = 430;
    const project = (pt: { lat: number; lng: number }) => {
      const x = 48 + ((pt.lng - minLng) / Math.max(0.0001, maxLng - minLng)) * (width - 96);
      const y = height - 48 - ((pt.lat - minLat) / Math.max(0.0001, maxLat - minLat)) * (height - 96);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    };

    return { width, height, project };
  }, [filteredCalls, filteredVehicles]);

  const canControlSelectedVehicle = Boolean(
    selectedVehicle &&
      (currentUser?.role === 'admin' ||
        (fleet?.viewerStaffId && selectedVehicle.staffId === fleet.viewerStaffId)),
  );

  const pendingAlertCalls = useMemo<IncomingEmergencyDispatchItem[]>(() => {
    if (!fleet) return [];
    return fleet.activeCalls
      .filter(
        (c) =>
          (c.dispatchDecision || 'pending') === 'pending' &&
          c.status !== 'completed' &&
          c.status !== 'cancelled' &&
          (fleet.viewerRole === 'admin' || c.staffId === fleet.viewerStaffId),
      )
      .map((c) => ({
        id: c.id,
        staffId: c.staffId,
        patientName: c.patientDisplayName,
        serviceName: c.serviceName,
        address: c.areaLabel,
        symptomsSummary: c.symptomsSummary,
        amountPaidInr: c.amountPaidInr,
        etaMinutes: c.routeMetrics?.etaMinutes,
        distanceKm: c.routeMetrics?.distanceKm,
        vehicleNumber: c.vehicleNumber,
        canRespond: Boolean(
          onVisitDispatchDecision &&
            (fleet.viewerStaffId === c.staffId || currentUser?.role === 'admin'),
        ),
      }));
  }, [currentUser?.role, fleet, onVisitDispatchDecision]);

  const handleSimulateFleetStep = async (vehicle: AmbulanceFleetVehicle) => {
    if (!authToken) return;
    setBusyActionKey(`sim-${vehicle.staffId}`);
    try {
      const linkedCall = fleet?.activeCalls.find((c) => c.staffId === vehicle.staffId);
      const target = linkedCall?.patientCoords || { lat: 12.9718, lng: 77.6512 };
      const res = await fetch(
        `/api/staff/${encodeURIComponent(vehicle.staffId)}/simulate-step`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ targetLat: target.lat, targetLng: target.lng }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Unable to step ambulance GPS.');
      }
      await fetchFleet(true);
      await onRefreshParent?.();
      onShowToast?.(`${vehicle.vehicleNumber} live GPS stepped closer to emergency zone.`);
    } catch (err) {
      onShowToast?.(err instanceof Error ? err.message : 'Unable to simulate GPS movement.');
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleBroadcastOwnGps = async (vehicle: AmbulanceFleetVehicle) => {
    if (!onBroadcastLocation) return;
    setBusyActionKey(`gps-${vehicle.staffId}`);
    try {
      const linkedCall = fleet?.activeCalls.find((c) => c.staffId === vehicle.staffId);
      const nextLat = Number((vehicle.currentLocation.lat + 0.0008).toFixed(5));
      const nextLng = Number((vehicle.currentLocation.lng + 0.0006).toFixed(5));
      await onBroadcastLocation(vehicle.staffId, {
        lat: nextLat,
        lng: nextLng,
        etaMinutes: Math.max(2, (vehicle.currentLocation.etaMinutes || 8) - 1),
        statusLabel: linkedCall
          ? `${vehicle.vehicleNumber} responding · Live telemetry active`
          : `${vehicle.vehicleNumber} on standby patrol`,
      });
      await fetchFleet(true);
      onShowToast?.(`GPS telemetry broadcasted for ${vehicle.vehicleNumber}.`);
    } catch (err) {
      onShowToast?.(err instanceof Error ? err.message : 'GPS broadcast failed.');
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleCallDecision = async (call: AmbulanceDispatchCall, action: 'accept' | 'reject') => {
    if (!onVisitDispatchDecision) return;
    setBusyActionKey(`decision-${call.id}-${action}`);
    try {
      await onVisitDispatchDecision(
        call.id,
        action,
        action === 'reject' ? 'Unit currently assisting prior emergency; shift to backup.' : undefined,
      );
      await fetchFleet(true);
    } catch (err) {
      onShowToast?.(err instanceof Error ? err.message : 'Unable to update dispatch decision.');
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleMarkCallArrived = async (call: AmbulanceDispatchCall) => {
    if (!onUpdateVisitStatus) return;
    setBusyActionKey(`arrive-${call.id}`);
    try {
      await onUpdateVisitStatus(call.id, 'in_progress');
      await fetchFleet(true);
    } catch (err) {
      onShowToast?.(err instanceof Error ? err.message : 'Unable to update dispatch arrival.');
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleAdminReassignCall = async (
    call: AmbulanceDispatchCall,
    nextStaffId: string,
    nextStatus?: VisitStatus,
  ) => {
    if (!authToken || currentUser?.role !== 'admin') return;
    setBusyActionKey(`admin-call-${call.id}`);
    try {
      const payload: Record<string, unknown> = {};
      if (nextStaffId && nextStaffId !== call.staffId) {
        payload.staffId = nextStaffId;
        payload.reason = 'Dispatcher live fleet reassignment';
      }
      if (nextStatus && nextStatus !== call.status) {
        payload.status = nextStatus;
      }
      const res = await fetch(`/api/admin/visits/${encodeURIComponent(call.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Dispatcher override failed.');
      }
      await fetchFleet(true);
      await onRefreshParent?.();
      onShowToast?.(`Emergency dispatch ${call.id} updated.`);
    } catch (err) {
      onShowToast?.(err instanceof Error ? err.message : 'Unable to update emergency dispatch.');
    } finally {
      setBusyActionKey(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
        <RefreshCw className="w-6 h-6 text-rose-600 dark:text-rose-400 animate-spin mx-auto" />
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Syncing verified ambulance fleet &amp; live emergency dispatches…
        </p>
      </div>
    );
  }

  if (errorMsg) {
    const isKycGate = errorCode === 'AMBULANCE_KYC_REQUIRED';
    return (
      <MotionCard className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center">
          {isKycGate ? (
            <FileCheck2 className="w-6 h-6 text-amber-700 dark:text-amber-300" />
          ) : (
            <ShieldAlert className="w-6 h-6 text-rose-600 dark:text-rose-400" />
          )}
        </div>
        <div className="space-y-1.5 max-w-lg mx-auto">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {isKycGate
              ? 'Ambulance Document Verification Required for Live Fleet Map'
              : 'Live Fleet Map Access Restricted'}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{errorMsg}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {isKycGate && onOpenCredentials && (
            <button
              type="button"
              onClick={onOpenCredentials}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2.5 text-xs font-semibold text-white min-h-[42px] whitespace-nowrap"
            >
              <FileCheck2 className="w-4 h-4" />
              Complete Ambulance Verification
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchFleet(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[42px] whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Access Check
          </button>
        </div>
      </MotionCard>
    );
  }

  if (!fleet) return null;

  const canRenderGoogleMaps = Boolean(mapsApiKey && !quotaExceeded && !mapAuthError);
  const mapCenter = selectedCall
    ? selectedCall.patientCoords
    : selectedVehicle
      ? { lat: selectedVehicle.currentLocation.lat, lng: selectedVehicle.currentLocation.lng }
      : { lat: 12.9716, lng: 77.6412 };

  return (
    <section aria-label="Live Ambulance Fleet Tracking Map" className="space-y-5">
      {pendingAlertCalls.length > 0 && (
        <AmbulanceEmergencyAlertBanner
          calls={pendingAlertCalls}
          busyKey={busyActionKey}
          inspectButtonLabel="Focus on Fleet Map"
          onShowToast={onShowToast}
          onInspectCall={(alertCall) => {
            setSelectedCallId(alertCall.id);
            setSelectedVehicleId(alertCall.staffId);
            setOpenInfoId(alertCall.id);
          }}
          onAcceptDispatch={async (alertCall) => {
            const orig = fleet.activeCalls.find((c) => c.id === alertCall.id);
            if (orig) await handleCallDecision(orig, 'accept');
          }}
          onDeclineDispatch={async (alertCall) => {
            const orig = fleet.activeCalls.find((c) => c.id === alertCall.id);
            if (orig) await handleCallDecision(orig, 'reject');
          }}
        />
      )}

      {/* Header + 4-Metric Fleet KPI Row */}
      <MotionCard className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-400">
              <Siren className="w-4 h-4 shrink-0" />
              <span>Emergency Dispatch &amp; Ambulance Telemetry</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <LivePulseIndicator tone="live" size="sm" />
                {wsConnected ? 'Live Stream Connected' : 'Telemetry Ready'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Live Ambulance Fleet Tracking Map
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {fleet.viewerRole === 'admin'
                ? 'Dispatcher master view across all registered ambulance units, emergency pickup pins, and vehicle reassignments.'
                : 'Verified ambulance partner view showing live emergency dispatch corridors and verified fleet readiness.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pendingAlertCalls.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  playAmbulanceSirenBurst({ force: true, loud: true });
                  onShowToast?.('Emergency ambulance siren alert tested.');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 min-h-[40px] whitespace-nowrap"
              >
                <Siren className="w-3.5 h-3.5" />
                Test Siren
              </button>
            )}
            <button
              type="button"
              onClick={() => setRecenterNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[40px] whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5" />
              Fit Fleet View
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void fetchFleet(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-xs font-semibold text-white min-h-[40px] whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh Fleet
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <span>Verified Fleet Units</span>
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {fleet.summary.verifiedCount}
              <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                /{fleet.summary.totalFleet}
              </span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">RTO &amp; EMT cleared</p>
          </div>

          <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <span>Active Emergency Calls</span>
              <Ambulance className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {fleet.summary.activeCallsCount}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-rose-700 dark:text-rose-300">
              {fleet.summary.enRouteUnitsCount} en route now
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <span>Pending Dispatch Accept</span>
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {fleet.summary.pendingDispatchCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Awaiting unit confirmation</p>
          </div>

          <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <span>On Standby Ready</span>
              <Radio className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {fleet.summary.standbyUnitsCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Available for auto-shift</p>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: `All Units (${fleet.vehicles.length})` },
                { id: 'en_route', label: `En Route (${fleet.summary.enRouteUnitsCount})` },
                { id: 'standby', label: `On Standby (${fleet.summary.standbyUnitsCount})` },
                { id: 'active_calls', label: `Active Calls (${fleet.summary.activeCallsCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] transition-colors ${
                  filterMode === tab.id
                    ? 'bg-slate-900 text-white dark:bg-emerald-700'
                    : 'bg-[#F9FBFA] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-[#DCE5DF] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Filter ambulance fleet by vehicle plate, unit, or area"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Plate, unit, area, call ID…"
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:border-rose-600 focus:outline-none min-h-[40px]"
            />
          </div>
        </div>
      </MotionCard>

      {/* Main Split Fleet Console: Map Canvas + Dispatch & Unit Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Interactive Fleet Map */}
        <div className="lg:col-span-8 rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <Navigation className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>
                {canRenderGoogleMaps
                  ? 'Google Maps Live Traffic & Emergency Fleet Telemetry'
                  : 'Grow-Life Dispatch Telemetry Corridor Grid'}
              </span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {filteredVehicles.length} units · {filteredCalls.length} active calls
            </span>
          </div>

          <div className="relative h-[380px] sm:h-[430px] w-full bg-slate-950">
            {canRenderGoogleMaps ? (
              <APIProvider apiKey={mapsApiKey}>
                <GoogleMap
                  defaultCenter={mapCenter}
                  defaultZoom={13}
                  mapId="grow-life-ambulance-fleet-map"
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                >
                  <FleetTrafficAndRoutesLayer
                    vehicles={filteredVehicles}
                    calls={filteredCalls}
                    selectedVehicleId={selectedVehicle?.staffId ?? null}
                    selectedCallId={selectedCall?.id ?? null}
                    recenterNonce={recenterNonce}
                  />

                  {filteredVehicles.map((v) => {
                    const isEnRoute = filteredCalls.some(
                      (c) => c.staffId === v.staffId && c.status === 'en_route',
                    );
                    const isFocused = selectedVehicle?.staffId === v.staffId;
                    return (
                      <AdvancedMarker
                        key={v.staffId}
                        position={{ lat: v.currentLocation.lat, lng: v.currentLocation.lng }}
                        onClick={() => {
                          setSelectedVehicleId(v.staffId);
                          setSelectedCallId(v.activeCallId || null);
                          setOpenInfoId(v.staffId);
                        }}
                      >
                        <div
                          data-testid={`fleet-vehicle-marker-${v.staffId}`}
                          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold shadow-md transition-transform ${
                            isFocused ? 'scale-105 ring-2 ring-white' : ''
                          } ${
                            v.verificationStatus !== 'verified'
                              ? 'border-amber-400 bg-amber-900/95 text-amber-100'
                              : isEnRoute
                                ? 'border-rose-400 bg-rose-600 text-white'
                                : 'border-emerald-400 bg-emerald-700 text-white'
                          }`}
                        >
                          <Ambulance className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-mono whitespace-nowrap">{v.vehicleNumber}</span>
                        </div>
                      </AdvancedMarker>
                    );
                  })}

                  {filteredCalls.map((call) => {
                    const isFocused = selectedCall?.id === call.id;
                    return (
                      <AdvancedMarker
                        key={call.id}
                        position={call.patientCoords}
                        onClick={() => {
                          setSelectedCallId(call.id);
                          setSelectedVehicleId(call.staffId);
                          setOpenInfoId(call.id);
                        }}
                      >
                        <div
                          data-testid={`fleet-call-marker-${call.id}`}
                          className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold shadow-md ${
                            isFocused
                              ? 'border-white bg-slate-900 text-white ring-2 ring-rose-500'
                              : 'border-rose-300 bg-white text-rose-900'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          <span className="font-mono whitespace-nowrap">
                            {call.routeMetrics?.etaMinutes ?? 10}m
                          </span>
                        </div>
                      </AdvancedMarker>
                    );
                  })}

                  {openInfoId &&
                    (() => {
                      const infoVehicle = filteredVehicles.find((v) => v.staffId === openInfoId);
                      if (infoVehicle) {
                        return (
                          <InfoWindow
                            position={{
                              lat: infoVehicle.currentLocation.lat,
                              lng: infoVehicle.currentLocation.lng,
                            }}
                            onCloseClick={() => setOpenInfoId(null)}
                          >
                            <div className="p-1 text-xs text-slate-900 space-y-0.5">
                              <div className="font-bold">{infoVehicle.vehicleNumber}</div>
                              <div>{infoVehicle.name}</div>
                              <div className="font-mono text-[11px] text-slate-600">
                                {infoVehicle.currentLocation.speedKmh} km/h ·{' '}
                                {infoVehicle.unitType}
                              </div>
                            </div>
                          </InfoWindow>
                        );
                      }
                      const infoCall = filteredCalls.find((c) => c.id === openInfoId);
                      if (infoCall) {
                        return (
                          <InfoWindow
                            position={infoCall.patientCoords}
                            onCloseClick={() => setOpenInfoId(null)}
                          >
                            <div className="p-1 text-xs text-slate-900 space-y-0.5">
                              <div className="font-bold">
                                {infoCall.patientDisplayName} ({infoCall.id})
                              </div>
                              <div>{infoCall.areaLabel}</div>
                              <div className="font-mono text-[11px] text-rose-700">
                                {infoCall.status} · ETA {infoCall.routeMetrics?.etaMinutes ?? 10}m
                              </div>
                            </div>
                          </InfoWindow>
                        );
                      }
                      return null;
                    })()}
                </GoogleMap>
              </APIProvider>
            ) : (
              /* Interactive SVG Telemetry Map Grid Fallback */
              <svg
                viewBox={`0 0 ${svgProjection.width} ${svgProjection.height}`}
                role="img"
                aria-label="Live Ambulance Fleet Telemetry Grid"
                className="w-full h-full bg-[#09121D] select-none"
              >
                <defs>
                  <pattern
                    id="fleet-grid"
                    width="40"
                    height="40"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 40 0 L 0 0 0 40"
                      fill="none"
                      stroke="#16263A"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#fleet-grid)" />

                {/* Major dispatch corridor rings */}
                <circle
                  cx={svgProjection.width / 2}
                  cy={svgProjection.height / 2}
                  r="130"
                  fill="none"
                  stroke="#1E354D"
                  strokeDasharray="6 6"
                  strokeWidth="1.2"
                />
                <circle
                  cx={svgProjection.width / 2}
                  cy={svgProjection.height / 2}
                  r="220"
                  fill="none"
                  stroke="#182C41"
                  strokeDasharray="4 8"
                  strokeWidth="1"
                />

                {/* Active Dispatch Route Lines */}
                {filteredCalls.map((call) => {
                  const unit = filteredVehicles.find((v) => v.staffId === call.staffId);
                  if (!unit) return null;
                  const fromPt = svgProjection.project({
                    lat: unit.currentLocation.lat,
                    lng: unit.currentLocation.lng,
                  });
                  const toPt = svgProjection.project(call.patientCoords);
                  const isFocused =
                    selectedCall?.id === call.id || selectedVehicle?.staffId === unit.staffId;
                  return (
                    <g key={`route-${call.id}`}>
                      <line
                        x1={fromPt.x}
                        y1={fromPt.y}
                        x2={toPt.x}
                        y2={toPt.y}
                        stroke={isFocused ? '#FB7185' : '#38BDF8'}
                        strokeWidth={isFocused ? 3.2 : 1.8}
                        strokeDasharray={call.status === 'en_route' ? '8 5' : '4 5'}
                        strokeOpacity={isFocused ? 0.95 : 0.55}
                      />
                    </g>
                  );
                })}

                {/* Emergency Pickup Call Pins */}
                {filteredCalls.map((call) => {
                  const pt = svgProjection.project(call.patientCoords);
                  const isFocused = selectedCall?.id === call.id;
                  return (
                    <g
                      key={call.id}
                      data-testid={`fleet-call-marker-${call.id}`}
                      transform={`translate(${pt.x}, ${pt.y})`}
                      onClick={() => {
                        setSelectedCallId(call.id);
                        setSelectedVehicleId(call.staffId);
                      }}
                      className="cursor-pointer"
                    >
                      {call.status === 'en_route' && (
                        <circle
                          r="18"
                          fill="#F43F5E"
                          fillOpacity="0.22"
                          className="animate-ping"
                        />
                      )}
                      <circle
                        r={isFocused ? 11 : 8}
                        fill="#E11D48"
                        stroke="#FFFFFF"
                        strokeWidth={isFocused ? 2.5 : 1.5}
                      />
                      <rect
                        x="13"
                        y="-13"
                        width="112"
                        height="24"
                        rx="6"
                        fill={isFocused ? '#1E293B' : '#0F172A'}
                        stroke={isFocused ? '#FB7185' : '#334155'}
                        strokeWidth="1"
                      />
                      <text
                        x="20"
                        y="3"
                        fill="#F8FAFC"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="ui-monospace, monospace"
                      >
                        {call.patientDisplayName} · {call.routeMetrics?.etaMinutes ?? 10}m
                      </text>
                    </g>
                  );
                })}

                {/* Ambulance Vehicle Markers */}
                {filteredVehicles.map((v) => {
                  const pt = svgProjection.project({
                    lat: v.currentLocation.lat,
                    lng: v.currentLocation.lng,
                  });
                  const isFocused = selectedVehicle?.staffId === v.staffId;
                  const isEnRoute = filteredCalls.some(
                    (c) => c.staffId === v.staffId && c.status === 'en_route',
                  );
                  const fillColor =
                    v.verificationStatus !== 'verified'
                      ? '#D97706'
                      : isEnRoute
                        ? '#DC2626'
                        : v.dutyStatus === 'on_duty'
                          ? '#059669'
                          : '#64748B';

                  return (
                    <g
                      key={v.staffId}
                      data-testid={`fleet-vehicle-marker-${v.staffId}`}
                      transform={`translate(${pt.x}, ${pt.y})`}
                      onClick={() => {
                        setSelectedVehicleId(v.staffId);
                        setSelectedCallId(v.activeCallId || null);
                      }}
                      className="cursor-pointer"
                    >
                      {isFocused && (
                        <circle
                          r="19"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                          strokeOpacity="0.85"
                        />
                      )}
                      <circle
                        r="13"
                        fill={fillColor}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text
                        x="0"
                        y="4"
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="9"
                        fontWeight="800"
                        fontFamily="ui-monospace, monospace"
                      >
                        {v.unitType === 'ALS ICU' ? 'ALS' : 'BLS'}
                      </text>
                      <rect
                        x="-52"
                        y="17"
                        width="104"
                        height="20"
                        rx="5"
                        fill="#0F172A"
                        fillOpacity="0.92"
                        stroke={isFocused ? '#FFFFFF' : fillColor}
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="30"
                        textAnchor="middle"
                        fill="#F8FAFC"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="ui-monospace, monospace"
                      >
                        {v.vehicleNumber}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
                En Route Emergency
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                Verified Standby
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
                Pending KYC / Break
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              Updated {new Date(fleet.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </div>

        {/* Right 4 Columns: Active Emergency Dispatches + Fleet Vehicle Roster */}
        <div className="lg:col-span-4 space-y-4">
          {/* Active Emergency Dispatch Calls */}
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Active Dispatch Calls ({filteredCalls.length})
              </h3>
              <Siren className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            </div>

            {filteredCalls.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No emergency ambulance calls match this filter.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                {filteredCalls.map((call) => {
                  const selected = selectedCall?.id === call.id;
                  return (
                    <button
                      key={call.id}
                      type="button"
                      onClick={() => {
                        setSelectedCallId(call.id);
                        setSelectedVehicleId(call.staffId);
                      }}
                      className={`w-full text-left rounded-xl border p-3 transition-colors space-y-1.5 ${
                        selected
                          ? 'border-rose-500 bg-rose-50/70 dark:border-rose-500/70 dark:bg-rose-950/30'
                          : 'border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900 dark:text-white">
                        <span className="truncate">{call.patientDisplayName}</span>
                        <span className="font-mono tabular-nums text-rose-700 dark:text-rose-300 shrink-0">
                          {call.routeMetrics?.etaMinutes ?? 10} min
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-1.5">
                        <span className="font-mono font-semibold">{call.vehicleNumber || call.staffId}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{call.status.replace('_', ' ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{call.dispatchDecision}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {call.areaLabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Fleet Vehicles Roster */}
          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Fleet Units ({filteredVehicles.length})
              </h3>
              <Truck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            </div>

            {filteredVehicles.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No ambulance units match your search.
              </p>
            ) : (
              <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                {filteredVehicles.map((v) => {
                  const selected = selectedVehicle?.staffId === v.staffId;
                  const isEnRoute = fleet.activeCalls.some(
                    (c) => c.staffId === v.staffId && c.status === 'en_route',
                  );
                  const statusKey = isEnRoute ? 'en_route' : v.dutyStatus || 'on_duty';
                  const statusMeta = UNIT_STATUS_META[statusKey] || UNIT_STATUS_META.on_duty;

                  return (
                    <button
                      key={v.staffId}
                      type="button"
                      onClick={() => {
                        setSelectedVehicleId(v.staffId);
                        setSelectedCallId(v.activeCallId || null);
                      }}
                      className={`w-full text-left rounded-xl border p-3 transition-colors space-y-1 ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50/60 dark:border-emerald-500/70 dark:bg-emerald-950/30'
                          : 'border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {v.vehicleNumber}
                        </span>
                        <span className={`text-[11px] font-semibold ${statusMeta.textClass}`}>
                          {v.verificationStatus !== 'verified'
                            ? `KYC ${v.verificationStatus}`
                            : statusMeta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-700 dark:text-slate-200 truncate font-medium">
                        {v.name}
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span>{v.unitType}</span>
                        <span>
                          {v.currentLocation.speedKmh} km/h · ★ {v.rating.toFixed(1)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Selected Vehicle & Dispatch Action Console */}
      {(selectedVehicle || selectedCall) && (
        <MotionCard className="rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Selected Vehicle Telemetry */}
            {selectedVehicle && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Selected Fleet Unit · {selectedVehicle.unitType}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {selectedVehicle.vehicleNumber} — {selectedVehicle.name}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {selectedVehicle.currentLocation.statusLabel}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                    {selectedVehicle.verifiedDocsCount}/{selectedVehicle.totalDocsCount} KYC docs
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-2.5">
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">Speed</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {selectedVehicle.currentLocation.speedKmh} km/h
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-2.5">
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">ETA</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {selectedVehicle.currentLocation.etaMinutes} min
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-2.5">
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">GPS Fix</span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-white">
                      {selectedVehicle.currentLocation.lat.toFixed(3)},{' '}
                      {selectedVehicle.currentLocation.lng.toFixed(3)}
                    </span>
                  </div>
                </div>

                {canControlSelectedVehicle && selectedVehicle.verificationStatus === 'verified' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {fleet.viewerStaffId === selectedVehicle.staffId && onBroadcastLocation && (
                      <button
                        type="button"
                        disabled={busyActionKey === `gps-${selectedVehicle.staffId}`}
                        onClick={() => void handleBroadcastOwnGps(selectedVehicle)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white min-h-[40px] disabled:opacity-60 whitespace-nowrap"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        Broadcast Unit GPS
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyActionKey === `sim-${selectedVehicle.staffId}`}
                      onClick={() => void handleSimulateFleetStep(selectedVehicle)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[40px] disabled:opacity-60 whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Simulate Fleet Step
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Selected Emergency Dispatch Controls */}
            <div className="space-y-3 border-t lg:border-t-0 lg:border-l border-slate-100 dark:border-slate-800 pt-4 lg:pt-0 lg:pl-5">
              {selectedCall ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                        Emergency Dispatch · {selectedCall.id}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                        {selectedCall.patientDisplayName} · {selectedCall.serviceName}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {selectedCall.areaLabel}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      ₹{selectedCall.amountPaidInr}
                    </span>
                  </div>

                  <p className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3 text-xs text-slate-700 dark:text-slate-200">
                    {selectedCall.symptomsSummary}
                    {selectedCall.routeMetrics && (
                      <span className="block mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {selectedCall.routeMetrics.distanceKm} km · ETA{' '}
                        {selectedCall.routeMetrics.etaMinutes} min ·{' '}
                        {selectedCall.routeMetrics.trafficCondition} traffic
                      </span>
                    )}
                  </p>

                  {/* Ambulance Owner Call Actions */}
                  {fleet.viewerStaffId === selectedCall.staffId && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedCall.dispatchDecision === 'pending' && onVisitDispatchDecision && (
                        <>
                          <button
                            type="button"
                            disabled={busyActionKey === `decision-${selectedCall.id}-accept`}
                            onClick={() => void handleCallDecision(selectedCall, 'accept')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white min-h-[40px] disabled:opacity-60 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Accept Dispatch
                          </button>
                          <button
                            type="button"
                            disabled={busyActionKey === `decision-${selectedCall.id}-reject`}
                            onClick={() => void handleCallDecision(selectedCall, 'reject')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 min-h-[40px] disabled:opacity-60 whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline &amp; Auto-Shift
                          </button>
                        </>
                      )}
                      {selectedCall.status !== 'in_progress' &&
                        selectedCall.dispatchDecision === 'accepted' &&
                        onUpdateVisitStatus && (
                          <button
                            type="button"
                            disabled={busyActionKey === `arrive-${selectedCall.id}`}
                            onClick={() => void handleMarkCallArrived(selectedCall)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white min-h-[40px] disabled:opacity-60 whitespace-nowrap"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            Mark Arrived at Pickup
                          </button>
                        )}
                    </div>
                  )}

                  {/* Admin Dispatcher Reassignment & Status Override */}
                  {currentUser?.role === 'admin' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <select
                        aria-label={`Reassign ambulance for ${selectedCall.id}`}
                        value={reassignDraft}
                        onChange={(e) => setReassignDraft(e.target.value)}
                        className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white min-h-[40px]"
                      >
                        {verifiedAmbulanceOptions.map((unit) => (
                          <option key={unit.staffId} value={unit.staffId}>
                            {unit.vehicleNumber} · {unit.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={
                          busyActionKey === `admin-call-${selectedCall.id}` ||
                          !reassignDraft ||
                          reassignDraft === selectedCall.staffId
                        }
                        onClick={() => void handleAdminReassignCall(selectedCall, reassignDraft)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-emerald-700 hover:opacity-95 px-3.5 py-2 text-xs font-semibold text-white min-h-[40px] disabled:opacity-50 whitespace-nowrap"
                      >
                        Reassign Ambulance
                      </button>

                      <select
                        aria-label={`Dispatch status override for ${selectedCall.id}`}
                        value={selectedCall.status}
                        disabled={busyActionKey === `admin-call-${selectedCall.id}`}
                        onChange={(e) =>
                          void handleAdminReassignCall(
                            selectedCall,
                            selectedCall.staffId,
                            e.target.value as VisitStatus,
                          )
                        }
                        className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white min-h-[40px]"
                      >
                        <option value="scheduled">scheduled</option>
                        <option value="en_route">en_route</option>
                        <option value="in_progress">in_progress</option>
                        <option value="completed">completed</option>
                      </select>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-4 text-xs text-slate-600 dark:text-slate-300">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Standby Unit Selected
                    </p>
                    <p className="mt-0.5">
                      Select an active emergency call on the map or queue to inspect pickup coordinates, accept dispatch, or reassign units.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </MotionCard>
      )}
    </section>
  );
};
