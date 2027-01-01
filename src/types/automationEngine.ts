export type AutomationModuleId =
  | 'bookingManagement'
  | 'notifications'
  | 'membershipVerification'
  | 'reminders'
  | 'complaintEscalation';

export interface AutomationPolicyConfig {
  enabled: boolean;
  bookingManagement: {
    enabled: boolean;
    pendingAcceptAlertMinutes: number;
    delayFlagMinutes: number;
    triggerStrictAutoBackup: boolean;
  };
  notifications: {
    enabled: boolean;
    cooldownMinutes: number;
    notifyLowWalletUsers: boolean;
    notifyLowWalletProviders: boolean;
    minWalletInr: number;
  };
  membershipVerification: {
    enabled: boolean;
    autoExpirePastDue: boolean;
    notifyExpiringSoonDays: number;
    flagInactiveWithActiveBookings: boolean;
  };
  reminders: {
    enabled: boolean;
    visitLeadHours: number;
    includeMedicationReminders: boolean;
    cooldownMinutes: number;
  };
  complaintEscalation: {
    enabled: boolean;
    escalateAfterMinutes: number;
    autoEscalateCallbacks: boolean;
    escalationLeadName: string;
  };
  updatedAt: string;
  updatedBy: string;
}

export interface AutomationQueuePreviewItem {
  id: string;
  title: string;
  detail: string;
  severity: 'critical' | 'warning' | 'info';
  targetId: string;
}

export interface AutomationModuleStatus {
  id: AutomationModuleId;
  label: string;
  description: string;
  enabled: boolean;
  eligibleCount: number;
  statusLabel: string;
  items: AutomationQueuePreviewItem[];
}

export interface AutomationModuleRunSummary {
  moduleId: AutomationModuleId;
  executed: boolean;
  actionsTaken: number;
  skippedCount: number;
  notes: string[];
}

export interface AutomationRunLogEntry {
  id: string;
  ranAt: string;
  actorId: string;
  actorName: string;
  dryRun: boolean;
  modulesRequested: AutomationModuleId[];
  totalActionsTaken: number;
  results: AutomationModuleRunSummary[];
}

export interface AutomationEngineOverview {
  generatedAt: string;
  policy: AutomationPolicyConfig;
  summary: {
    totalEligibleActions: number;
    enabledModulesCount: number;
    bookingActionsDue: number;
    notificationsDue: number;
    membershipIssuesDue: number;
    remindersDue: number;
    escalationsDue: number;
    totalRunsRecorded: number;
  };
  modules: AutomationModuleStatus[];
  recentRuns: AutomationRunLogEntry[];
}
