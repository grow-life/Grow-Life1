import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Lock,
  MapPin,
  MessageSquare,
  Navigation,
  Send,
  ShieldCheck,
  Star,
  UserCheck,
  Video,
} from 'lucide-react';
import { MotionCard, MotionSection } from './MotionCard.tsx';
import { ChatThreadSkeleton } from './SkeletonLoaders.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { ChatMessage, StaffMember, UserProfile, VisitRecord } from '../types/grow-life.ts';

interface ChatPanelProps {
  currentUser: UserProfile | null;
  authToken: string | null;
  staffList: StaffMember[];
  visits: VisitRecord[];
  selectedStaffId: string;
  selectedPatientId?: string | null;
  selectedVisitId?: string | null;
  returnTabLabel?: string;
  onBackToPrevious?: () => void;
  onSelectConversation: (opts: {
    staffId: string;
    patientId?: string | null;
    visitId?: string | null;
  }) => void;
  onTrackVisit?: (staffId: string, visit?: VisitRecord) => void;
  onStartVideoConsult?: (staffId: string) => void;
  incomingMessages: ChatMessage[];
  onJoinRoom: (roomId: string) => void;
  onRequireAuth: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatVisitStatus(status: VisitRecord['status']): string {
  if (status === 'en_route') return 'On the way';
  if (status === 'in_progress') return 'In Progress';
  if (status === 'scheduled') return 'Scheduled';
  if (status === 'completed') return 'Completed';
  return 'Cancelled';
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  currentUser,
  authToken,
  staffList,
  visits,
  selectedStaffId,
  selectedPatientId,
  selectedVisitId,
  returnTabLabel = 'Home',
  onBackToPrevious,
  onSelectConversation,
  onTrackVisit,
  onStartVideoConsult,
  incomingMessages,
  onJoinRoom,
  onRequireAuth,
}) => {
  const { t } = useLanguage();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showFullProfile, setShowFullProfile] = useState(true);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const relevantVisits = useMemo(() => {
    if (!currentUser) return [];
    const list =
      currentUser.role === 'admin'
        ? visits
        : visits.filter(
            (v) =>
              v.patientId === currentUser.id ||
              (currentUser.role === 'staff' && Boolean(currentUser.staffId) && v.staffId === currentUser.staffId),
          );
    const priorityScore = (s: VisitRecord['status']) => {
      if (s === 'in_progress') return 0;
      if (s === 'en_route') return 1;
      if (s === 'scheduled') return 2;
      if (s === 'completed') return 3;
      return 4;
    };
    return [...list].sort((a, b) => {
      const diff = priorityScore(a.status) - priorityScore(b.status);
      if (diff !== 0) return diff;
      return new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime();
    });
  }, [visits, currentUser]);

  const activeVisit = useMemo(() => {
    if (selectedVisitId) {
      const exact = relevantVisits.find((v) => v.id === selectedVisitId);
      if (exact) return exact;
    }
    if (selectedPatientId && selectedStaffId) {
      const byPair = relevantVisits.find(
        (v) => v.patientId === selectedPatientId && v.staffId === selectedStaffId,
      );
      if (byPair) return byPair;
    }
    if (selectedStaffId && currentUser) {
      const byStaff = relevantVisits.find(
        (v) =>
          v.staffId === selectedStaffId &&
          (currentUser.role === 'admin' ||
            v.patientId === currentUser.id ||
            (currentUser.role === 'staff' && currentUser.staffId === selectedStaffId)),
      );
      if (byStaff) return byStaff;
    }
    return null;
  }, [relevantVisits, selectedVisitId, selectedPatientId, selectedStaffId, currentUser]);

  const resolvedStaffId = useMemo(() => {
    if (activeVisit) return activeVisit.staffId;
    if (selectedStaffId) return selectedStaffId;
    if (currentUser?.role === 'staff' && currentUser.staffId) {
      return currentUser.staffId;
    }
    return staffList[0]?.id || 'staff-doc-1';
  }, [activeVisit, selectedStaffId, currentUser, staffList]);

  const resolvedPatientId = useMemo(() => {
    if (activeVisit) return activeVisit.patientId;
    if (selectedPatientId) return selectedPatientId;
    if (currentUser?.role === 'staff') {
      const assigned = relevantVisits.find((v) => v.staffId === currentUser.staffId);
      return assigned?.patientId || currentUser.id;
    }
    return currentUser?.id || 'user-patient-1';
  }, [activeVisit, selectedPatientId, currentUser, relevantVisits]);

  const roomId = `${resolvedPatientId}_${resolvedStaffId}`;

  const isClinicianServingAssignedPatient = useMemo(() => {
    if (!currentUser || currentUser.role !== 'staff' || !currentUser.staffId) return false;
    return (
      resolvedStaffId === currentUser.staffId &&
      resolvedPatientId !== currentUser.id
    );
  }, [currentUser, resolvedStaffId, resolvedPatientId]);

  const activeStaff = useMemo(
    () => staffList.find((s) => s.id === resolvedStaffId) || staffList[0] || null,
    [staffList, resolvedStaffId],
  );

  // Unique assigned patients list when signed in as doctor/staff
  const assignedPatients = useMemo(() => {
    if (!currentUser || currentUser.role !== 'staff' || !currentUser.staffId) return [];
    const seen = new Map<string, VisitRecord>();
    for (const v of relevantVisits) {
      if (v.staffId === currentUser.staffId && v.patientId !== currentUser.id && !seen.has(v.patientId)) {
        seen.set(v.patientId, v);
      }
    }
    return Array.from(seen.values());
  }, [relevantVisits, currentUser]);

  useEffect(() => {
    if (!authToken || !currentUser) return;
    onJoinRoom(roomId);
    let cancelled = false;
    setLoading(true);
    setSendError(null);
    fetch(`/api/chat/${encodeURIComponent(roomId)}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data.messages)) {
          setMessages(data.messages);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authToken, currentUser, onJoinRoom, roomId]);

  useEffect(() => {
    const relevant = incomingMessages.filter((m) => m.roomId === roomId);
    if (relevant.length === 0) return;
    setMessages((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const added = relevant.filter((r) => !existingIds.has(r.id));
      return added.length > 0 ? [...prev, ...added] : prev;
    });
  }, [incomingMessages, roomId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessageText = async (textToSend: string) => {
    if (!authToken || !textToSend.trim()) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await fetch(`/api/chat/${encodeURIComponent(roomId)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          text: textToSend.trim(),
          visitId: activeVisit?.id,
          serviceName: activeVisit?.serviceName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message],
        );
        setDraft('');
      } else {
        setSendError(
          data.error || 'Message blocked by Grow-Life Conduct & Respectful Language verification.',
        );
      }
    } catch {
      setSendError('Could not send message. Please check your connection.');
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessageText(draft);
  };

  if (!currentUser || !authToken) {
    return (
      <div className="space-y-4">
        {onBackToPrevious && (
          <div>
            <button
              type="button"
              onClick={onBackToPrevious}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {t.chat.backToPrefix} {returnTabLabel}
            </button>
          </div>
        )}
        <MotionCard
          delayIndex={0}
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center"
        >
          <Lock className="mx-auto w-8 h-8 text-emerald-600 dark:text-emerald-400" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            {t.chat.signInTitle}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            {t.chat.signInBody}
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-5 py-3 text-sm font-semibold text-white hover:from-emerald-500 hover:to-sky-500 min-h-[44px]"
          >
            {t.chat.signInButton}
          </button>
        </MotionCard>
      </div>
    );
  }

  const counterpartName = isClinicianServingAssignedPatient
    ? activeVisit?.patientName || 'Assigned Patient'
    : activeStaff?.name || 'Care Specialist';
  const counterpartUserId = isClinicianServingAssignedPatient
    ? activeVisit?.patientGrowLifeUserId || resolvedPatientId
    : activeStaff?.growLifeUserId || activeStaff?.id;
  const counterpartAvatar = isClinicianServingAssignedPatient ? undefined : activeStaff?.avatarUrl;
  const counterpartSubtitle = isClinicianServingAssignedPatient
    ? `Home Care Patient${activeVisit?.address ? ` · ${activeVisit.address}` : ''}`
    : `${activeStaff?.roleTitle || 'Verified Clinician'}${activeStaff?.qualificationDegree ? ` · ${activeStaff.qualificationDegree}` : ''}`;

  const quickReplies = isClinicianServingAssignedPatient
    ? [
        'On the way — reaching your location shortly',
        'Please keep prior prescriptions ready for review',
        'Sharing post-visit recovery instructions',
      ]
    : [
        'Checking live arrival ETA for my booked visit',
        'Sharing gate code and nearby landmark',
        'Quick question about dosage or prep',
      ];

  return (
    <section className="space-y-4">
      {/* 1-Toggle Back Page Bar */}
      <MotionCard
        delayIndex={0}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5"
      >
        <div className="flex items-center gap-3 min-w-0">
          {onBackToPrevious && (
            <button
              type="button"
              onClick={onBackToPrevious}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/30 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors min-h-[38px] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              {t.chat.backToPrefix} {returnTabLabel}
            </button>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {activeVisit ? `${activeVisit.serviceName} · ${t.nav.chat.label}` : t.chat.completeProfileChat}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {activeVisit
                ? `${activeVisit.id} · ${formatVisitStatus(activeVisit.status)}`
                : t.chat.selectBookedHint}
            </p>
          </div>
        </div>
      </MotionCard>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Sidebar: Booked Services + Contacts */}
        <div className="lg:col-span-4 min-w-0 space-y-4">
          {/* Booked Services Switcher */}
          <MotionCard
            delayIndex={1}
            className="overflow-hidden rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t.chat.bookedServices}</h3>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {relevantVisits.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 px-1 mt-0.5">
              {t.chat.tapBookedHint}
            </p>

            {relevantVisits.length === 0 ? (
              <p className="mt-3 rounded-2xl bg-[#F9FBFA] dark:bg-slate-800/70 px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">
                {t.chat.noBookedServices}
              </p>
            ) : (
              <div className="mt-3 space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
                {relevantVisits.map((visit) => {
                  const isStaffOwnAssignment =
                    currentUser.role === 'staff' &&
                    visit.staffId === currentUser.staffId &&
                    visit.patientId !== currentUser.id;
                  const isAdminCrossThread =
                    currentUser.role === 'admin' && visit.patientId !== currentUser.id;
                  const counterparty = isStaffOwnAssignment
                    ? visit.patientName
                    : isAdminCrossThread
                      ? `${visit.patientName} ↔ ${visit.staffName}`
                      : visit.staffName;
                  const roleLine = isStaffOwnAssignment
                    ? 'Assigned Patient Visit'
                    : isAdminCrossThread
                      ? `Admin Oversight · ${visit.staffRole}`
                      : visit.patientId === currentUser.id && currentUser.role === 'staff'
                        ? `Booked for Self · ${visit.staffRole}`
                        : visit.staffRole;
                  const isSelected = activeVisit?.id === visit.id;

                  return (
                    <button
                      key={visit.id}
                      type="button"
                      onClick={() =>
                        onSelectConversation({
                          staffId: visit.staffId,
                          patientId: visit.patientId,
                          visitId: visit.id,
                        })
                      }
                      className={`w-full rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                        isSelected
                          ? 'border-emerald-600/40 bg-emerald-50/85 dark:border-emerald-600/70 dark:bg-emerald-950/60'
                          : 'border-slate-200 dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-700/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {visit.serviceName}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                          {formatVisitStatus(visit.status)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                        {counterparty}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {roleLine} ·{' '}
                        {new Date(visit.scheduledAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </MotionCard>

          {/* Assigned Patients (for staff) + Verified Care Team */}
          <MotionCard
            delayIndex={2}
            className="rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            {currentUser.role === 'staff' && assignedPatients.length > 0 && (
              <div className="mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1">
                  {t.chat.assignedPatients}
                </h3>
                <div className="mt-2 space-y-1.5">
                  {assignedPatients.map((v) => {
                    const selected =
                      !activeVisit &&
                      resolvedPatientId === v.patientId &&
                      resolvedStaffId === currentUser.staffId;
                    return (
                      <button
                        key={v.patientId}
                        type="button"
                        onClick={() =>
                          onSelectConversation({
                            staffId: currentUser.staffId || v.staffId,
                            patientId: v.patientId,
                            visitId: v.id,
                          })
                        }
                        className={`w-full rounded-2xl px-3 py-2.5 text-left transition-colors ${
                          selected || (activeVisit?.patientId === v.patientId && isClinicianServingAssignedPatient)
                            ? 'bg-sky-50 dark:bg-sky-950/60 border border-sky-300/60 dark:border-sky-700/60'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {v.patientName}
                          </span>
                          <UserCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {v.patientGrowLifeUserId || v.patientId} · {v.serviceName}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <h3 className="text-sm font-bold text-slate-900 dark:text-white px-1">
              {currentUser.role === 'staff' ? t.chat.colleaguesSpecialists : t.chat.yourCareTeam}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 px-1 mt-0.5">
              {t.chat.tapToViewMessage}
            </p>

            <div className="mt-3 space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
              {staffList
                .filter(
                  (s) =>
                    s.verificationStatus === 'verified' &&
                    !(currentUser.role === 'staff' && currentUser.staffId === s.id),
                )
                .map((staff) => {
                  const isSelected =
                    !isClinicianServingAssignedPatient && resolvedStaffId === staff.id && !activeVisit;
                  return (
                    <button
                      key={staff.id}
                      type="button"
                      onClick={() =>
                        onSelectConversation({
                          staffId: staff.id,
                          patientId: currentUser.id,
                          visitId: null,
                        })
                      }
                      className={`w-full rounded-2xl px-3.5 py-2.5 text-left transition-colors ${
                        isSelected || (!isClinicianServingAssignedPatient && activeStaff?.id === staff.id)
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-700/25 dark:border-emerald-700/60'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {staff.name}
                        </span>
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {staff.roleTitle} · ★ {staff.rating.toFixed(1)}
                      </p>
                    </button>
                  );
                })}
            </div>
          </MotionCard>
        </div>

        {/* Right Workspace: Complete Profile Card + Chat Section */}
        <MotionSection
          delayIndex={2}
          className="lg:col-span-8 min-w-0 flex flex-col rounded-3xl border border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden min-h-[600px]"
        >
          {/* Integrated Complete Profile Card inside Chat */}
          <div className="border-b border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/60 p-4 space-y-3 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
              <div className="flex items-start gap-3 min-w-0 flex-1 basis-[230px]">
                {counterpartAvatar ? (
                  <img
                    src={counterpartAvatar}
                    alt={counterpartName}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-2xl object-cover border border-emerald-200 dark:border-emerald-800 shrink-0"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-sm font-bold text-white shrink-0">
                    {getInitials(counterpartName)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white truncate max-w-full">
                      {counterpartName}
                    </h3>
                    <ShieldCheck
                      className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                      aria-label="Verified"
                    />
                    {counterpartUserId && (
                      <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {counterpartUserId}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                    {counterpartSubtitle}
                  </p>
                  {!isClinicianServingAssignedPatient && activeStaff && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {activeStaff.rating.toFixed(1)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeStaff.completedVisits} visits completed</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeStaff.experienceYears} yrs exp</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {activeStaff.presentAvailabilityLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Profile Actions inside Chat */}
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0 max-w-full">
                <button
                  type="button"
                  onClick={() => setShowFullProfile((v) => !v)}
                  aria-expanded={showFullProfile}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[36px]"
                >
                  {showFullProfile ? 'Hide Profile' : 'Complete Profile'}
                  {showFullProfile ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>

                {onTrackVisit && (activeVisit || activeStaff) && (
                  <button
                    type="button"
                    onClick={() => onTrackVisit(resolvedStaffId, activeVisit || undefined)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/60 px-3 py-2 text-xs font-semibold text-sky-900 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60 min-h-[36px]"
                  >
                    <Navigation className="w-3.5 h-3.5 shrink-0" />
                    Track GPS
                  </button>
                )}

                {!isClinicianServingAssignedPatient && onStartVideoConsult && activeStaff && (
                  <button
                    type="button"
                    onClick={() => onStartVideoConsult(activeStaff.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 min-h-[36px]"
                  >
                    <Video className="w-3.5 h-3.5 shrink-0" />
                    Video Call
                  </button>
                )}
              </div>
            </div>

            {/* Expandable Complete Profile: 1. Patient Details -> 2. Booked Visit Summary -> 3. Clinician Profile */}
            {showFullProfile && (
              <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 space-y-3 text-xs">
                {(activeVisit || currentUser.role === 'patient' || currentUser.role === 'admin') && (
                  <div
                    className={`space-y-2 ${
                      activeVisit || (!isClinicianServingAssignedPatient && activeStaff)
                        ? 'border-b border-slate-100 dark:border-slate-700 pb-3'
                        : ''
                    }`}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Patient Details
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-500 dark:text-slate-400 block">
                          Patient Name
                        </span>
                        <span className="mt-0.5 block font-semibold text-slate-900 dark:text-white truncate">
                          {activeVisit?.patientName || currentUser.name}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-500 dark:text-slate-400 block">
                          Patient ID
                        </span>
                        <span className="mt-0.5 block font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums truncate">
                          {activeVisit?.patientGrowLifeUserId ||
                            (isClinicianServingAssignedPatient
                              ? resolvedPatientId
                              : currentUser.growLifeUserId) ||
                            resolvedPatientId}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-500 dark:text-slate-400 block">
                          Visit Address
                        </span>
                        <span className="mt-0.5 flex items-start gap-1 text-slate-700 dark:text-slate-200 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{activeVisit?.address || currentUser.address || 'Address not provided'}</span>
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-500 dark:text-slate-400 block">
                          Symptoms / Care Note
                        </span>
                        <span className="mt-0.5 block text-slate-700 dark:text-slate-200 font-medium">
                          {activeVisit?.symptomsNote || 'Standard care inquiry'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {activeVisit && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 ${
                      !isClinicianServingAssignedPatient && activeStaff
                        ? 'border-b border-slate-100 dark:border-slate-700 pb-3'
                        : ''
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatVisitStatus(activeVisit.status)}
                        </span>{' '}
                        ·{' '}
                        {new Date(activeVisit.scheduledAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · Paid ₹{activeVisit.amountPaidInr}
                        {activeVisit.routeMetrics
                          ? ` · ${activeVisit.routeMetrics.distanceKm} km (${activeVisit.routeMetrics.etaMinutes} min ETA)`
                          : ''}
                      </p>
                      <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <CalendarClock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Booked Service: {activeVisit.serviceName}
                        {activeVisit.nursingCarePlanLabel ? ` (${activeVisit.nursingCarePlanLabel})` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {activeVisit.id}
                    </span>
                  </div>
                )}

                {!isClinicianServingAssignedPatient && activeStaff && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                    <div>
                      <span className="font-semibold text-slate-500 dark:text-slate-400 block">
                        Specializations
                      </span>
                      <span className="mt-0.5 block text-slate-700 dark:text-slate-200 font-medium">
                        {activeStaff.specializations.join(', ')}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500 dark:text-slate-400 block">
                        Registration &amp; Languages
                      </span>
                      <span className="mt-0.5 block text-slate-700 dark:text-slate-200 font-medium">
                        {activeStaff.registrationNumber} ·{' '}
                        {(activeStaff.languagesSpoken || ['English', 'Hindi']).join(', ')}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500 dark:text-slate-400 block">
                        Home Visit &amp; Video Fees
                      </span>
                      <span className="mt-0.5 block text-slate-700 dark:text-slate-200 font-medium tabular-nums">
                        Home ₹{activeStaff.homeVisitFeeInr ?? 599} · Video ₹
                        {activeStaff.videoRatePerMinInr ?? 29}/min
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Chat Feed */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#F9FBFA] dark:bg-slate-950/70"
          >
            {loading ? (
              <ChatThreadSkeleton />
            ) : messages.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-center space-y-1.5">
                <MessageSquare className="mx-auto w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Direct WhatsApp-style care conversation with {counterpartName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tap a quick starter below or type a message. Both sides receive instant calm alerts.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMine =
                  msg.senderId === currentUser.id ||
                  (currentUser.role === 'staff' && msg.senderId === currentUser.staffId);
                return (
                  <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs ${
                        isMine
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-br-sm'
                          : 'border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-bl-sm'
                      }`}
                    >
                      {msg.serviceName && (
                        <p
                          className={`mb-1 text-[10px] font-semibold uppercase tracking-wide ${
                            isMine ? 'text-emerald-100' : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {msg.serviceName}
                        </p>
                      )}
                      <p>{msg.text}</p>
                    </div>
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                      <span>{msg.senderName}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isMine && (
                        <CheckCheck
                          className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400"
                          aria-label="Delivered"
                        />
                      )}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {sendError && (
            <div
              role="alert"
              className="border-t border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-2 text-xs font-medium text-red-800 dark:text-red-200"
            >
              {sendError}
            </div>
          )}

          {/* 1-Tap Quick Reply Starters */}
          <div className="w-full max-w-full border-t border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/60 px-3.5 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {quickReplies.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => void sendMessageText(chip)}
                className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Message Input Bar */}
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 w-full min-w-0 border-t border-[#DCE5DF] dark:border-slate-800 p-3.5 bg-white dark:bg-slate-900"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (sendError) setSendError(null);
              }}
              placeholder={`Message ${counterpartName} about ${activeVisit?.serviceName || 'your care'}…`}
              className="flex-1 min-w-0 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none min-h-[44px]"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Send message"
              className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 min-h-[44px]"
            >
              <Send className="w-4 h-4 shrink-0" />
              Send
            </button>
          </form>
        </MotionSection>
      </div>
    </section>
  );
};
