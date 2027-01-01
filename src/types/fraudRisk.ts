export type FraudRiskWindow = '7d' | '30d' | '90d' | 'all';

export type FraudRiskCategory =
  | 'wallet_velocity'
  | 'cancellation_abuse'
  | 'referral_abuse'
  | 'duplicate_identity'
  | 'qr_conduct_bypass'
  | 'gps_anomaly'
  | 'provider_risk';

export type FraudRiskSeverity = 'critical' | 'high' | 'medium' | 'low';

export type FraudRiskBand = 'safe' | 'guarded' | 'elevated' | 'critical';

export type FraudDispositionStatus = 'open' | 'reviewed' | 'escalated' | 'dismissed';

export interface FraudRiskPolicyConfig {
  walletTopup24hMaxCount: number;
  walletTopup24hMaxInr: number;
  cancellationAbuseRatePct: number;
  cancellationMinVisits: number;
  referralBurstCount: number;
  referralBurstHours: number;
  gpsMaxSpeedKmh: number;
  conductStrikeAlertCount: number;
  accessDeniedAlertCount: number;
  highRiskScoreCutoff: number;
  updatedAt: string;
  updatedBy: string;
}

export interface FraudRiskAlertItem {
  id: string;
  category: FraudRiskCategory;
  severity: FraudRiskSeverity;
  score: number;
  entityType: 'user' | 'staff' | 'visit' | 'referral';
  entityId: string;
  entityName: string;
  entityRole: string;
  title: string;
  evidence: string;
  recommendedAction: string;
  detectedAt: string;
  status: FraudDispositionStatus;
  walletLocked?: boolean;
  canLockWallet: boolean;
  userIdForLock?: string;
}

export interface FraudEntityRiskProfile {
  entityId: string;
  entityType: 'user' | 'staff';
  name: string;
  role: string;
  growLifeUserId?: string;
  riskScore: number;
  riskBand: FraudRiskBand;
  alertCount: number;
  topCategories: FraudRiskCategory[];
  walletBalanceInr: number;
  walletLocked: boolean;
  lastSignalAt: string;
  canLockWallet: boolean;
  userIdForLock?: string;
}

export interface FraudCategorySummary {
  category: FraudRiskCategory;
  label: string;
  openCount: number;
  totalCount: number;
  criticalCount: number;
  avgScore: number;
}

export interface FraudRiskDispositionRecord {
  alertId: string;
  status: FraudDispositionStatus;
  note?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface FraudRiskLastScan {
  ranAt: string;
  actorId: string;
  actorName: string;
  window: FraudRiskWindow;
  platformRiskScore: number;
  openAlertsCount: number;
  highRiskEntitiesCount: number;
}

export interface FraudRiskKpis {
  platformRiskScore: number;
  riskBand: FraudRiskBand;
  openAlertsCount: number;
  criticalAlertsCount: number;
  highRiskEntitiesCount: number;
  walletsLockedCount: number;
  flaggedReferralsCount: number;
  blockedSecurityEventsCount: number;
  dismissedCount: number;
}

export interface FraudRiskOverview {
  window: FraudRiskWindow;
  generatedAt: string;
  policy: FraudRiskPolicyConfig;
  kpis: FraudRiskKpis;
  categories: FraudCategorySummary[];
  highRiskEntities: FraudEntityRiskProfile[];
  alerts: FraudRiskAlertItem[];
  lastScan: FraudRiskLastScan | null;
}

export type FraudRiskActionType =
  | 'lock_wallet'
  | 'unlock_wallet'
  | 'mark_reviewed'
  | 'escalate_alert'
  | 'dismiss_alert'
  | 'reopen_alert';
