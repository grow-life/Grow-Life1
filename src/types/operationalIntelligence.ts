export type OperationalWindow = '7d' | '30d' | 'all';

export type OperationalHealthStatus = 'optimal' | 'watch' | 'critical';

export type OperationalAnomalySeverity = 'critical' | 'warning' | 'info';

export type OperationalTargetView =
  | 'visits'
  | 'fleet'
  | 'staff'
  | 'users'
  | 'treasury'
  | 'moderation'
  | 'readiness';

export interface OperationalHealthComponent {
  id: 'dispatch' | 'fulfillment' | 'fleet' | 'fees' | 'support';
  label: string;
  score: number;
  weightPct: number;
  summary: string;
}

export interface OperationalAnomaly {
  id: string;
  severity: OperationalAnomalySeverity;
  category: 'dispatch' | 'fleet' | 'wallet' | 'kyc' | 'fees' | 'support' | 'quality';
  title: string;
  detail: string;
  metricValue: string;
  targetView: OperationalTargetView;
  actionLabel: string;
  detectedAt: string;
}

export interface OperationalServiceMetric {
  serviceId: string;
  serviceName: string;
  shortName: string;
  totalVisits: number;
  completedVisits: number;
  activeVisits: number;
  cancelledVisits: number;
  delayedVisits: number;
  grossVolumeInr: number;
  dualFeesCollectedInr: number;
  verifiedProvidersCount: number;
  onDutyProvidersCount: number;
  avgRating: number;
  utilizationRatioPct: number;
}

export interface OperationalDisciplineMetric {
  discipline: string;
  label: string;
  totalProviders: number;
  verifiedCount: number;
  pendingKycCount: number;
  availableCount: number;
  busyCount: number;
  onBreakCount: number;
  offlineCount: number;
  lowWalletCount: number;
  avgRating: number;
  avgWalletBalanceInr: number;
  totalCompletedTrips: number;
}

export interface OperationalDailyPoint {
  date: string;
  label: string;
  bookings: number;
  completed: number;
  cancelled: number;
  delayed: number;
  grossInr: number;
  patientFeesInr: number;
  providerFeesInr: number;
  totalFeesInr: number;
}

export interface OperationalProviderSnapshot {
  staffId: string;
  name: string;
  roleTitle: string;
  discipline: string;
  dutyStatus: string;
  walletBalanceInr: number;
  rating: number;
  conductStrikes: number;
  completedVisits: number;
  riskReasons: string[];
}

export interface OperationalFeeReconciliation {
  perSideFeeInr: number;
  completedVisitsCount: number;
  expectedTotalFeesInr: number;
  patientFeesCollectedInr: number;
  providerFeesCollectedInr: number;
  actualTotalFeesInr: number;
  shortfallInr: number;
  reconciliationRatePct: number;
  unreconciledVisitsCount: number;
  ambulanceCompletedCount: number;
  ambulanceFeesCollectedInr: number;
  videoCompletedCount: number;
  videoFeesExpectedInr: number;
  activeCarePassesCount: number;
  monthlyCarePassMrrInr: number;
}

export interface OperationalRecommendation {
  id: string;
  priority: 'high' | 'medium' | 'low';
  title: string;
  action: string;
  impactLabel: string;
  targetView: OperationalTargetView;
}

export type AutoBackupProviderCategory = 'doctor' | 'staff' | 'ambulance';

export interface AutoBackupPolicyConfig {
  enabled: boolean;
  maxRadiusKm: number;
  maxAmbulanceRadiusKm: number;
  autoTriggerDelayMinutes: number;
  requireSlotMatch: boolean;
  fallbackOutsideSlot: boolean;
  autoIncludeAmbulances: boolean;
  strictQualificationLevel: boolean;
  minWalletInr: number;
  updatedAt: string;
  updatedBy: string;
}

export interface AutoBackupDisciplineOption {
  discipline: string;
  label: string;
  category: AutoBackupProviderCategory;
  defaultServiceId: string;
}

export interface AutoBackupCandidateMatch {
  staffId: string;
  name: string;
  roleTitle: string;
  discipline: string;
  disciplineLabel: string;
  qualificationLevel: 'graduate' | 'postgraduate' | 'allied';
  qualificationDegree: string;
  serviceIds: string[];
  category: AutoBackupProviderCategory;
  dutyStatus: string;
  distanceKm: number;
  etaMinutes: number;
  slotMatched: boolean;
  exactStreamMatch: boolean;
  exactServiceMatch: boolean;
  qualificationMatch: 'same_or_higher' | 'same_stream_lower_tier';
  withinRadius: boolean;
  walletBalanceInr: number;
  walletReady: boolean;
  rating: number;
  activeInSlotCount: number;
  matchScore: number;
  eligible: boolean;
  matchReasons: string[];
  warnings: string[];
  currentAreaLabel: string;
  lat: number;
  lng: number;
}

export interface AutoBackupSlotMatrixRow {
  slotId: string;
  slotLabel: string;
  timeRange: string;
  discipline: string;
  disciplineLabel: string;
  category: AutoBackupProviderCategory;
  categoryLabel: string;
  readyProviders: number;
  activeVisits: number;
  backupHeadroom: number;
  status: 'covered' | 'tight' | 'gap';
}

export interface AutoBackupQueueItem {
  visitId: string;
  serviceId: string;
  serviceName: string;
  category: AutoBackupProviderCategory;
  requiredDiscipline: string;
  requiredDisciplineLabel: string;
  requiredQualificationLevel: 'graduate' | 'postgraduate' | 'allied';
  requiredQualificationDegree: string;
  patientName: string;
  address: string;
  lat: number;
  lng: number;
  slotId: string;
  slotLabel: string;
  status: string;
  currentStaffId: string;
  currentStaffName: string;
  backupStaffId?: string;
  backupStaffName?: string;
  riskLevel: 'critical' | 'high' | 'normal';
  needsBackup: boolean;
  riskReasons: string[];
  delayMinutes: number;
  recommendedBackup: AutoBackupCandidateMatch | null;
  topCandidates: AutoBackupCandidateMatch[];
}

export interface AutoBackupLocationPreset {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

export interface AutoBackupSlotOption {
  id: string;
  label: string;
  startHm: string;
  endHm: string;
}

export interface AutoBackupIntelligenceSection {
  policy: AutoBackupPolicyConfig;
  summary: {
    activeVisitsCount: number;
    atRiskVisitsCount: number;
    coveredByBackupCount: number;
    unbackedAtRiskCount: number;
    readyDoctorsCount: number;
    readyStaffCount: number;
    readyAmbulancesCount: number;
    slotGapsCount: number;
    avgRecommendedDistanceKm: number;
    recentAutoShiftsCount: number;
  };
  slotCoverage: AutoBackupSlotMatrixRow[];
  backupQueue: AutoBackupQueueItem[];
  availableSlots: AutoBackupSlotOption[];
  availableDisciplines: AutoBackupDisciplineOption[];
  locationPresets: AutoBackupLocationPreset[];
}

export interface OperationalIntelligenceSnapshot {
  generatedAt: string;
  window: OperationalWindow;
  health: {
    overallScore: number;
    status: OperationalHealthStatus;
    components: OperationalHealthComponent[];
  };
  dispatchSla: {
    totalVisits: number;
    completedVisits: number;
    activeVisits: number;
    cancelledVisits: number;
    delayedVisits: number;
    pendingAcceptanceCount: number;
    reassignedCount: number;
    providerFailureCancels: number;
    onTimeRatePct: number;
    cancellationRatePct: number;
    completionRatePct: number;
    avgEtaMinutes: number;
    avgDelayMinutes: number;
    avgAcceptLatencyMinutes: number | null;
  };
  feeReconciliation: OperationalFeeReconciliation;
  supportSla: {
    totalTickets: number;
    openTickets: number;
    inProgressTickets: number;
    callbackRequestsOpen: number;
    resolvedTickets: number;
    resolutionRatePct: number;
  };
  anomalies: OperationalAnomaly[];
  byService: OperationalServiceMetric[];
  byDiscipline: OperationalDisciplineMetric[];
  dailyTrend: OperationalDailyPoint[];
  riskProviders: OperationalProviderSnapshot[];
  topPerformers: OperationalProviderSnapshot[];
  recommendations: OperationalRecommendation[];
  autoBackup?: AutoBackupIntelligenceSection;
}

