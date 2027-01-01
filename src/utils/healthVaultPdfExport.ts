import { resolveVisitConsultationSummary } from '../components/ClinicalConsultationSummaryCard.tsx';
import { isCapacitorNativeOrigin } from './apiUrl.ts';
import type {
  DecryptedMedicalRecord,
  EncryptedMedicalRecordMeta,
  HipaaAuditEntry,
  MedicationIntakeLog,
  MedicationPlan,
  UserProfile,
  VisitRecord,
  WellnessGoal,
} from '../types/grow-life.ts';

export interface VaultPdfExportOptions {
  includeVisits: boolean;
  includeCareLogs: boolean;
  includeVaultRecords: boolean;
  includeAccessLog: boolean;
  download?: boolean;
}

export interface VaultPdfReportInput {
  currentUser: UserProfile;
  activeFamilyProfileId: string;
  visits: VisitRecord[];
  medications: MedicationPlan[];
  medicationLogs: MedicationIntakeLog[];
  wellnessGoals: WellnessGoal[];
  records: EncryptedMedicalRecordMeta[];
  decryptedById: Record<string, DecryptedMedicalRecord>;
  auditLogs: HipaaAuditEntry[];
  generatedAt?: Date;
}

export interface VaultPdfReportPayload {
  profileLabel: string;
  profileDetails: string[];
  generatedAtIso: string;
  visits: Array<{
    visit: VisitRecord;
    summary: ReturnType<typeof resolveVisitConsultationSummary>;
  }>;
  medications: MedicationPlan[];
  medicationLogs: MedicationIntakeLog[];
  wellnessGoals: WellnessGoal[];
  records: Array<{
    meta: EncryptedMedicalRecordMeta;
    decrypted: DecryptedMedicalRecord | null;
  }>;
  auditLogs: HipaaAuditEntry[];
}

export interface VaultPdfExportResult {
  fileName: string;
  byteSize: number;
  pageCount: number;
  blob: Blob;
  counts: {
    visits: number;
    medications: number;
    medicationLogs: number;
    wellnessGoals: number;
    records: number;
    auditLogs: number;
  };
}

/**
 * Normalizes punctuation and common symbols so standard PDF Type1 Helvetica
 * renders crisp ASCII text without garbled glyphs.
 */
export function sanitizePdfText(value: string | undefined | null): string {
  if (!value) return '';
  return String(value)
    .replaceAll('₹', 'Rs. ')
    .replaceAll('·', '|')
    .replaceAll('•', '-')
    .replaceAll('—', '--')
    .replaceAll('–', '-')
    .replaceAll('“', '"')
    .replaceAll('”', '"')
    .replaceAll('‘', "'")
    .replaceAll('’', "'")
    .replaceAll('→', '->')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function formatDateTimePdf(iso: string | undefined): string {
  if (!iso) return 'N/A';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return sanitizePdfText(iso);
  return sanitizePdfText(
    parsed.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
  );
}

function formatDatePdf(iso: string | undefined): string {
  if (!iso) return 'N/A';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return sanitizePdfText(iso);
  return sanitizePdfText(
    parsed.toLocaleDateString('en-IN', {
      dateStyle: 'medium',
    }),
  );
}

function formatMealTiming(timing: MedicationPlan['mealTiming']): string {
  switch (timing) {
    case 'before_food':
      return 'Before meal';
    case 'after_food':
      return 'After meal';
    case 'with_food':
      return 'With meal';
    default:
      return 'Anytime';
  }
}

function formatFrequency(freq: MedicationPlan['frequency']): string {
  switch (freq) {
    case 'once_daily':
      return 'Once daily';
    case 'twice_daily':
      return 'Twice daily';
    case 'thrice_daily':
      return 'Thrice daily';
    default:
      return 'As needed';
  }
}

export function buildHealthVaultReportPayload(
  input: VaultPdfReportInput,
): VaultPdfReportPayload {
  const {
    currentUser,
    activeFamilyProfileId,
    visits,
    medications,
    medicationLogs,
    wellnessGoals,
    records,
    decryptedById,
    auditLogs,
    generatedAt = new Date(),
  } = input;

  const activeMember =
    (currentUser.familyMembers || []).find((m) => m.id === activeFamilyProfileId) || null;

  const matchesProfile = <T extends { familyMemberId?: string }>(item: T) => {
    if (activeFamilyProfileId === 'all') return true;
    if (activeFamilyProfileId === 'self') return !item.familyMemberId;
    return item.familyMemberId === activeFamilyProfileId;
  };

  const profileLabel = activeMember
    ? `${activeMember.name} (${activeMember.relationship})`
    : activeFamilyProfileId === 'self'
      ? `${currentUser.name} (Self)`
      : `${currentUser.name} - All Household Profiles`;

  const profileDetails: string[] = [
    `Account Holder: ${sanitizePdfText(currentUser.name)}${
      currentUser.growLifeUserId ? ` (${sanitizePdfText(currentUser.growLifeUserId)})` : ''
    }`,
    `Phone: ${sanitizePdfText(currentUser.phone || 'Not listed')}`,
    `Address: ${sanitizePdfText(currentUser.address || 'Not listed')}`,
  ];

  if (activeMember) {
    const extras: string[] = [`Age: ${activeMember.ageYears} yrs`];
    if (activeMember.bloodGroup) extras.push(`Blood Group: ${activeMember.bloodGroup}`);
    if (activeMember.chronicNotes) extras.push(`Notes: ${activeMember.chronicNotes}`);
    profileDetails.push(`Patient Profile: ${sanitizePdfText(activeMember.name)} | ${sanitizePdfText(extras.join(' | '))}`);
  }

  const filteredVisits = [...visits]
    .filter(matchesProfile)
    .sort(
      (a, b) =>
        new Date(b.scheduledAt || b.createdAt).getTime() -
        new Date(a.scheduledAt || a.createdAt).getTime(),
    )
    .map((visit) => ({
      visit,
      summary: resolveVisitConsultationSummary(visit),
    }));

  const filteredMeds = medications.filter(matchesProfile);
  const filteredMedLogs = [...medicationLogs]
    .filter(matchesProfile)
    .sort((a, b) => new Date(b.takenAt).getTime() - new Date(a.takenAt).getTime());
  const filteredGoals = wellnessGoals.filter(matchesProfile);
  const filteredRecords = [...records]
    .filter(matchesProfile)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((meta) => ({
      meta,
      decrypted: decryptedById[meta.id] || null,
    }));

  const sortedAudit = [...auditLogs].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

  return {
    profileLabel: sanitizePdfText(profileLabel),
    profileDetails,
    generatedAtIso: generatedAt.toISOString(),
    visits: filteredVisits,
    medications: filteredMeds,
    medicationLogs: filteredMedLogs,
    wellnessGoals: filteredGoals,
    records: filteredRecords,
    auditLogs: sortedAudit,
  };
}

export async function exportHealthVaultPdf(
  input: VaultPdfReportInput,
  options: VaultPdfExportOptions,
): Promise<VaultPdfExportResult> {
  const payload = buildHealthVaultReportPayload(input);
  const { jsPDF } = await import('jspdf');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 16;
  let y = 14;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 16;
    }
  };

  const writeWrapped = (
    text: string,
    opts?: {
      x?: number;
      maxWidth?: number;
      fontSize?: number;
      bold?: boolean;
      color?: [number, number, number];
      lineHeight?: number;
    },
  ) => {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    const x = opts?.x ?? marginX;
    const maxWidth = opts?.maxWidth ?? contentWidth - (x - marginX);
    const fontSize = opts?.fontSize ?? 9.5;
    const lineHeight = opts?.lineHeight ?? fontSize * 0.45;
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    if (opts?.color) {
      doc.setTextColor(opts.color[0], opts.color[1], opts.color[2]);
    } else {
      doc.setTextColor(30, 41, 59);
    }
    const lines = doc.splitTextToSize(clean, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 1);
      doc.text(line, x, y);
      y += lineHeight;
    }
  };

  const drawSectionHeader = (title: string, subtitle?: string) => {
    ensureSpace(14);
    y += 2;
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(marginX, y, contentWidth, subtitle ? 11 : 8, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(6, 95, 70);
    doc.text(sanitizePdfText(title), marginX + 3, y + 5.3);
    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(4, 120, 87);
      doc.text(sanitizePdfText(subtitle), marginX + 3, y + 9.2);
    }
    y += subtitle ? 14 : 11;
  };

  // Top Clinical Banner
  doc.setFillColor(4, 120, 87);
  doc.roundedRect(marginX, y, contentWidth, 22, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text('Grow-Life | Health Vault & Clinical Care Report', marginX + 4, y + 8.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(209, 250, 229);
  doc.text(
    sanitizePdfText(`Patient Profile: ${payload.profileLabel}`),
    marginX + 4,
    y + 14.5,
  );
  doc.text(
    sanitizePdfText(`Generated: ${formatDateTimePdf(payload.generatedAtIso)}`),
    marginX + 4,
    y + 19.2,
  );
  y += 27;

  // Patient Details Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(220, 229, 223);
  doc.roundedRect(marginX, y, contentWidth, 5 + payload.profileDetails.length * 4.8, 2, 2, 'FD');
  y += 4.5;
  for (const detail of payload.profileDetails) {
    writeWrapped(detail, { x: marginX + 3, fontSize: 8.8, color: [51, 65, 85], lineHeight: 4.4 });
  }
  y += 4;

  // 1. Medical Visit Summaries & Consultations
  if (options.includeVisits) {
    drawSectionHeader(
      `Medical Visit Summaries & Doctor Consultations (${payload.visits.length})`,
      'Includes visit status, assigned clinician, diagnosis, prescriptions, and follow-up plan',
    );
    if (payload.visits.length === 0) {
      writeWrapped('No medical visits recorded for this profile.', {
        fontSize: 9,
        color: [100, 116, 139],
      });
      y += 2;
    } else {
      for (const { visit, summary } of payload.visits) {
        ensureSpace(22);
        const startY = y;
        doc.setDrawColor(203, 213, 225);
        doc.line(marginX, startY, marginX + contentWidth, startY);
        y += 3.5;

        const statusLabel = sanitizePdfText(visit.status.replace(/_/g, ' ').toUpperCase());
        writeWrapped(
          `${visit.serviceName}${visit.selectedProcedureName ? ` (${visit.selectedProcedureName})` : ''}  [${statusLabel}]`,
          { bold: true, fontSize: 10, color: [15, 23, 42], lineHeight: 4.8 },
        );
        writeWrapped(
          `Clinician: ${visit.staffName} (${visit.staffRole}) | Scheduled: ${formatDateTimePdf(visit.scheduledAt)}${
            visit.familyMemberName ? ` | For: ${visit.familyMemberName}` : ''
          } | Fee: Rs. ${visit.amountPaidInr}`,
          { fontSize: 8.5, color: [71, 85, 105], lineHeight: 4.2 },
        );
        writeWrapped(`Visit Address: ${visit.address}`, {
          fontSize: 8.5,
          color: [71, 85, 105],
          lineHeight: 4.2,
        });

        if (summary) {
          writeWrapped(`Diagnosis: ${summary.diagnosis}`, {
            x: marginX + 2,
            bold: true,
            fontSize: 9,
            color: [6, 95, 70],
            lineHeight: 4.4,
          });
          if (summary.clinicalFindings) {
            writeWrapped(`Clinical Findings: ${summary.clinicalFindings}`, {
              x: marginX + 2,
              fontSize: 8.8,
              color: [51, 65, 85],
              lineHeight: 4.2,
            });
          }
          if (summary.vitalsSnapshot) {
            writeWrapped(`Vitals Snapshot: ${summary.vitalsSnapshot}`, {
              x: marginX + 2,
              fontSize: 8.8,
              color: [15, 118, 110],
              lineHeight: 4.2,
            });
          }
          if (summary.prescriptions.length > 0) {
            writeWrapped('Prescriptions:', {
              x: marginX + 2,
              bold: true,
              fontSize: 8.8,
              color: [30, 41, 59],
              lineHeight: 4.2,
            });
            for (const rx of summary.prescriptions) {
              const rxText = `- ${rx.medication} (${rx.dosage}) - ${rx.frequency}${
                rx.duration ? `, ${rx.duration}` : ''
              }${rx.notes ? ` [${rx.notes}]` : ''}`;
              writeWrapped(rxText, {
                x: marginX + 5,
                fontSize: 8.5,
                color: [51, 65, 85],
                lineHeight: 4.1,
              });
            }
          }
          if (summary.followUpInstructions) {
            writeWrapped(`Follow-Up Instructions: ${summary.followUpInstructions}`, {
              x: marginX + 2,
              fontSize: 8.8,
              color: [51, 65, 85],
              lineHeight: 4.2,
            });
          }
          if (summary.followUpDueAt) {
            writeWrapped(`Recommended Review Date: ${formatDatePdf(summary.followUpDueAt)}`, {
              x: marginX + 2,
              fontSize: 8.5,
              color: [3, 105, 161],
              lineHeight: 4.2,
            });
          }
          if (summary.warningSigns) {
            writeWrapped(`Warning Signs (Seek Urgent Care): ${summary.warningSigns}`, {
              x: marginX + 2,
              fontSize: 8.5,
              color: [180, 83, 9],
              lineHeight: 4.2,
            });
          }
        }
        y += 2.5;
      }
    }
  }

  // 2. Daily Medication Schedule, Intake Care Logs & Wellness Goals
  if (options.includeCareLogs) {
    drawSectionHeader(
      `Medication Plans & Daily Care Logs (${payload.medications.length} plans, ${payload.medicationLogs.length} intake logs)`,
      'Dosage schedules, taken/skipped adherence history, and weekly wellness goals',
    );

    if (payload.medications.length === 0) {
      writeWrapped('No medication plans recorded for this profile.', {
        fontSize: 9,
        color: [100, 116, 139],
      });
    } else {
      writeWrapped('Active & Saved Medication Plans:', {
        bold: true,
        fontSize: 9.5,
        color: [15, 23, 42],
        lineHeight: 4.6,
      });
      for (const med of payload.medications) {
        const line = `- ${med.medicineName} (${med.dosage}) | ${formatFrequency(med.frequency)} | ${formatMealTiming(med.mealTiming)} | Times: ${
          med.reminderTimes.join(', ') || 'As needed'
        } | Status: ${med.active ? 'Active' : 'Paused'}${
          med.prescribedBy ? ` | Prescribed by: ${med.prescribedBy}` : ''
        }`;
        writeWrapped(line, {
          x: marginX + 2,
          fontSize: 8.6,
          color: [51, 65, 85],
          lineHeight: 4.2,
        });
        if (med.instructions) {
          writeWrapped(`Instructions: ${med.instructions}`, {
            x: marginX + 5,
            fontSize: 8.3,
            color: [100, 116, 139],
            lineHeight: 4,
          });
        }
      }
      y += 2;
    }

    if (payload.medicationLogs.length > 0) {
      ensureSpace(12);
      writeWrapped('Recent Medication Intake Logs (Latest First):', {
        bold: true,
        fontSize: 9.5,
        color: [15, 23, 42],
        lineHeight: 4.6,
      });
      for (const log of payload.medicationLogs.slice(0, 40)) {
        const statusText = log.status === 'taken' ? 'TAKEN' : 'SKIPPED';
        const logLine = `- [${statusText}] ${formatDateTimePdf(log.takenAt)} | ${log.medicineName} (${log.dosage})${
          log.scheduledTime ? ` @ ${log.scheduledTime}` : ''
        } | Logged by: ${log.loggedByName}${log.note ? ` | Note: ${log.note}` : ''}`;
        writeWrapped(logLine, {
          x: marginX + 2,
          fontSize: 8.4,
          color: log.status === 'taken' ? [6, 95, 70] : [180, 83, 9],
          lineHeight: 4.1,
        });
      }
      y += 2;
    }

    if (payload.wellnessGoals.length > 0) {
      ensureSpace(12);
      writeWrapped(`Weekly Wellness Goals (${payload.wellnessGoals.length}):`, {
        bold: true,
        fontSize: 9.5,
        color: [15, 23, 42],
        lineHeight: 4.6,
      });
      for (const goal of payload.wellnessGoals) {
        const pct =
          goal.targetValue > 0
            ? Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100))
            : 0;
        writeWrapped(
          `- ${goal.title} [${goal.category}] - ${goal.currentValue}/${goal.targetValue} ${goal.unitLabel} (${pct}%, ${goal.status.replace(/_/g, ' ')}) | ${goal.weekLabel}`,
          {
            x: marginX + 2,
            fontSize: 8.5,
            color: [51, 65, 85],
            lineHeight: 4.1,
          },
        );
      }
      y += 2;
    }
  }

  // 3. Health Vault Records
  if (options.includeVaultRecords) {
    drawSectionHeader(
      `Health Vault Records (${payload.records.length})`,
      'AES-256-GCM records (unlocked entries include clinical notes & vitals)',
    );
    if (payload.records.length === 0) {
      writeWrapped('No encrypted records stored for this profile.', {
        fontSize: 9,
        color: [100, 116, 139],
      });
    } else {
      for (const { meta, decrypted } of payload.records) {
        ensureSpace(14);
        writeWrapped(
          `- ${meta.title} [${meta.recordType}] | ${formatDatePdf(meta.createdAt)} | Clinician: ${meta.clinicianName}${
            meta.familyMemberName ? ` | For: ${meta.familyMemberName}` : ''
          }`,
          { bold: true, fontSize: 9, color: [15, 23, 42], lineHeight: 4.4 },
        );
        if (decrypted) {
          writeWrapped(`Summary: ${decrypted.summary}`, {
            x: marginX + 4,
            fontSize: 8.5,
            color: [51, 65, 85],
            lineHeight: 4.1,
          });
          writeWrapped(`Findings / Diagnosis: ${decrypted.diagnosisOrFindings}`, {
            x: marginX + 4,
            fontSize: 8.5,
            color: [51, 65, 85],
            lineHeight: 4.1,
          });
          if (decrypted.vitals) {
            writeWrapped(`Vitals: ${decrypted.vitals}`, {
              x: marginX + 4,
              fontSize: 8.5,
              color: [6, 95, 70],
              lineHeight: 4.1,
            });
          }
          if (decrypted.medicationsOrProtocol.length > 0) {
            writeWrapped(`Protocol / Medicines: ${decrypted.medicationsOrProtocol.join('; ')}`, {
              x: marginX + 4,
              fontSize: 8.5,
              color: [51, 65, 85],
              lineHeight: 4.1,
            });
          }
        } else {
          writeWrapped(
            `[Encrypted AES-256-GCM | Key: ${meta.keyFingerprint} - Unlock this record in Health Vault to include full clinical notes in PDF]`,
            {
              x: marginX + 4,
              fontSize: 8.2,
              color: [100, 116, 139],
              lineHeight: 4,
            },
          );
        }
        y += 1.5;
      }
    }
  }

  // 4. Record Access History
  if (options.includeAccessLog) {
    drawSectionHeader(
      `HIPAA / DPDP Record Access History (${Math.min(payload.auditLogs.length, 25)})`,
      'Recent vault and clinical record access events',
    );
    if (payload.auditLogs.length === 0) {
      writeWrapped('No access history logged yet.', {
        fontSize: 9,
        color: [100, 116, 139],
      });
    } else {
      for (const entry of payload.auditLogs.slice(0, 25)) {
        writeWrapped(
          `- ${formatDateTimePdf(entry.timestamp)} | ${entry.actorName} (${entry.actorRole}) | ${entry.detail} [${entry.outcome.toUpperCase()}]`,
          {
            x: marginX + 2,
            fontSize: 8.2,
            color: entry.outcome === 'allowed' ? [51, 65, 85] : [185, 28, 28],
            lineHeight: 4,
          },
        );
      }
    }
  }

  // Page numbers & confidentiality footer
  const totalPages = doc.getNumberOfPages();
  for (let pageIdx = 1; pageIdx <= totalPages; pageIdx += 1) {
    doc.setPage(pageIdx);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Grow-Life Doorstep Healthcare | Confidential Patient Copy - Verify critical doses with your treating clinician.',
      marginX,
      pageHeight - 7.5,
    );
    doc.text(
      `Page ${pageIdx} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 7.5,
      { align: 'right' },
    );
  }

  const dateStamp = payload.generatedAtIso.slice(0, 10);
  const slug = (input.activeFamilyProfileId || 'self').replace(/[^a-z0-9_-]/gi, '-').toLowerCase();
  const fileName = `growlife-health-vault-${slug}-${dateStamp}.pdf`;
  const blob = doc.output('blob');

  if (options.download !== false && typeof document !== 'undefined') {
    let handledNatively = false;
    if (
      isCapacitorNativeOrigin() &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof File !== 'undefined'
    ) {
      try {
        const pdfFile = new File([blob], fileName, { type: 'application/pdf' });
        const canShareFiles =
          typeof navigator.canShare !== 'function' || navigator.canShare({ files: [pdfFile] });
        if (canShareFiles) {
          await navigator.share({
            files: [pdfFile],
            title: 'Grow-Life Health Vault Report',
          });
          handledNatively = true;
        }
      } catch {
        // User cancelled share or WebView share unsupported; fall back below
      }
    }

    if (!handledNatively) {
      if (isCapacitorNativeOrigin()) {
        const dataUri = doc.output('datauristring');
        const anchor = document.createElement('a');
        anchor.href = dataUri;
        anchor.download = fileName;
        anchor.rel = 'noopener';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
      } else if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = fileName;
        anchor.rel = 'noopener';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      } else {
        doc.save(fileName);
      }
    }
  }

  return {
    fileName,
    byteSize: blob.size,
    pageCount: totalPages,
    blob,
    counts: {
      visits: options.includeVisits ? payload.visits.length : 0,
      medications: options.includeCareLogs ? payload.medications.length : 0,
      medicationLogs: options.includeCareLogs ? payload.medicationLogs.length : 0,
      wellnessGoals: options.includeCareLogs ? payload.wellnessGoals.length : 0,
      records: options.includeVaultRecords ? payload.records.length : 0,
      auditLogs: options.includeAccessLog ? Math.min(payload.auditLogs.length, 25) : 0,
    },
  };
}
