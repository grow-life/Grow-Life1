import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SharedCardExpandMotion } from './navigation/SharedCardExpandMotion.tsx';
import {
  CheckCircle2,
  Copy,
  Gift,
  HelpCircle,
  MessageCircle,
  Pin,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Stethoscope,
  ThumbsUp,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type {
  DoctorQnaCategory,
  DoctorQnaItem,
  ReferralSummaryPayload,
  ReferralValidatePayload,
  ServiceCategoryId,
  UserProfile,
} from '../types/grow-life.ts';
import { triggerHapticTap } from '../utils/haptics.ts';

export type GrowthHubTab = 'referrals' | 'qna';

interface GrowthHubModalProps {
  open: boolean;
  initialTab: GrowthHubTab;
  initialRefCode?: string | null;
  currentUser: UserProfile | null;
  authToken: string | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onBookService: (serviceId: ServiceCategoryId) => void;
  onOpenVideoConsult: (staffId?: string) => void;
  onWalletChanged?: (newBalanceInr?: number) => void;
  onNotify: (message: string, variant?: 'success' | 'error' | 'info') => void;
}

const QNA_CATEGORIES: Array<{ id: DoctorQnaCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Topics' },
  { id: 'general_fever', label: 'Fever & Infections' },
  { id: 'senior_care', label: 'Senior Care & BP' },
  { id: 'child_care', label: 'Child & Baby Care' },
  { id: 'physio_recovery', label: 'Physio & Recovery' },
  { id: 'emergency_triage', label: 'Emergency Triage' },
  { id: 'lab_diagnostics', label: 'Lab Tests' },
  { id: 'mental_wellness', label: 'Mental Wellness' },
];

const SERVICE_CTA_LABELS: Record<ServiceCategoryId, string> = {
  'doctor-visit': 'Book Home Doctor',
  'dental-health': 'Book Dental Visit',
  'nursing-care': 'Book Home Nurse',
  physiotherapy: 'Book Home Physio',
  'lab-test': 'Book Home Lab Test',
  panchakarma: 'Book Ayurveda Care',
  'psychology-therapy': 'Book Therapy Session',
  'ambulance-service': 'Dispatch Ambulance',
};

function getCategoryLabel(category: DoctorQnaCategory): string {
  return QNA_CATEGORIES.find((c) => c.id === category)?.label || 'General Health';
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export const GrowthHubModal: React.FC<GrowthHubModalProps> = ({
  open,
  initialTab,
  initialRefCode,
  currentUser,
  authToken,
  onClose,
  onOpenAuth,
  onBookService,
  onOpenVideoConsult,
  onWalletChanged,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<GrowthHubTab>(initialTab);

  // Referral state
  const [referralSummary, setReferralSummary] = useState<ReferralSummaryPayload | null>(null);
  const [referralLoading, setReferralLoading] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [invitePreview, setInvitePreview] = useState<ReferralValidatePayload | null>(null);
  const [isApplyingCode, setIsApplyingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Ask-a-Doctor Q&A state
  const [qnaItems, setQnaItems] = useState<DoctorQnaItem[]>([]);
  const [qnaLoading, setQnaLoading] = useState(false);
  const [qnaCategory, setQnaCategory] = useState<DoctorQnaCategory | 'all'>('all');
  const [qnaSearch, setQnaSearch] = useState('');
  const [showAskForm, setShowAskForm] = useState(false);
  const [askTitle, setAskTitle] = useState('');
  const [askQuestion, setAskQuestion] = useState('');
  const [askCategory, setAskCategory] = useState<DoctorQnaCategory>('general_fever');
  const [askCityTag, setAskCityTag] = useState('Gurgaon NCR');
  const [isSubmittingQuestion, setIsSubmittingQuestion] = useState(false);

  // Clinician reply state
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [replyServiceId, setReplyServiceId] = useState<ServiceCategoryId>('doctor-visit');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  const canAnswerAsClinician = currentUser?.role === 'staff' || currentUser?.role === 'admin';

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (initialRefCode) {
      setInviteInput(initialRefCode.toUpperCase());
    }
  }, [initialRefCode]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const fetchReferralSummary = useCallback(async () => {
    if (!authToken) {
      setReferralSummary(null);
      return;
    }
    setReferralLoading(true);
    try {
      const res = await fetch('/api/growth/referral', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as ReferralSummaryPayload;
        setReferralSummary(data);
      }
    } catch {
      // Keep UI calm on transient offline error
    } finally {
      setReferralLoading(false);
    }
  }, [authToken]);

  const validateInviteCode = useCallback(async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (clean.length < 4) {
      setInvitePreview(null);
      return;
    }
    try {
      const res = await fetch(`/api/growth/referral/validate/${encodeURIComponent(clean)}`);
      if (res.ok) {
        const data = (await res.json()) as ReferralValidatePayload;
        setInvitePreview(data);
      }
    } catch {
      setInvitePreview(null);
    }
  }, []);

  const fetchQna = useCallback(async () => {
    setQnaLoading(true);
    try {
      const params = new URLSearchParams();
      if (qnaCategory !== 'all') params.set('category', qnaCategory);
      if (qnaSearch.trim()) params.set('q', qnaSearch.trim());
      const res = await fetch(`/api/growth/qna?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { items?: DoctorQnaItem[] };
        setQnaItems(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      // Ignore offline transient failure
    } finally {
      setQnaLoading(false);
    }
  }, [qnaCategory, qnaSearch]);

  useEffect(() => {
    if (!open) return;
    if (activeTab === 'referrals') {
      void fetchReferralSummary();
      if (initialRefCode) {
        void validateInviteCode(initialRefCode);
      }
    } else {
      void fetchQna();
    }
  }, [open, activeTab, fetchReferralSummary, fetchQna, initialRefCode, validateInviteCode]);

  const whatsappShareUrl = useMemo(() => {
    if (!referralSummary) return 'https://wa.me/';
    const msg = `Try Grow-Life for doorstep doctors, nurses, NABL lab tests & 24×7 ambulance in Delhi NCR. Use my invite code ${referralSummary.referralCode} and we both get ₹${referralSummary.rewardPerInviteInr} wallet credit: ${referralSummary.shareUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [referralSummary]);

  if (!open) return null;

  const handleCopyReferralCode = async () => {
    if (!referralSummary) return;
    triggerHapticTap('light');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(referralSummary.referralCode);
      }
      setCopiedCode(true);
      onNotify(`Invite code ${referralSummary.referralCode} copied!`);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      onNotify(`Your invite code is ${referralSummary.referralCode}`);
    }
  };

  const handleNativeShare = async () => {
    if (!referralSummary) return;
    triggerHapticTap('light');
    const text = `Join Grow-Life with my invite code ${referralSummary.referralCode} — we both get ₹${referralSummary.rewardPerInviteInr} in wallet credit for home doctors, nurses, lab tests & video consults.`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: 'Grow-Life — Get ₹100 Care Credit',
          text,
          url: referralSummary.shareUrl,
        });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(`${text} ${referralSummary.shareUrl}`);
        onNotify('Invite link copied — paste in WhatsApp or SMS!');
      }
    } catch {
      // User dismissed share sheet
    }
  };

  const handleApplyReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !authToken) {
      onOpenAuth();
      return;
    }
    const clean = inviteInput.trim().toUpperCase();
    if (clean.length < 4) {
      onNotify('Please enter a valid invite code.', 'error');
      return;
    }
    setIsApplyingCode(true);
    try {
      const res = await fetch('/api/growth/referral/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ code: clean }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        walletBalanceInr?: number;
        summary?: ReferralSummaryPayload;
      };
      if (!res.ok) {
        onNotify(data.error || 'Could not apply invite code.', 'error');
        return;
      }
      triggerHapticTap('medium');
      if (data.summary) setReferralSummary(data.summary);
      setInvitePreview(null);
      onWalletChanged?.(data.walletBalanceInr);
      onNotify(data.message || '₹100 referral credit unlocked!', 'success');
    } catch {
      onNotify('Network error while redeeming invite code.', 'error');
    } finally {
      setIsApplyingCode(false);
    }
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !authToken) {
      onOpenAuth();
      return;
    }
    setIsSubmittingQuestion(true);
    try {
      const res = await fetch('/api/growth/qna', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: askTitle.trim(),
          question: askQuestion.trim(),
          category: askCategory,
          cityTag: askCityTag.trim() || 'Delhi NCR',
        }),
      });
      const data = (await res.json()) as { item?: DoctorQnaItem; error?: string };
      if (!res.ok) {
        onNotify(data.error || 'Unable to post your question.', 'error');
        return;
      }
      if (data.item) {
        setQnaItems((prev) => [data.item!, ...prev]);
      }
      setAskTitle('');
      setAskQuestion('');
      setShowAskForm(false);
      onNotify('Question posted! Verified clinicians will reply shortly.', 'success');
    } catch {
      onNotify('Network error while posting question.', 'error');
    } finally {
      setIsSubmittingQuestion(false);
    }
  };

  const handleToggleHelpful = async (itemId: string) => {
    if (!currentUser || !authToken) {
      onOpenAuth();
      return;
    }
    try {
      const res = await fetch(`/api/growth/qna/${encodeURIComponent(itemId)}/helpful`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { item?: DoctorQnaItem };
      if (data.item) {
        setQnaItems((prev) => prev.map((q) => (q.id === itemId ? data.item! : q)));
      }
    } catch {
      // Ignore transient failure
    }
  };

  const handleSubmitReply = async (e: React.FormEvent, itemId: string) => {
    e.preventDefault();
    if (!authToken || !canAnswerAsClinician) return;
    setIsSubmittingReply(true);
    try {
      const res = await fetch(`/api/growth/qna/${encodeURIComponent(itemId)}/answer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          body: replyBody.trim(),
          recommendedServiceId: replyServiceId,
        }),
      });
      const data = (await res.json()) as { item?: DoctorQnaItem; error?: string };
      if (!res.ok) {
        onNotify(data.error || 'Could not post reply.', 'error');
        return;
      }
      if (data.item) {
        setQnaItems((prev) => prev.map((q) => (q.id === itemId ? data.item! : q)));
      }
      setReplyingToId(null);
      setReplyBody('');
      onNotify('Verified reply published!', 'success');
    } catch {
      onNotify('Network error while publishing reply.', 'error');
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleDeleteQuestion = async (itemId: string) => {
    if (!authToken) return;
    try {
      const res = await fetch(`/api/growth/qna/${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        onNotify('Could not delete this question.', 'error');
        return;
      }
      setQnaItems((prev) => prev.filter((q) => q.id !== itemId));
      onNotify('Question removed.');
    } catch {
      onNotify('Network error while deleting question.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="growth-hub-title"
      data-testid="growth-hub-modal"
    >
      <SharedCardExpandMotion
        targetWidth={768}
        targetHeight={640}
        className="relative w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 px-5 py-4 sm:px-6 bg-[#F4F8F6] dark:bg-slate-900/95">
          <div>
            <h2
              id="growth-hub-title"
              className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight"
            >
              Invite Rewards &amp; Ask a Doctor
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Give ₹100, get ₹100 on WhatsApp invites — or read free health answers from verified clinicians.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Growth Hub"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex gap-2 px-5 pt-4 pb-3 sm:px-6 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            data-testid="growth-tab-referrals"
            onClick={() => setActiveTab('referrals')}
            className={`flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
              activeTab === 'referrals'
                ? 'bg-[#0F766E] text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Gift className="w-4 h-4 shrink-0" />
            Refer &amp; Earn ₹100
          </button>
          <button
            type="button"
            data-testid="growth-tab-qna"
            onClick={() => setActiveTab('qna')}
            className={`flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
              activeTab === 'qna'
                ? 'bg-[#0F766E] text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <HelpCircle className="w-4 h-4 shrink-0" />
            Ask a Doctor
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
          {activeTab === 'referrals' ? (
            <>
              {/* Non-PHI friend invite preview banner */}
              {invitePreview?.valid && !referralSummary?.alreadyRedeemedCode && (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-sm text-emerald-950 dark:text-emerald-100">
                    <p className="font-bold">
                      {invitePreview.referrerFirstName} invited you to Grow-Life
                    </p>
                    <p className="mt-0.5 text-emerald-800 dark:text-emerald-200">
                      Apply code <span className="font-mono font-bold">{invitePreview.referralCode}</span> below to unlock{' '}
                      <span className="tabular-nums font-bold">₹{invitePreview.bonusInr}</span> in wallet credit for both of you.
                    </p>
                  </div>
                </div>
              )}

              {!currentUser ? (
                <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/60 p-6 text-center space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 dark:bg-emerald-900/50 text-[#0F766E] dark:text-emerald-300">
                    <Gift className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Unlock your personal ₹100 invite code
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                    Sign in to get your WhatsApp invite link, earn ₹100 every time a neighbor or family member joins, or redeem a friend&apos;s code.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-6 text-sm font-bold text-white transition-colors"
                  >
                    Sign In to Get Invite Code
                  </button>
                </div>
              ) : (
                <>
                  {/* Code + Share card */}
                  <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/70 bg-gradient-to-br from-[#EDF7F4] to-white dark:from-slate-800 dark:to-slate-900 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
                          Your personal invite code
                        </p>
                        <p
                          data-testid="referral-code-value"
                          className="text-2xl sm:text-3xl font-black tracking-wide text-slate-900 dark:text-white font-mono mt-1"
                        >
                          {referralLoading && !referralSummary ? 'Loading…' : referralSummary?.referralCode || '—'}
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="referral-copy-btn"
                        onClick={handleCopyReferralCode}
                        disabled={!referralSummary}
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                      >
                        {copiedCode ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        {copiedCode ? 'Copied' : 'Copy Code'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <a
                        href={whatsappShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="referral-whatsapp-link"
                        className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#15803D] hover:bg-[#166534] px-4 text-sm font-bold text-white transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        Share on WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={handleNativeShare}
                        disabled={!referralSummary}
                        className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#0F766E]/30 dark:border-emerald-700 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 px-4 text-sm font-bold text-[#0F766E] dark:text-emerald-300 transition-colors disabled:opacity-50"
                      >
                        <Share2 className="w-4 h-4 shrink-0" />
                        Share Invite Link
                      </button>
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/60 p-3.5 text-center">
                      <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-[#0F766E] dark:text-emerald-400">
                        ₹{referralSummary?.totalEarnedInr ?? 0}
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                        Total Earned
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/60 p-3.5 text-center">
                      <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {referralSummary?.totalReferred ?? 0}
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                        Friends Joined
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/60 p-3.5 text-center">
                      <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {referralSummary?.remainingRewards ?? 20}
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                        Rewards Left
                      </p>
                    </div>
                  </div>

                  {/* Redeem friend code form */}
                  <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/50 p-4 sm:p-5 space-y-3">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Have a friend&apos;s invite code?
                    </h3>
                    {referralSummary?.alreadyRedeemedCode ? (
                      <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>
                          Invite code <span className="font-mono font-bold">{referralSummary.alreadyRedeemedCode}</span> already redeemed — ₹100 was credited to your wallet.
                        </span>
                      </div>
                    ) : (
                      <form onSubmit={handleApplyReferral} className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          data-testid="referral-apply-input"
                          value={inviteInput}
                          onChange={(e) => {
                            const next = e.target.value.toUpperCase();
                            setInviteInput(next);
                            if (next.length >= 6) {
                              void validateInviteCode(next);
                            } else {
                              setInvitePreview(null);
                            }
                          }}
                          placeholder="Enter code (e.g. GL-AARA-12AB)"
                          className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 text-sm font-mono uppercase text-slate-900 dark:text-white placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
                        />
                        <button
                          type="submit"
                          data-testid="referral-apply-btn"
                          disabled={isApplyingCode || inviteInput.trim().length < 4}
                          className="min-h-[46px] rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 px-5 text-sm font-bold text-white transition-colors disabled:opacity-50"
                        >
                          {isApplyingCode ? 'Applying…' : 'Claim ₹100'}
                        </button>
                      </form>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      One friend code per account. Up to 20 rewarded invites per referrer (₹2,000 max wallet bonus). Self-referrals are blocked automatically.
                    </p>
                  </div>

                  {/* Invite history */}
                  {referralSummary && referralSummary.recentInvites.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Recent referral credits
                      </h3>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-[#DCE5DF] dark:border-slate-700 overflow-hidden">
                        {referralSummary.recentInvites.map((inv) => (
                          <div
                            key={inv.id}
                            className="flex items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 text-sm"
                          >
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {inv.refereeFirstName} joined
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {formatShortDate(inv.createdAt)}
                              </p>
                            </div>
                            <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                              +₹{inv.rewardInr}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {/* Search + Ask button */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    data-testid="qna-search-input"
                    value={qnaSearch}
                    onChange={(e) => setQnaSearch(e.target.value)}
                    placeholder="Search fever, BP, dengue, knee pain…"
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pl-10 pr-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
                  />
                </div>
                <button
                  type="button"
                  data-testid="qna-toggle-ask-btn"
                  onClick={() => {
                    if (!currentUser) {
                      onOpenAuth();
                      return;
                    }
                    setShowAskForm((prev) => !prev);
                  }}
                  className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-5 text-sm font-bold text-white transition-colors shrink-0"
                >
                  <Stethoscope className="w-4 h-4" />
                  {showAskForm ? 'Cancel' : 'Ask a Question'}
                </button>
              </div>

              {/* Category filters */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {QNA_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`qna-cat-${cat.id}`}
                    onClick={() => setQnaCategory(cat.id)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors border ${
                      qnaCategory === cat.id
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-transparent'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Ask a Question form */}
              {showAskForm && currentUser && (
                <form
                  onSubmit={handleSubmitQuestion}
                  data-testid="qna-ask-form"
                  className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-[#F4F8F6] dark:bg-slate-800/70 p-4 sm:p-5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                      Topic
                      <select
                        value={askCategory}
                        onChange={(e) => setAskCategory(e.target.value as DoctorQnaCategory)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-900 dark:text-white"
                      >
                        {QNA_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                      Area / City
                      <input
                        type="text"
                        value={askCityTag}
                        onChange={(e) => setAskCityTag(e.target.value)}
                        maxLength={40}
                        placeholder="e.g. Gurgaon Sector 56"
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-900 dark:text-white"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                    Question Headline
                    <input
                      type="text"
                      required
                      minLength={8}
                      maxLength={140}
                      value={askTitle}
                      onChange={(e) => setAskTitle(e.target.value)}
                      placeholder="Short summary (e.g. Safe BP range for 70-year-old parent?)"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                    Details
                    <textarea
                      required
                      minLength={16}
                      maxLength={800}
                      rows={3}
                      value={askQuestion}
                      onChange={(e) => setAskQuestion(e.target.value)}
                      placeholder="Describe symptoms, duration, and age group. Do not share phone numbers or emails."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-3 text-sm font-medium text-slate-900 dark:text-white"
                    />
                  </label>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Educational guidance only. Call 108 for emergencies.
                    </p>
                    <button
                      type="submit"
                      disabled={isSubmittingQuestion}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-5 text-sm font-bold text-white transition-colors disabled:opacity-50 shrink-0"
                    >
                      <Send className="w-4 h-4" />
                      {isSubmittingQuestion ? 'Posting…' : 'Post Question'}
                    </button>
                  </div>
                </form>
              )}

              {/* Q&A List */}
              {qnaLoading ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Loading verified answers…
                </div>
              ) : qnaItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-600 dark:text-slate-300">
                  No questions matched your filter. Try another keyword or ask our clinicians directly.
                </div>
              ) : (
                <div className="space-y-4">
                  {qnaItems.map((item) => {
                    const isHelpful = currentUser ? item.helpfulUserIds.includes(currentUser.id) : false;
                    const canDelete =
                      currentUser &&
                      (currentUser.id === item.authorUserId || currentUser.role === 'admin');
                    const primaryServiceId = item.answers.find((a) => a.recommendedServiceId)
                      ?.recommendedServiceId;

                    return (
                      <article
                        key={item.id}
                        data-testid={`qna-item-${item.id}`}
                        className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/50 p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-emerald-400">
                              {item.pinned && (
                                <span
                                  data-testid={`qna-pinned-${item.id}`}
                                  className="inline-flex items-center gap-1 font-extrabold text-emerald-900 dark:text-emerald-300"
                                >
                                  <Pin className="w-3.5 h-3.5" />
                                  Pinned by Medical Desk ·
                                </span>
                              )}
                              <span>
                                {getCategoryLabel(item.category)}
                                {item.cityTag ? ` · ${item.cityTag}` : ''}
                                {` · ${item.authorDisplayName}`}
                              </span>
                            </p>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                              {item.title}
                            </h3>
                          </div>
                          {canDelete && (
                            <button
                              type="button"
                              aria-label="Delete question"
                              onClick={() => void handleDeleteQuestion(item.id)}
                              className="h-10 w-10 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {item.question}
                        </p>

                        {/* Verified Answers */}
                        {item.answers.length > 0 ? (
                          <div className="space-y-2.5 pt-1">
                            {item.answers.map((ans) => (
                              <div
                                key={ans.id}
                                className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/70 bg-[#F2FBF8] dark:bg-emerald-950/30 p-3.5 space-y-2"
                              >
                                <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-300">
                                  <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-emerald-400 shrink-0" />
                                  <span>{ans.authorName}</span>
                                  <span className="font-normal text-emerald-800/80 dark:text-emerald-200/80">
                                    · {ans.authorTitle}
                                  </span>
                                </div>
                                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                                  {ans.body}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs italic text-slate-500 dark:text-slate-400">
                            Awaiting reply from a verified Grow-Life clinician.
                          </p>
                        )}

                        {/* Actions row */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            data-testid={`qna-helpful-${item.id}`}
                            onClick={() => void handleToggleHelpful(item.id)}
                            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                              isHelpful
                                ? 'border-[#0F766E] bg-emerald-50 dark:bg-emerald-950/50 text-[#0F766E] dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            Helpful{' '}
                            <span className="tabular-nums">({item.helpfulUserIds.length})</span>
                          </button>

                          {primaryServiceId && (
                            <button
                              type="button"
                              data-testid={`qna-book-${item.id}`}
                              onClick={() => {
                                onClose();
                                onBookService(primaryServiceId);
                              }}
                              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-3.5 text-xs font-bold text-white transition-colors"
                            >
                              {SERVICE_CTA_LABELS[primaryServiceId]}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              const firstStaff = item.answers.find((a) => a.staffId)?.staffId;
                              onClose();
                              onOpenVideoConsult(firstStaff);
                            }}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Video className="w-3.5 h-3.5" />
                            Video Call
                          </button>

                          {canAnswerAsClinician && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingToId((prev) => (prev === item.id ? null : item.id));
                                setReplyBody('');
                              }}
                              className="min-h-[40px] ml-auto inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 px-3 text-xs font-bold text-[#0F766E] dark:text-emerald-300"
                            >
                              {replyingToId === item.id ? 'Cancel Reply' : 'Post Clinician Reply'}
                            </button>
                          )}
                        </div>

                        {/* Clinician reply composer */}
                        {canAnswerAsClinician && replyingToId === item.id && (
                          <form
                            onSubmit={(e) => void handleSubmitReply(e, item.id)}
                            className="pt-2 space-y-2.5 border-t border-slate-100 dark:border-slate-700"
                          >
                            <textarea
                              required
                              minLength={16}
                              maxLength={1000}
                              rows={3}
                              value={replyBody}
                              onChange={(e) => setReplyBody(e.target.value)}
                              placeholder="Write clear, reassuring clinical guidance without direct phone numbers or emails."
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <select
                                value={replyServiceId}
                                onChange={(e) =>
                                  setReplyServiceId(e.target.value as ServiceCategoryId)
                                }
                                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
                              >
                                {(Object.keys(SERVICE_CTA_LABELS) as ServiceCategoryId[]).map(
                                  (sid) => (
                                    <option key={sid} value={sid}>
                                      CTA: {SERVICE_CTA_LABELS[sid]}
                                    </option>
                                  ),
                                )}
                              </select>
                              <button
                                type="submit"
                                disabled={isSubmittingReply}
                                className="min-h-[40px] rounded-xl bg-[#0F766E] hover:bg-[#0D625B] px-4 text-xs font-bold text-white disabled:opacity-50"
                              >
                                {isSubmittingReply ? 'Publishing…' : 'Publish Verified Reply'}
                              </button>
                            </div>
                          </form>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </SharedCardExpandMotion>
    </div>
  );
};
