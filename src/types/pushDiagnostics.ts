import type { AppNotification, UserRole } from './grow-life.ts';

export type PushChannel = 'webpush' | 'fcm';
export type PushTargetChannel = 'both' | 'webpush' | 'fcm';
export type PushDeliveryOutcome = 'delivered' | 'failed' | 'expired' | 'skipped' | 'dry_run';
export type PushLogSource = 'live' | 'diagnostic' | 'dry_run';

export interface PushDeliveryLogEntry {
  id: string;
  timestamp: string;
  source: PushLogSource;
  channel: PushChannel;
  userId: string;
  userName: string;
  userRole: UserRole | 'unknown';
  deviceId?: string;
  deviceLabel?: string;
  targetPreview: string;
  category: AppNotification['category'];
  title: string;
  payloadBytes: number;
  httpStatus: number | null;
  latencyMs: number;
  outcome: PushDeliveryOutcome;
  errorCode?: string;
  errorMessage?: string;
}

export interface PushRegisteredDevice {
  id: string;
  channel: PushChannel;
  userId: string;
  userName: string;
  userRole: UserRole | 'unknown';
  deviceLabel: string;
  targetPreview: string;
  endpointHost?: string;
  hasEncryptionKeys?: boolean;
  createdAt: string;
  lastDeliveredAt?: string;
}

export interface PushTargetUserOption {
  id: string;
  name: string;
  role: UserRole;
  growLifeUserId?: string;
  webPushCount: number;
  fcmCount: number;
}

export interface PushDiagnosticsSnapshot {
  generatedAt: string;
  vapid: {
    configuredFromEnv: boolean;
    subject: string;
    publicKeyPreview: string;
    publicKeyLength: number;
    maxPayloadBytes: number;
    activeSubscriptions: number;
    envKeyIssue?: string;
  };
  fcm: {
    configured: boolean;
    projectId: string | null;
    clientEmailMasked: string | null;
    tokenCached: boolean;
    tokenExpiresAt: string | null;
    googleServicesJsonPresent: boolean;
    googleServicesPackageMatch: boolean;
    expectedPackage: string;
    activeTokens: number;
    missingRequirements: string[];
  };
  summary: {
    totalLogged: number;
    deliveredCount: number;
    failedCount: number;
    expiredPrunedCount: number;
    dryRunCount: number;
    avgLatencyMs: number;
    successRatePct: number;
  };
  devices: PushRegisteredDevice[];
  targetUsers: PushTargetUserOption[];
  logs: PushDeliveryLogEntry[];
}

export interface PushDiagnosticTestRequest {
  channel: PushTargetChannel;
  targetUserId?: string;
  deviceId?: string;
  category: AppNotification['category'];
  title: string;
  body: string;
  dryRun: boolean;
}

export interface PushDiagnosticTestResponse {
  ok: boolean;
  dryRun: boolean;
  notificationId: string;
  channel: PushTargetChannel;
  targetUserName: string;
  summary: {
    attempted: number;
    delivered: number;
    failed: number;
    expiredPruned: number;
    dryRunCount: number;
  };
  payloadPreviews: {
    webpush?: {
      json: string;
      bytes: number;
      maxBytes: number;
      urgency: 'high' | 'normal';
      deepLink: string;
    };
    fcm?: {
      json: string;
      bytes: number;
      maxBytes: number;
      priority: 'HIGH' | 'NORMAL';
      channelId: string;
      deepLink: string;
    };
  };
  results: PushDeliveryLogEntry[];
  warning?: string;
}

export interface FcmOAuthVerifyResponse {
  ok: boolean;
  configured: boolean;
  latencyMs: number;
  projectId: string | null;
  tokenExpiresAt: string | null;
  message: string;
  errorCode?: string;
}
