import React, { useEffect, useMemo, useState } from 'react';
import {
  Ambulance,
  CheckCircle2,
  FileCheck2,
  ImageUp,
  ShieldAlert,
  Star,
  TrendingUp,
  Upload,
  XCircle,
} from 'lucide-react';
import { MotionArticle, MotionSection } from '../MotionCard.tsx';
import {
  AMBULANCE_REQUIRED_DOCUMENT_TYPES,
  STAFF_DOCUMENT_TYPES,
  type StaffDocumentType,
  type StaffMember,
  type UserProfile,
  type VerificationStatus,
} from '../../types/grow-life.ts';

export interface DoctorAnalyticsAndDocsTabProps {
  currentUser: UserProfile | null;
  authToken: string | null;
  staffList: StaffMember[];
  ownStaffProfile?: StaffMember;
  isAdmin: boolean;
  onRefreshStaff: () => Promise<void>;
  onFeedback: (msg: string | null) => void;
}

export const DoctorAnalyticsAndDocsTab: React.FC<DoctorAnalyticsAndDocsTabProps> = ({
  currentUser,
  authToken,
  staffList,
  ownStaffProfile,
  isAdmin,
  onRefreshStaff,
  onFeedback,
}) => {
  const [selectedStaffId, setSelectedStaffId] = useState(
    currentUser?.staffId || staffList[0]?.id || '',
  );
  const [docType, setDocType] = useState<StaffDocumentType>('Police Clearance Certificate');
  const [fileName, setFileName] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [fileSizeKb, setFileSizeKb] = useState(384);
  const [docScanDataUrl, setDocScanDataUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [reviewingDocKey, setReviewingDocKey] = useState<string | null>(null);

  useEffect(() => {
    if (ownStaffProfile?.id) {
      setSelectedStaffId(ownStaffProfile.id);
      if (ownStaffProfile.discipline === 'ambulance') {
        setDocType((prev) =>
          AMBULANCE_REQUIRED_DOCUMENT_TYPES.includes(prev)
            ? prev
            : 'Ambulance Registration & Permit',
        );
        if (ownStaffProfile.registrationNumber) {
          setVehicleNumber((prev) => prev || ownStaffProfile.registrationNumber || '');
        }
      }
    }
  }, [ownStaffProfile?.id, ownStaffProfile?.discipline, ownStaffProfile?.registrationNumber]);

  const activeUploadStaff = useMemo(
    () =>
      staffList.find((s) => s.id === (isAdmin ? selectedStaffId : ownStaffProfile?.id || selectedStaffId)) ||
      ownStaffProfile ||
      null,
    [isAdmin, ownStaffProfile, selectedStaffId, staffList],
  );

  const handleDocScanFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onFeedback(null);
    setFileName(file.name);
    setFileSizeKb(Math.max(12, Math.round(file.size / 1024)));

    if (!file.type.startsWith('image/')) {
      setDocScanDataUrl(null);
      return;
    }

    try {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const maxDim = 920;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setDocScanDataUrl(canvas.toDataURL('image/jpeg', 0.78));
        }
        URL.revokeObjectURL(objectUrl);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        setDocScanDataUrl(null);
      };
      img.src = objectUrl;
    } catch {
      setDocScanDataUrl(null);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !fileName.trim()) return;
    setUploading(true);
    onFeedback(null);
    try {
      const targetStaffId = isAdmin ? selectedStaffId : ownStaffProfile?.id || selectedStaffId;
      const res = await fetch('/api/staff/documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          staffId: targetStaffId,
          type: docType,
          fileName: fileName.trim(),
          fileSizeKb,
          documentNumber: documentNumber.trim() || undefined,
          vehicleNumber: vehicleNumber.trim() || undefined,
          expiryDate: expiryDate || undefined,
          fileDataUrl: docScanDataUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setFileName('');
      setDocumentNumber('');
      setExpiryDate('');
      setDocScanDataUrl(null);
      onFeedback('Document uploaded and sent for Verification Officer safety review.');
      await onRefreshStaff();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Unable to upload document.');
    } finally {
      setUploading(false);
    }
  };

  const handleReviewDocument = async (
    staffId: string,
    docId: string,
    decision: VerificationStatus,
  ) => {
    if (!authToken || (decision !== 'verified' && decision !== 'rejected')) return;
    setReviewingDocKey(`${staffId}:${docId}`);
    onFeedback(null);
    try {
      const res = await fetch(
        `/api/staff/${encodeURIComponent(staffId)}/documents/${encodeURIComponent(docId)}/review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            decision,
            notes:
              decision === 'verified'
                ? 'Verified against RTO / Council & KYC register.'
                : 'Scan unclear or expired — please re-upload valid copy.',
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Document review failed.');
      onFeedback(`Document marked ${decision}.`);
      await onRefreshStaff();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Unable to review document.');
    } finally {
      setReviewingDocKey(null);
    }
  };

  const handleAdminDecision = async (staffId: string, decision: 'verified' | 'rejected') => {
    if (!authToken) return;
    setVerifyingId(staffId);
    onFeedback(null);
    try {
      const res = await fetch(`/api/staff/${encodeURIComponent(staffId)}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          decision,
          notes:
            decision === 'verified'
              ? 'License / RTO permit, ID card, and police check verified.'
              : 'Document scan unclear; please upload a clearer copy.',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification update failed.');
      onFeedback(`Partner status updated to ${decision}.`);
      await onRefreshStaff();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setVerifyingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <MotionSection
        delayIndex={1}
        className="rounded-3xl border border-[#DCE5DF] bg-white p-6 space-y-4 dark:border-slate-700/80 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <TrendingUp className="w-4 h-4" />
              <span>Rating-Driven Patient Flow Engine</span>
            </div>
            <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
              Doctor &amp; Staff Rating Scores vs. Incoming Patient Flow
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            0% commission · Video rates scaled by qualification
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {staffList.map((staff) => (
            <div
              key={`flow-${staff.id}`}
              className="py-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <span>{staff.name}</span>
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    ({staff.qualificationBadge || staff.roleTitle})
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {staff.rating.toFixed(2)} ({staff.ratingCount ?? 20} ratings)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Video: ₹{staff.videoRatePerMinInr ?? 15}/min</span>
                  <span aria-hidden="true">·</span>
                  <span>{staff.completedVisits} visits</span>
                </div>
              </div>

              <div className="flex items-center gap-4 sm:w-64 shrink-0">
                <div className="flex-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {staff.patientFlowTier || 'High Flow'}
                    </span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {staff.patientFlowSharePct ?? 0}% flow
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                      style={{ width: `${Math.min(100, (staff.patientFlowSharePct ?? 0) * 2.5)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </MotionSection>

      {(ownStaffProfile?.discipline === 'ambulance' ||
        activeUploadStaff?.discipline === 'ambulance') && (
        <MotionSection
          delayIndex={2}
          className="rounded-3xl border border-rose-200/90 bg-gradient-to-br from-rose-50/60 via-white to-amber-50/40 p-5 sm:p-6 space-y-4 dark:border-rose-800/50 dark:from-rose-950/25 dark:via-slate-900 dark:to-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-100 dark:border-rose-900/40 pb-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400">
                <Ambulance className="w-4 h-4" />
                <span>Ambulance Fleet &amp; Safety Document Verification</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {activeUploadStaff?.name || 'Ambulance Owner'} · Required Compliance Checklist
              </h3>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
              {
                AMBULANCE_REQUIRED_DOCUMENT_TYPES.filter((reqType) =>
                  (activeUploadStaff?.documents || []).some(
                    (d) => d.type === reqType && d.status === 'verified',
                  ),
                ).length
              }
              /{AMBULANCE_REQUIRED_DOCUMENT_TYPES.length} Verified
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {AMBULANCE_REQUIRED_DOCUMENT_TYPES.map((reqType) => {
              const matchedDoc = (activeUploadStaff?.documents || []).find(
                (d) => d.type === reqType,
              );
              return (
                <div
                  key={reqType}
                  className={`rounded-2xl border p-3.5 space-y-2 transition-colors ${
                    matchedDoc?.status === 'verified'
                      ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                      : matchedDoc?.status === 'pending'
                        ? 'border-amber-200 bg-amber-50/60 dark:border-amber-800/60 dark:bg-amber-950/30'
                        : matchedDoc?.status === 'rejected'
                          ? 'border-rose-300 bg-rose-50/80 dark:border-rose-800/70 dark:bg-rose-950/35'
                          : 'border-[#DCE5DF] bg-white dark:border-slate-700 dark:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {reqType}
                    </span>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        matchedDoc?.status === 'verified'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : matchedDoc?.status === 'pending'
                            ? 'text-amber-700 dark:text-amber-400'
                            : matchedDoc?.status === 'rejected'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {matchedDoc?.status === 'verified'
                        ? 'Verified'
                        : matchedDoc?.status === 'pending'
                          ? 'Under Review'
                          : matchedDoc?.status === 'rejected'
                            ? 'Rejected'
                            : 'Missing'}
                    </span>
                  </div>
                  {matchedDoc ? (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {matchedDoc.documentNumber || matchedDoc.fileName}
                      {matchedDoc.vehicleNumber ? ` · ${matchedDoc.vehicleNumber}` : ''}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDocType(reqType)}
                      className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:underline"
                    >
                      Select to Upload →
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </MotionSection>
      )}

      <form
        onSubmit={handleUploadDoc}
        className="rounded-3xl border border-[#DCE5DF] bg-white p-5 sm:p-6 space-y-4 dark:border-slate-700/80 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {activeUploadStaff?.discipline === 'ambulance'
                ? 'Upload Ambulance Vehicle & EMT Verification Document'
                : 'Upload a Staff Document'}
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Attach PDF or JPEG/PNG photo scan · SHA-256 verified
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Staff / Ambulance Profile
            </span>
            <select
              aria-label="Select partner profile"
              value={isAdmin ? selectedStaffId : ownStaffProfile?.id || selectedStaffId}
              onChange={(e) => {
                if (isAdmin) setSelectedStaffId(e.target.value);
              }}
              disabled={!isAdmin && Boolean(ownStaffProfile)}
              className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none disabled:opacity-80 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {(isAdmin ? staffList : ownStaffProfile ? [ownStaffProfile] : staffList).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Document Category
            </span>
            <select
              aria-label="Document Category"
              value={docType}
              onChange={(e) => setDocType(e.target.value as StaffDocumentType)}
              className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {STAFF_DOCUMENT_TYPES.map((typeOption) => (
                <option key={typeOption} value={typeOption}>
                  {typeOption}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Permit / Policy / License No.
            </span>
            <input
              type="text"
              value={documentNumber}
              onChange={(e) => setDocumentNumber(e.target.value.toUpperCase())}
              placeholder="e.g., KA03-AMB-PERMIT-4410"
              className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Vehicle Reg. Number (if Ambulance)
            </span>
            <input
              type="text"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
              placeholder="e.g., KA-03-G-4410"
              className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Valid Until (Expiry Date)
            </span>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>

          <div className="block">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              File Name or Photo / PDF Scan
            </span>
            <div className="mt-1 flex gap-2 min-w-0">
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="ambulance_rc_permit.pdf"
                className="flex-1 min-w-0 rounded-xl border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                required
              />
              <label className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#DCE5DF] bg-[#F9FBFA] px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 shrink-0 min-h-[42px]">
                <ImageUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Scan</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.pdf"
                  onChange={(e) => void handleDocScanFileChange(e)}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                disabled={uploading}
                className="shrink-0 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-2.5 text-xs font-semibold text-white hover:brightness-105 whitespace-nowrap min-h-[42px]"
              >
                {uploading ? 'Saving…' : 'Upload'}
              </button>
            </div>
          </div>
        </div>

        {docScanDataUrl && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/30">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={docScanDataUrl}
                alt="Document scan preview"
                className="h-12 w-16 rounded-lg object-cover border border-emerald-300 dark:border-emerald-700 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-100 truncate">
                  Photo Scan Attached: {fileName}
                </p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  Ready to submit to Verification Officer
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDocScanDataUrl(null)}
              className="text-xs font-semibold text-rose-700 dark:text-rose-400 hover:underline shrink-0"
            >
              Remove
            </button>
          </div>
        )}
      </form>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {staffList.map((staff, idx) => (
          <MotionArticle
            key={staff.id}
            delayIndex={Math.min(idx + 2, 6)}
            className="rounded-3xl border border-[#DCE5DF] bg-white p-5 sm:p-6 space-y-4 dark:border-slate-700/80 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="h-12 w-12 rounded-2xl overflow-hidden border border-emerald-200 bg-emerald-100 shrink-0 flex items-center justify-center dark:border-emerald-700/60 dark:bg-emerald-950">
                  {staff.avatarUrl ? (
                    <img
                      src={staff.avatarUrl}
                      alt={staff.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      {staff.name.slice(0, 2)}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {staff.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {staff.qualificationDegree || staff.roleTitle} · Reg {staff.registrationNumber} ·{' '}
                    {staff.experienceYears} yrs
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                    {staff.specializations?.join(' · ')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold shrink-0">
                {staff.verificationStatus === 'verified' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    Verified
                  </span>
                ) : staff.verificationStatus === 'pending' ? (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <ShieldAlert className="w-4 h-4" />
                    Under Review
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                    <XCircle className="w-4 h-4" />
                    Not Approved
                  </span>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {staff.discipline === 'ambulance'
                  ? 'Ambulance Vehicle, Permit & EMT Documents'
                  : 'Background & License Documents'}
              </p>
              {staff.documents && staff.documents.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {staff.documents.map((docItem) => {
                    const docBusy = reviewingDocKey === `${staff.id}:${docItem.id}`;
                    return (
                      <div key={docItem.id} className="py-2.5 space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            {docItem.fileDataUrl && (
                              <img
                                src={docItem.fileDataUrl}
                                alt={docItem.type}
                                className="h-10 w-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span className="truncate">{docItem.type}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {docItem.fileName}
                                {docItem.documentNumber ? ` · No. ${docItem.documentNumber}` : ''}
                                {docItem.vehicleNumber ? ` · ${docItem.vehicleNumber}` : ''}
                                {docItem.expiryDate ? ` · Exp ${docItem.expiryDate}` : ''}
                              </div>
                              {docItem.reviewerNotes && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {docItem.reviewerNotes}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[11px] font-semibold shrink-0 ${
                                docItem.status === 'verified'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : docItem.status === 'pending'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {docItem.status === 'verified'
                                ? 'Approved'
                                : docItem.status === 'pending'
                                  ? 'Waiting'
                                  : 'Rejected'}
                            </span>
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  disabled={docBusy}
                                  onClick={() =>
                                    void handleReviewDocument(staff.id, docItem.id, 'verified')
                                  }
                                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                                >
                                  Verify Doc
                                </button>
                                <button
                                  type="button"
                                  disabled={docBusy}
                                  onClick={() =>
                                    void handleReviewDocument(staff.id, docItem.id, 'rejected')
                                  }
                                  className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-700/60 dark:bg-rose-950/50 dark:text-rose-300"
                                >
                                  Reject Doc
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {staff.verificationStatus === 'verified'
                    ? 'Medical license, Photo ID, and Police Clearance verified on file.'
                    : 'Waiting for documents.'}
                </p>
              )}
            </div>

            {isAdmin && (
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={verifyingId === staff.id}
                  onClick={() => void handleAdminDecision(staff.id, 'verified')}
                  className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 min-h-[40px]"
                >
                  Approve Staff
                </button>
                <button
                  type="button"
                  disabled={verifyingId === staff.id}
                  onClick={() => void handleAdminDecision(staff.id, 'rejected')}
                  className="flex-1 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200 disabled:opacity-50 min-h-[40px]"
                >
                  Reject
                </button>
              </div>
            )}
          </MotionArticle>
        ))}
      </div>
    </div>
  );
};
