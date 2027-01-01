export type RevenueIntegrityWindow = '7d' | '30d' | '90d' | 'all';

export type RevenueStreamId = 'homeCare' | 'ambulance' | 'videoConsult';

export type RevenueLeakageKind =
  | 'missed_patient_fee'
  | 'missed_provider_fee'
  | 'missed_both_fees'
  | 'stuck_escrow'
  | 'payout_mismatch'
  | 'video_fee_missing';

export type RevenueSeverity = 'critical' | 'warning' | 'info';

export type RevenueHealthBand = 'excellent' | 'healthy' | 'watch' | 'critical';

export interface RevenueIntegrityPolicyConfig {
  perSideFeeInr: number;
  stuckEscrowHours: number;
  refundSpikeRatePct: number;
  refundSpikeMinCount: number;
  payoutMismatchToleranceInr: number;
  lowWalletThresholdInr: number;
  carePassMonthlyFeeInr: number;
  autoNotifyLowWallet: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface FeeStreamBreakdown {
  streamId: RevenueStreamId;
  label: string;
  completedCount: number;
  expectedPatientFeesInr: number;
  collectedPatientFeesInr: number;
  expectedProviderFeesInr: number;
  collectedProviderFeesInr: number;
  expectedTotalFeesInr: number;
  collectedTotalFeesInr: number;
  missedFeeCount: number;
  leakageInr: number;
  captureRatePct: number;
}

export interface RevenueLeakageItem {
  id: string;
  kind: RevenueLeakageKind;
  severity: RevenueSeverity;
  stream: RevenueStreamId;
  referenceId: string;
  patientId?: string;
  patientName: string;
  staffId?: string;
  staffName: string;
  serviceName: string;
  expectedInr: number;
  actualInr: number;
  deltaInr: number;
  ageHours: number;
  reason: string;
  suggestedAction: string;
  createdAt: string;
  canRecoverFee: boolean;
  canReleaseEscrow: boolean;
  canReconcileMismatch: boolean;
}

export interface RefundReasonSummary {
  reason: string;
  count: number;
  totalInr: number;
}

export interface RefundSpikeMetrics {
  totalRefundsCount: number;
  totalRefundedInr: number;
  totalOrdersConsidered: number;
  refundRatePct: number;
  thresholdRatePct: number;
  recent7dCount: number;
  recent7dInr: number;
  prev7dCount: number;
  prev7dInr: number;
  weekOverWeekPct: number;
  isSpike: boolean;
  spikeReason: string | null;
  topReasons: RefundReasonSummary[];
}

export interface DailyRevenuePoint {
  date: string;
  label: string;
  patientFeesInr: number;
  providerFeesInr: number;
  ambulanceFeesInr: number;
  videoFeesInr: number;
  carePassShareInr: number;
  refundsInr: number;
  netRevenueInr: number;
  completedOrders: number;
}

export interface RevenueProjection {
  trailingDays: number;
  avgDailyGrossFeesInr: number;
  avgDailyRefundDragInr: number;
  avgDailyNetRevenueInr: number;
  projectedDailyNetInr: number;
  projectedMonthlyNetInr: number;
  projectedRecoverableUpsideInr: number;
  carePassMrrInr: number;
  activeCarePassesCount: number;
  confidenceLabel: 'high' | 'moderate' | 'early_data';
  monthlyBreakdown: {
    homeCareDualFeesInr: number;
    ambulanceDualFeesInr: number;
    videoDualFeesInr: number;
    carePassMrrInr: number;
    estimatedGatewayDragInr: number;
    projectedRefundDragInr: number;
  };
}

export interface WalletFeeExposureSummary {
  patientsBelowFeeCount: number;
  providersBelowFeeCount: number;
  ambulancesBelowFeeCount: number;
  patientWalletsTotalInr: number;
  staffWalletsTotalInr: number;
  totalEscrowHeldInr: number;
  ledgerFeeCreditsRecordedInr: number;
  ledgerPayoutsDisbursedInr: number;
  ledgerRefundsRecordedInr: number;
  atRiskBookingFeeInr: number;
}

export interface RevenueIntegrityKpis {
  integrityScore: number;
  healthBand: RevenueHealthBand;
  expectedDualFeesInr: number;
  collectedDualFeesInr: number;
  feeCaptureRatePct: number;
  totalLeakageInr: number;
  missedFeeCount: number;
  stuckEscrowCount: number;
  stuckEscrowInr: number;
  payoutMismatchCount: number;
  payoutMismatchDeltaInr: number;
  refundRatePct: number;
  isRefundSpike: boolean;
  projectedDailyNetInr: number;
  projectedMonthlyNetInr: number;
}

export interface RevenueIntegrityLastRun {
  ranAt: string;
  actorId: string;
  actorName: string;
  window: RevenueIntegrityWindow;
  integrityScore: number;
  issuesFound: number;
  totalLeakageInr: number;
}

export interface RevenueIntegrityOverview {
  window: RevenueIntegrityWindow;
  generatedAt: string;
  policy: RevenueIntegrityPolicyConfig;
  kpis: RevenueIntegrityKpis;
  streams: FeeStreamBreakdown[];
  refundSpike: RefundSpikeMetrics;
  walletExposure: WalletFeeExposureSummary;
  leakageItems: RevenueLeakageItem[];
  dailySeries: DailyRevenuePoint[];
  projection: RevenueProjection;
  lastAuditRun: RevenueIntegrityLastRun | null;
}

export type RevenueRemediationAction =
  | 'recover_visit_fee'
  | 'release_stuck_escrow'
  | 'reconcile_mismatch'
  | 'notify_low_wallet_fees';
