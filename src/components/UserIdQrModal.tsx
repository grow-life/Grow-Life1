import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/grow-life.ts';
import { QrPassSkeleton } from './SkeletonLoaders.tsx';

interface UserIdQrModalProps {
  open: boolean;
  currentUser: UserProfile | null;
  authToken: string | null;
  onClose: () => void;
}

interface IdQrResponse {
  qrToken: string;
  expiresAt: string;
  displayId: string;
  userSummary: {
    id: string;
    name: string;
    role: string;
    maskedPhone: string;
    avatarUrl: string | null;
    registrationNumber: string | null;
    roleTitle: string;
  };
}

export const UserIdQrModal: React.FC<UserIdQrModalProps> = ({
  open,
  currentUser,
  authToken,
  onClose,
}) => {
  const [qrData, setQrData] = useState<IdQrResponse | null>(null);
  const [qrImageDataUrl, setQrImageDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQrPass = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/id-qr', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as IdQrResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate Grow-Life ID QR pass.');
      }
      setQrData(data);
      const url = await QRCode.toDataURL(data.qrToken, {
        width: 300,
        margin: 2,
        color: {
          dark: '#064E3B',
          light: '#FFFFFF',
        },
        errorCorrectionLevel: 'M',
      });
      setQrImageDataUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate ID QR.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    if (open && authToken) {
      void loadQrPass();
    } else if (!open) {
      setCopied(false);
      setError(null);
    }
  }, [open, authToken, loadQrPass]);

  if (!open || !currentUser) return null;

  const handleCopyToken = async () => {
    if (!qrData?.qrToken) return;
    try {
      await navigator.clipboard.writeText(qrData.qrToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Clipboard unavailable. Download QR card PNG instead.');
    }
  };

  const handleDownloadQrCard = async () => {
    if (!qrImageDataUrl || !qrData) return;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clean PhonePe-inspired white card with emerald header band
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#065F46';
    ctx.fillRect(0, 0, canvas.width, 136);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('Grow-Life Care', 42, 58);
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#A7F3D0';
    ctx.fillText('Verified Digital ID QR · Instant OTP-Free Sign In', 42, 94);

    ctx.fillStyle = '#042F2E';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(qrData.userSummary.name, 42, 194);

    ctx.fillStyle = '#0F766E';
    ctx.font = '500 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `${qrData.userSummary.roleTitle} · ${qrData.userSummary.maskedPhone}`,
      42,
      228,
    );

    const qrImg = new Image();
    qrImg.onload = () => {
      ctx.strokeStyle = '#99F6E4';
      ctx.lineWidth = 3;
      ctx.strokeRect(130, 275, 380, 380);
      ctx.drawImage(qrImg, 150, 295, 340, 340);

      ctx.fillStyle = '#065F46';
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(qrData.displayId, 320, 704);

      ctx.fillStyle = '#0D9488';
      ctx.font = '500 14px system-ui, -apple-system, sans-serif';
      ctx.fillText('Scan inside Grow-Life Sign In → Scan ID QR to authenticate', 320, 744);

      const link = document.createElement('a');
      link.download = `grow-life-id-${qrData.displayId.toLowerCase()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    qrImg.src = qrImageDataUrl;
  };

  const displayRole = qrData?.userSummary.roleTitle || currentUser.role;
  const initials = currentUser.name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Top PhonePe-style emerald-sky identity header */}
        <div className="bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-700 px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-10 w-10 rounded-xl overflow-hidden border border-white/40 bg-white/15 flex items-center justify-center shrink-0">
                {currentUser.avatarUrl || qrData?.userSummary.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl || qrData?.userSummary.avatarUrl || ''}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-bold text-white">{initials}</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-100">
                  <QrCode className="w-3 h-3 shrink-0" />
                  <span>Grow-Life Verified ID QR</span>
                </div>
                <h2 className="text-sm font-bold text-white truncate">{currentUser.name}</h2>
                <p className="text-[11px] text-emerald-100/90 truncate">{displayRole}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close ID QR modal"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center Scannable QR Card */}
        <div className="p-4 space-y-4 bg-[#F9FBFA] dark:bg-slate-950">
          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-[11px] font-medium text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex flex-col items-center text-center shadow-xs">
            <p className="text-[11px] font-semibold text-slate-900 dark:text-white">
              Scan QR for Sign In · Share ID for Revisit &amp; Rebook
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              PhonePe-style QR · HMAC-SHA256 verified pass
            </p>

            <div className="mt-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white p-2.5">
              {loading || !qrImageDataUrl ? (
                <QrPassSkeleton />
              ) : (
                <img
                  src={qrImageDataUrl}
                  alt={`Grow-Life Digital ID QR for ${currentUser.name}`}
                  className="h-44 w-44 object-contain"
                />
              )}
            </div>

            {qrData && (
              <div className="mt-2.5 space-y-0.5">
                <div className="text-[11px] font-mono font-semibold tracking-wide text-emerald-800 dark:text-emerald-300">
                  User ID: {currentUser.growLifeUserId || qrData.displayId}
                  {qrData.userSummary.registrationNumber
                    ? ` · ${qrData.userSummary.registrationNumber}`
                    : ''}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {qrData.userSummary.maskedPhone} · Valid until{' '}
                  {new Date(qrData.expiresAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void loadQrPass()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px]"
            >
              <RefreshCw className={`w-3 h-3 text-emerald-600 dark:text-emerald-400 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyToken()}
              disabled={!qrData?.qrToken}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px]"
            >
              {copied ? (
                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadQrCard()}
              disabled={!qrImageDataUrl}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-2.5 py-2 text-[11px] font-semibold text-white hover:from-emerald-500 hover:to-teal-500 min-h-[40px]"
            >
              <Download className="w-3 h-3" />
              <span>Save PNG</span>
            </button>
          </div>

          <div className="flex items-start gap-2 text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Keep this QR card private. Anyone scanning it authenticates your Grow-Life session without needing an SMS OTP.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
