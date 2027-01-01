export type AdminSubView =
  | 'overview'
  | 'intelligence'
  | 'automation'
  | 'revenue-integrity'
  | 'fraud-risk'
  | 'apk-features'
  | 'users'
  | 'staff'
  | 'staff-access'
  | 'visits'
  | 'fleet'
  | 'treasury'
  | 'moderation'
  | 'growth'
  | 'push-diagnostics'
  | 'readiness';

export type AdminMutationFn = (
  key: string,
  url: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  payload?: unknown,
  okToast?: string,
) => Promise<void>;

export const formatInr = (value: number | undefined | null) => {
  const safe = Number.isFinite(Number(value)) ? Number(value) : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(safe) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};
