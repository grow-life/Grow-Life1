import crypto from 'node:crypto';
import type { PushDeliveryLogEntry } from '../src/types/pushDiagnostics.ts';

const MAX_LOG_ENTRIES = 60;
const deliveryLogs: PushDeliveryLogEntry[] = [];

export function recordPushDeliveryLog(
  entry: Omit<PushDeliveryLogEntry, 'id' | 'timestamp'> & { timestamp?: string },
): PushDeliveryLogEntry {
  const full: PushDeliveryLogEntry = {
    id: `plog-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: entry.timestamp || new Date().toISOString(),
    ...entry,
  };
  deliveryLogs.unshift(full);
  if (deliveryLogs.length > MAX_LOG_ENTRIES) {
    deliveryLogs.length = MAX_LOG_ENTRIES;
  }
  return full;
}

export function getPushDeliveryLogs(): PushDeliveryLogEntry[] {
  return deliveryLogs.map((entry) => ({ ...entry }));
}

export function clearPushDeliveryLogs(): number {
  const count = deliveryLogs.length;
  deliveryLogs.length = 0;
  return count;
}

export function summarizePushDeliveryLogs(logs: PushDeliveryLogEntry[]) {
  const nonDryRun = logs.filter((l) => l.outcome !== 'dry_run' && l.outcome !== 'skipped');
  const deliveredCount = logs.filter((l) => l.outcome === 'delivered').length;
  const failedCount = logs.filter((l) => l.outcome === 'failed').length;
  const expiredPrunedCount = logs.filter((l) => l.outcome === 'expired').length;
  const dryRunCount = logs.filter((l) => l.outcome === 'dry_run').length;

  const timed = nonDryRun.filter((l) => l.latencyMs > 0);
  const avgLatencyMs =
    timed.length > 0
      ? Math.round(timed.reduce((sum, l) => sum + l.latencyMs, 0) / timed.length)
      : 0;
  const successRatePct =
    nonDryRun.length > 0 ? Math.round((deliveredCount / nonDryRun.length) * 100) : 0;

  return {
    totalLogged: logs.length,
    deliveredCount,
    failedCount,
    expiredPrunedCount,
    dryRunCount,
    avgLatencyMs,
    successRatePct,
  };
}

export function maskPushEndpoint(endpoint: string): { host: string; preview: string } {
  try {
    const parsed = new URL(endpoint);
    const tail = parsed.pathname.slice(-8) || 'token';
    return {
      host: parsed.hostname,
      preview: `${parsed.hostname}/…${tail}`,
    };
  } catch {
    return {
      host: 'unknown',
      preview: endpoint.length > 14 ? `…${endpoint.slice(-8)}` : 'invalid-endpoint',
    };
  }
}

export function maskFcmToken(token: string): string {
  const clean = token.trim();
  if (clean.length <= 14) {
    return `${clean.slice(0, 3)}…(${clean.length} chars)`;
  }
  return `${clean.slice(0, 6)}…${clean.slice(-6)} (${clean.length}c)`;
}

export function maskEmailAddress(email: string | null): string | null {
  if (!email) return null;
  const atIdx = email.indexOf('@');
  if (atIdx <= 0) return 'configured';
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx);
  const prefix = local.slice(0, Math.min(4, local.length));
  return `${prefix}…${domain}`;
}
