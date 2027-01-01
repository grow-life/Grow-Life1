import React from 'react';
import { Bell, HeartHandshake, Send, Trash2, Video } from 'lucide-react';
import { AdminAllPortalsEditor } from '../AdminAllPortalsEditor.tsx';
import { MotionSection } from '../MotionCard.tsx';
import type { AppTab } from '../navigation/appNavigationConfig.tsx';
import type {
  AdminOverviewPayload,
  SupportTicketStatus,
} from '../../types/grow-life.ts';
import { formatInr, type AdminMutationFn } from './adminHelpers.ts';

interface AdminApkFeaturesTabProps {
  fullAdmin: boolean;
  data: AdminOverviewPayload;
  busyKey: string | null;
  broadcastTitle: string;
  onBroadcastTitleChange: (val: string) => void;
  broadcastBody: string;
  onBroadcastBodyChange: (val: string) => void;
  broadcastTargetRole: 'all' | 'patient' | 'staff';
  onBroadcastTargetRoleChange: (val: 'all' | 'patient' | 'staff') => void;
  broadcastCategory:
    | 'reminder'
    | 'tracking'
    | 'verification'
    | 'payment'
    | 'support'
    | 'medication';
  onBroadcastCategoryChange: (
    val:
      | 'reminder'
      | 'tracking'
      | 'verification'
      | 'payment'
      | 'support'
      | 'medication',
  ) => void;
  onRunMutation: AdminMutationFn;
  onSwitchWorkspace?: (tab: AppTab) => void;
}

export const AdminApkFeaturesTab: React.FC<AdminApkFeaturesTabProps> = ({
  fullAdmin,
  data,
  busyKey,
  broadcastTitle,
  onBroadcastTitleChange,
  broadcastBody,
  onBroadcastBodyChange,
  broadcastTargetRole,
  onBroadcastTargetRoleChange,
  broadcastCategory,
  onBroadcastCategoryChange,
  onRunMutation,
  onSwitchWorkspace,
}) => (
  <MotionSection className="space-y-5">
    <AdminAllPortalsEditor
      fullAdmin={fullAdmin}
      services={data.services || []}
      facilities={data.facilitiesCatalog || []}
      portalConfig={data.portalConfig}
      busyKey={busyKey}
      onRunMutation={onRunMutation}
      onSwitchWorkspace={onSwitchWorkspace}
    />

    {/* Module 3: Video Consultations & Care From Afar Sponsorships */}
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Video Consultations ({data.videoSessions.length})
            </h2>
          </div>
          {onSwitchWorkspace && (
            <button
              type="button"
              onClick={() => onSwitchWorkspace('video')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Open Video Clinic →
            </button>
          )}
        </div>
        {data.videoSessions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No video consultations logged yet.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-0.5">
            {data.videoSessions.slice(0, 12).map((vc) => {
              const isBusy = busyKey === `vc-${vc.id}`;
              return (
                <div
                  key={vc.id}
                  className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {vc.patientName} → {vc.staffName}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {vc.status} · ₹{vc.ratePerMinInr}/min · {vc.durationMinutes}m ({formatInr(vc.totalChargeInr)})
                    </div>
                  </div>
                  {vc.status === 'active' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void onRunMutation(
                          `vc-${vc.id}`,
                          `/api/admin/video-consults/${encodeURIComponent(vc.id)}`,
                          'PATCH',
                          { status: 'completed' },
                          `Closed & settled video consult ${vc.id}`,
                        )
                      }
                      className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap shrink-0"
                    >
                      Complete &amp; Settle
                    </button>
                  ) : (
                    <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Settled
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <HeartHandshake className="w-4 h-4 text-rose-700 dark:text-rose-400" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Care From Afar Sponsorships ({data.sponsorships?.length ?? 0})
          </h2>
        </div>
        {!data.sponsorships || data.sponsorships.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No parent sponsorships active.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-0.5">
            {data.sponsorships.map((sp) => {
              const isBusy = busyKey === `sp-${sp.id}`;
              return (
                <div
                  key={sp.id}
                  className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {sp.parentName} ({sp.parentCity}) · {sp.packageTitle}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      By {sp.sponsorName} · {sp.sessionsCompleted}/{sp.sessionsTotal} sessions · {sp.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {sp.sessionsCompleted < sp.sessionsTotal && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void onRunMutation(
                            `sp-${sp.id}`,
                            `/api/admin/sponsorships/${encodeURIComponent(sp.id)}`,
                            'PATCH',
                            { sessionsCompleted: sp.sessionsCompleted + 1 },
                            `Logged sponsorship session for ${sp.parentName}`,
                          )
                        }
                        className="rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 whitespace-nowrap"
                      >
                        +1 Session
                      </button>
                    )}
                    {sp.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void onRunMutation(
                            `sp-${sp.id}`,
                            `/api/admin/sponsorships/${encodeURIComponent(sp.id)}`,
                            'PATCH',
                            { status: 'completed' },
                            `Completed sponsorship for ${sp.parentName}`,
                          )
                        }
                        className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white whitespace-nowrap"
                      >
                        Complete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>

    {/* Module 4: Platform Push & Broadcast Dispatcher */}
    <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
      <div className="flex items-center gap-2">
        <Bell className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Broadcast Alert to APK Users &amp; Clinicians
        </h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <input
          type="text"
          value={broadcastTitle}
          onChange={(e) => onBroadcastTitleChange(e.target.value)}
          placeholder="Alert headline (e.g., Monsoon Dengue Checkup Camp)…"
          className="md:col-span-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
        />
        <div className="flex gap-2">
          <select
            aria-label="Broadcast audience"
            value={broadcastTargetRole}
            onChange={(e) =>
              onBroadcastTargetRoleChange(e.target.value as 'all' | 'patient' | 'staff')
            }
            className="flex-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-white"
          >
            <option value="all">All Users</option>
            <option value="patient">Patients Only</option>
            <option value="staff">Staff &amp; Doctors</option>
          </select>
          <select
            aria-label="Broadcast category"
            value={broadcastCategory}
            onChange={(e) =>
              onBroadcastCategoryChange(
                e.target.value as
                  | 'reminder'
                  | 'tracking'
                  | 'verification'
                  | 'payment'
                  | 'support'
                  | 'medication',
              )
            }
            className="flex-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-white"
          >
            <option value="reminder">Care Reminder</option>
            <option value="medication">Medication</option>
            <option value="verification">Verification</option>
            <option value="payment">Wallet/Escrow</option>
            <option value="support">Support</option>
          </select>
        </div>
        <input
          type="text"
          value={broadcastBody}
          onChange={(e) => onBroadcastBodyChange(e.target.value)}
          placeholder="Broadcast message body delivered to notification inbox & live WebSocket toast…"
          className="md:col-span-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
        />
        <button
          type="button"
          disabled={
            busyKey === 'broadcast-alert' ||
            !broadcastTitle.trim() ||
            !broadcastBody.trim()
          }
          onClick={() =>
            void onRunMutation(
              'broadcast-alert',
              '/api/admin/notifications/broadcast',
              'POST',
              {
                title: broadcastTitle.trim(),
                body: broadcastBody.trim(),
                targetRole: broadcastTargetRole,
                category: broadcastCategory,
              },
              `Broadcast sent to ${broadcastTargetRole} users`,
            ).then(() => {
              onBroadcastTitleChange('');
              onBroadcastBodyChange('');
            })
          }
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 min-h-[40px] whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          Send Live Broadcast
        </button>
      </div>
    </div>
  </MotionSection>
);

interface AdminModerationTabProps {
  data: AdminOverviewPayload;
  busyKey: string | null;
  ticketReplyDrafts: Record<string, string>;
  onUpdateTicketReplyDraft: (ticketId: string, text: string) => void;
  confirmDeleteKey: string | null;
  onSetConfirmDeleteKey: (key: string | null) => void;
  onRunMutation: AdminMutationFn;
}

export const AdminModerationTab: React.FC<AdminModerationTabProps> = ({
  data,
  busyKey,
  ticketReplyDrafts,
  onUpdateTicketReplyDraft,
  confirmDeleteKey,
  onSetConfirmDeleteKey,
  onRunMutation,
}) => (
  <MotionSection className="space-y-5">
    {/* Support Tickets */}
    <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
      <h2 className="text-base font-bold text-slate-900 dark:text-white">
        Support Desk Escalations ({data.supportTickets.length})
      </h2>
      {data.supportTickets.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">No support tickets logged.</p>
      ) : (
        <div className="space-y-3">
          {data.supportTickets.map((t) => {
            const isBusy = busyKey === `ticket-${t.id}`;
            return (
              <div
                key={t.id}
                className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {t.subject}
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t.userName} ({t.userRole}) · {t.category}
                    </p>
                  </div>
                  <select
                    aria-label={`Ticket status for ${t.subject}`}
                    disabled={isBusy}
                    value={t.status}
                    onChange={(e) =>
                      void onRunMutation(
                        `ticket-${t.id}`,
                        `/api/admin/support-tickets/${encodeURIComponent(t.id)}`,
                        'PATCH',
                        { status: e.target.value as SupportTicketStatus },
                        `Updated ticket status to ${e.target.value}`,
                      )
                    }
                    className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="assigned_to_human">assigned_to_human</option>
                    <option value="in_progress">in_progress</option>
                    <option value="resolved">resolved</option>
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={ticketReplyDrafts[t.id] || ''}
                    onChange={(e) => onUpdateTicketReplyDraft(t.id, e.target.value)}
                    placeholder="Reply as Admin Desk…"
                    className="flex-1 min-w-[200px] rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={isBusy || !(ticketReplyDrafts[t.id] || '').trim()}
                    onClick={() => {
                      const text = (ticketReplyDrafts[t.id] || '').trim();
                      void onRunMutation(
                        `ticket-${t.id}`,
                        `/api/admin/support-tickets/${encodeURIComponent(t.id)}`,
                        'PATCH',
                        { replyText: text, status: 'in_progress' },
                        'Sent admin reply on support ticket',
                      ).then(() => onUpdateTicketReplyDraft(t.id, ''));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Reply
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>

    {/* Content Moderation */}
    <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
      <h2 className="text-base font-bold text-slate-900 dark:text-white">
        Review Reels &amp; Community Feed Moderation ({data.reels.length + data.socialPosts.length})
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {data.reels.slice(0, 8).map((r) => {
          const key = `reel-${r.id}`;
          const confirming = confirmDeleteKey === key;
          return (
            <div
              key={r.id}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3.5 flex items-start justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white truncate">
                  Reel: {r.title}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {r.patientName} → {r.staffName} · ★ {r.rating}
                </div>
              </div>
              {confirming ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyKey === key}
                    onClick={() =>
                      void onRunMutation(
                        key,
                        `/api/admin/moderation/reel/${encodeURIComponent(r.id)}`,
                        'DELETE',
                        undefined,
                        'Removed review reel',
                      ).then(() => onSetConfirmDeleteKey(null))
                    }
                    className="rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetConfirmDeleteKey(null)}
                    className="text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onSetConfirmDeleteKey(key)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-800 dark:text-rose-200 shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
              )}
            </div>
          );
        })}
        {data.socialPosts.slice(0, 8).map((p) => {
          const key = `post-${p.id}`;
          const confirming = confirmDeleteKey === key;
          return (
            <div
              key={p.id}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3.5 flex items-start justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white truncate">
                  Post: {p.title}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {p.authorName} · {p.topic}
                </div>
              </div>
              {confirming ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyKey === key}
                    onClick={() =>
                      void onRunMutation(
                        key,
                        `/api/admin/moderation/social_post/${encodeURIComponent(p.id)}`,
                        'DELETE',
                        undefined,
                        'Removed community post',
                      ).then(() => onSetConfirmDeleteKey(null))
                    }
                    className="rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetConfirmDeleteKey(null)}
                    className="text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onSetConfirmDeleteKey(key)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-800 dark:text-rose-200 shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>

    {/* DPDP Deletion Requests */}
    <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
      <h2 className="text-base font-bold text-slate-900 dark:text-white">
        DPDP Data Deletion Requests ({data.deletionRequests.length})
      </h2>
      {data.deletionRequests.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No pending deletion requests.
        </p>
      ) : (
        <div className="space-y-2">
          {data.deletionRequests.map((req) => (
            <div
              key={req.id}
              className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {req.referenceId}
                </span>{' '}
                · {req.contactIdentifier} · {req.scope}
              </div>
              <button
                type="button"
                disabled={req.status === 'completed' || busyKey === `del-${req.id}`}
                onClick={() =>
                  void onRunMutation(
                    `del-${req.id}`,
                    `/api/admin/deletion-requests/${encodeURIComponent(req.id)}`,
                    'PATCH',
                    { status: 'completed' },
                    `Marked deletion ${req.referenceId} completed`,
                  )
                }
                className={`rounded-lg px-3 py-1 text-[11px] font-semibold ${
                  req.status === 'completed'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                }`}
              >
                {req.status === 'completed' ? 'Completed' : 'Mark Completed'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  </MotionSection>
);
