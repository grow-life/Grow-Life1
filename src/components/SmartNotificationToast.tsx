import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCheck, MessageSquare, Send, ShieldCheck, X } from 'lucide-react';

export interface SmartNotificationPayload {
  id: string;
  category: 'chat' | 'tracking' | 'reminder' | 'medication' | 'payment' | 'support' | 'refund';
  senderName: string;
  senderAvatarUrl?: string;
  serviceSubtitle?: string;
  body: string;
  createdAt: string;
  roomId?: string;
  staffId?: string;
  patientId?: string;
  visitId?: string;
  actionLabel?: string;
}

interface SmartNotificationToastProps {
  item: SmartNotificationPayload | null;
  onDismiss: () => void;
  onOpenChat: (opts: {
    staffId?: string;
    patientId?: string;
    visitId?: string;
    roomId?: string;
  }) => void;
  onNavigateAction?: (item: SmartNotificationPayload) => void;
  onOpenAlertsDrawer: () => void;
  onSendQuickReply?: (
    roomId: string,
    text: string,
    visitId?: string,
    serviceName?: string,
  ) => Promise<boolean>;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const SmartNotificationToast: React.FC<SmartNotificationToastProps> = ({
  item,
  onDismiss,
  onOpenChat,
  onNavigateAction,
  onOpenAlertsDrawer,
  onSendQuickReply,
}) => {
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    setReplyText('');
    setSending(false);
    setSentNotice(null);
    setReplyError(null);
    setIsPaused(false);
  }, [item?.id]);

  useEffect(() => {
    if (!item || isPaused || replyText.trim().length > 0 || sending) return;
    const timeout = window.setTimeout(() => {
      onDismiss();
    }, 9500);
    return () => window.clearTimeout(timeout);
  }, [item, isPaused, replyText, sending, onDismiss]);

  if (!item) return null;

  const isChatMessage = item.category === 'chat' || Boolean(item.roomId);
  const formattedTime = new Date(item.createdAt).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handlePrimaryNavigate = () => {
    onDismiss();
    if (onNavigateAction) {
      onNavigateAction(item);
      return;
    }
    if (isChatMessage || item.staffId || item.visitId) {
      onOpenChat({
        staffId: item.staffId,
        patientId: item.patientId,
        visitId: item.visitId,
        roomId: item.roomId,
      });
    } else {
      onOpenAlertsDrawer();
    }
  };

  const handleQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item.roomId || !onSendQuickReply || !replyText.trim() || sending) return;
    setSending(true);
    setReplyError(null);
    try {
      const ok = await onSendQuickReply(
        item.roomId,
        replyText.trim(),
        item.visitId,
        item.serviceSubtitle,
      );
      if (ok) {
        setReplyText('');
        setSentNotice('Reply delivered');
        window.setTimeout(() => {
          onDismiss();
        }, 1200);
      } else {
        setReplyError('Could not send quick reply.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      className="fixed top-20 right-4 left-4 sm:left-auto z-50 sm:w-[390px] rounded-2xl border border-emerald-500/35 dark:border-emerald-700/60 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden transition-all"
    >
      {/* Top status bar */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-emerald-50/75 dark:bg-emerald-950/50 px-3.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span className="text-[11px] font-bold tracking-wide text-emerald-900 dark:text-emerald-200 truncate">
            {isChatMessage ? 'Grow-Life Care Message' : 'Grow-Life Care Alert'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {formattedTime}
          </span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss message notification"
            className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-white/80 dark:hover:bg-slate-800"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Message Card — Tap body to go straight to section */}
      <div className="p-3.5 space-y-3">
        <button
          type="button"
          onClick={handlePrimaryNavigate}
          className="w-full text-left flex items-start gap-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors p-0.5"
        >
          {item.senderAvatarUrl ? (
            <img
              src={item.senderAvatarUrl}
              alt={item.senderName}
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-full object-cover border border-emerald-200 dark:border-emerald-800 shrink-0"
            />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-emerald-600 to-teal-600 text-xs font-bold text-white shrink-0">
              {getInitials(item.senderName)}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {item.senderName}
                </p>
                <ShieldCheck
                  className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
              </div>
              <CheckCheck
                className="w-4 h-4 text-sky-500 dark:text-sky-400 shrink-0"
                aria-label="Delivered"
              />
            </div>

            {item.serviceSubtitle && (
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 truncate mt-0.5">
                {item.serviceSubtitle}
              </p>
            )}

            <p className="mt-1 rounded-xl rounded-tl-sm border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200 line-clamp-3">
              {item.body}
            </p>
          </div>
        </button>

        {/* Inline quick reply when chat room is present */}
        {item.roomId && onSendQuickReply && (
          <form onSubmit={handleQuickReply} className="flex items-center gap-1.5">
            <input
              type="text"
              value={replyText}
              onChange={(e) => {
                setReplyText(e.target.value);
                if (replyError) setReplyError(null);
              }}
              placeholder="Quick reply…"
              className="flex-1 min-w-0 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-800 focus:outline-none min-h-[36px]"
            />
            <button
              type="submit"
              disabled={sending || !replyText.trim()}
              aria-label="Send quick reply"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-45 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        )}

        {sentNotice && (
          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            {sentNotice}
          </p>
        )}
        {replyError && (
          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            {replyError}
          </p>
        )}

        {/* Action Row */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              onDismiss();
              onOpenAlertsDrawer();
            }}
            className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400"
          >
            All Care Alerts
          </button>

          <button
            type="button"
            onClick={handlePrimaryNavigate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[34px]"
          >
            {item.actionLabel || (isChatMessage ? 'Open Chat' : 'Open & Decide')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
