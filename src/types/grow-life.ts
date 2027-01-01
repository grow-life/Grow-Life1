export type UserRole = 'patient' | 'staff' | 'admin';

export type ServiceCategoryId =
  | 'doctor-visit'
  | 'dental-health'
  | 'nursing-care'
  | 'physiotherapy'
  | 'lab-test'
  | 'panchakarma'
  | 'psychology-therapy'
  | 'ambulance-service';

export type NursingCareDuration = 'one-time' | 'full-care-12h' | 'full-care-24h';

export interface NursingCarePlanOption {
  id: NursingCareDuration;
  label: string;
  shortLabel: string;
  durationHoursLabel: string;
  durationHours: number;
  priceInr: number;
  summary: string;
}

export type TherapyPackageDays = 1 | 5 | 10;

export interface TherapyPackageSession {
  sessionNumber: number;
  dayLabel: string;
  scheduledDateLabel: string;
  status: 'pending' | 'completed';
  completedAt: string | null;
  completedByName?: string;
  patientAcknowledgedAt?: string | null;
  clinicianNotes?: string;
}

export interface TherapyPackageTracker {
  packageDays: 5 | 10;
  packageLabel: string;
  totalSessions: number;
  completedSessions: number;
  bundleDiscountPct: number;
  perSessionPriceInr: number;
  bundleSavingsInr: number;
  sessions: TherapyPackageSession[];
  updatedAt: string;
}

export type VerificationStatus = 'verified' | 'pending' | 'rejected';

export type VisitStatus =
  | 'scheduled'
  | 'en_route'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface SubscriptionInfo {
  planName: string;
  monthlyFeeInr: number;
  status: 'active' | 'inactive';
  renewsAt: string | null;
  lastOrderId: string | null;
  lastPaymentId: string | null;
}

export type WalletTransactionCategory =
  | 'service_debit_patient'
  | 'service_debit_staff'
  | 'wallet_topup'
  | 'monthly_recharge'
  | 'starter_credit'
  | 'staff_payout_settled'
  | 'visit_refund'
  | 'staff_fee_reversal'
  | 'video_consult_debit'
  | 'video_consult_payout'
  | 'family_sponsorship'
  | 'referral_reward';

export interface WalletTransaction {
  id: string;
  userId?: string;
  staffId?: string;
  actorName: string;
  actorRole: UserRole;
  type: 'debit' | 'credit';
  amountInr: number;
  category: WalletTransactionCategory;
  description: string;
  visitId?: string;
  createdAt: string;
}

export type SettlementStatus = 'escrow_held' | 'settled' | 'refunded';

export interface VisitSettlement {
  grossVisitInr: number;
  gatewayFeeInr: number;
  platformCommissionInr: number;
  patientWalletFeeInr: number;
  staffWalletFeeInr: number;
  platformNetProfitInr: number;
  staffNetPayoutInr: number;
  settlementStatus: SettlementStatus;
  settledAt: string | null;
  dailyDisbursedAt?: string | null;
}

export interface DailyStaffPayoutRow {
  staffId: string;
  staffName: string;
  roleTitle: string;
  registrationNumber: string;
  completedPendingCount: number;
  escrowInProgressCount: number;
  grossEarningsInr: number;
  platformCommissionInr: number;
  staffFeeDeductedInr: number;
  netPayableToStaffInr: number;
  staffWalletBalanceInr: number;
  payoutStatus: 'ready' | 'escrow_only' | 'disbursed';
}

export interface DailySettlementBatch {
  batchDate: string;
  nextAutoRunAt: string;
  lastRunAt: string | null;
  autoBatchEnabled: boolean;
  totalPlatformWalletBalanceInr: number;
  patientWalletsTotalInr: number;
  staffWalletsTotalInr: number;
  adminWalletsTotalInr: number;
  pendingStaffPayoutsTotalInr: number;
  totalStaffFeeDeductedInr: number;
  disbursedTodayTotalInr: number;
  staffRows: DailyStaffPayoutRow[];
}

export interface DailyPerformancePoint {
  date: string;
  label: string;
  completedVisits: number;
  platformFeesInr: number;
  dualWalletFeesInr: number;
  monthlyRechargesInr: number;
}

export interface SettlementSummary {
  totalGrossInr: number;
  escrowHeldInr: number;
  settledToStaffInr: number;
  refundedInr: number;
  platformCommissionInr: number;
  dualWalletFeesInr: number;
  monthlyRechargeRevenueInr: number;
  gatewayFeesInr: number;
  netPlatformProfitInr: number;
  activeSubscribersCount: number;
}

export type ClinicianDiscipline =
  | 'allopathic'
  | 'pediatrician'
  | 'gynecology'
  | 'ayurveda'
  | 'homeopathy'
  | 'dental'
  | 'nursing'
  | 'physiotherapy'
  | 'panchakarma'
  | 'lab-diagnostics'
  | 'psychology'
  | 'ambulance';

export type QualificationLevel = 'graduate' | 'postgraduate' | 'allied';

export type DetailedFacilityCategory =
  | 'blood-tests'
  | 'nursing-care'
  | 'panchakarma-wellness'
  | 'panchakarma-special'
  | 'physiotherapy-types'
  | 'psychology-therapies';

export interface DetailedFacilityItem {
  id: string;
  category: DetailedFacilityCategory;
  serviceId: ServiceCategoryId;
  name: string;
  subtitle: string;
  description: string;
  priceInr: number;
  durationMinutes: number;
  doctorRecommended?: boolean;
  recommendedDiscipline?: ClinicianDiscipline;
  highlights: string[];
  packageTag?: string;
  parameterCount?: number;
  sampleOrPrep?: string;
  turnaroundOrCourse?: string;
  biomarkersOrScope?: string[];
  wellnessBenefits?: string[];
  doshaOrFocus?: string;
  idealFor?: string;
}

export interface CareFacilityAddon {
  id: string;
  label: string;
  description: string;
  priceInr: number;
  includedServiceIds?: ServiceCategoryId[];
  available?: boolean;
}

export type FulfillmentStatus =
  | 'on_time'
  | 'delayed'
  | 'backup_assigned'
  | 'delivered'
  | 'failed_provider_no_show'
  | 'cancelled_justified'
  | 'cancelled_unjustified';

export type WalletFeeState =
  | 'held_until_delivered'
  | 'debited_on_delivery'
  | 'waived_provider_failure'
  | 'refunded';

export type RefundStage = 'initiated' | 'escrow_released' | 'credited_to_wallet';

export interface RefundTrackingInfo {
  refundId: string;
  stage: RefundStage;
  visitAmountRefundedInr: number;
  walletFeeProtectedOrRefundedInr: number;
  penaltyDeductedInr: number;
  penaltyPercent?: number;
  netRefundedInr: number;
  walletNeverDebitedReason?: string;
  reasonSummary: string;
  utrReference: string;
  initiatedAt: string;
  creditedAt: string;
}

export interface CancellationDetails {
  cancelledByRole: UserRole;
  reasonCode:
    | 'provider_no_show'
    | 'provider_delayed_over_30m'
    | 'clinician_cancelled'
    | 'medical_emergency_108'
    | 'rescheduled_early'
    | 'symptoms_resolved'
    | 'incorrect_booking_details'
    | 'random_reason'
    | 'last_minute_unjustified'
    | 'patient_unavailable_on_arrival';
  reasonLabel: string;
  justification: 'justified' | 'provider_failure' | 'unjustified_patient';
  strictActionTaken: string;
  penaltyInr: number;
  penaltyPercent?: number;
  cancelledAt: string;
}

export interface ConsentPreferences {
  clinicalTreatmentConsent: boolean;
  telehealthConsent: boolean;
  healthVaultEncryptionConsent: boolean;
  gpsTrackingConsent: boolean;
  smsDelayAlertsConsent: boolean;
  updatedAt: string;
}

export type ConsentKey = keyof Omit<ConsentPreferences, 'updatedAt'>;

export interface SupportMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole | 'support_coordinator';
  text: string;
  createdAt: string;
}

export type SupportTicketCategory =
  | 'delay_alert'
  | 'backup_request'
  | 'refund_dispute'
  | 'cancellation_appeal'
  | 'conduct_language'
  | 'general_care';

export type SupportTicketStatus = 'assigned_to_human' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  visitId?: string;
  category: SupportTicketCategory;
  subject: string;
  status: SupportTicketStatus;
  assignedHumanAgentName: string;
  assignedHumanAgentRole: string;
  directHelplinePhone: string;
  callbackRequested: boolean;
  messages: SupportMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface PolicyConsentRecord {
  version: string;
  acceptedAt: string;
  role: UserRole;
  zeroNegligenceAck: boolean;
}

export type FamilyRelationship = 'parent' | 'child' | 'spouse' | 'elder_relative';

export interface FamilyMemberProfile {
  id: string;
  name: string;
  relationship: FamilyRelationship;
  ageYears: number;
  bloodGroup?: string;
  chronicNotes?: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  growLifeUserId?: string;
  phone: string;
  name: string;
  role: UserRole;
  address: string;
  coords: { lat: number; lng: number };
  staffId?: string;
  specialty?: ServiceCategoryId;
  registrationNumber?: string;
  avatarUrl?: string;
  avatarUpdatedAt?: string;
  favoriteStaffIds?: string[];
  favoritePatientIds?: string[];
  familyMembers?: FamilyMemberProfile[];
  policyConsent?: PolicyConsentRecord;
  consentPreferences?: ConsentPreferences;
  preferredLanguage?: string;
  conductVerifiedAt?: string;
  conductStrikes?: number;
  walletBalanceInr: number;
  walletSafetyPin?: string;
  walletLocked?: boolean;
  referralCode?: string;
  referredByCode?: string;
  adminPermissions?: AdminPermissionKey[];
  adminAccessPreset?: AdminAccessPresetId;
  adminAccessGrantedBy?: string;
  adminAccessUpdatedAt?: string;
  staffRestrictions?: StaffRestrictionKey[];
  subscription: SubscriptionInfo;
}

export interface ServiceOffering {
  id: ServiceCategoryId;
  name: string;
  shortName: string;
  tagline: string;
  durationMinutes: number;
  standardPriceInr: number;
  memberPriceInr: number;
  imageUrl: string;
  includes: string[];
  nursingPlanOptions?: NursingCarePlanOption[];
  available?: boolean;
}

export const STAFF_DOCUMENT_TYPES = [
  'Medical Registration (NMC)',
  'Dental Council Registration (DCI)',
  'Nursing Council License',
  'Physiotherapy Degree (BPT/MPT)',
  'Ayurveda BAMS Registration',
  'NABL Phlebotomy Certificate',
  'Psychology Council License (RCI)',
  'Ambulance Registration & Permit',
  'Vehicle Insurance & Fitness Certificate',
  'Driver Commercial License & EMT Cert',
  'Medical Oxygen & Equipment Checklist',
  'Government Photo ID (Aadhaar)',
  'Police Clearance Certificate',
] as const;

export type StaffDocumentType = (typeof STAFF_DOCUMENT_TYPES)[number];

export const AMBULANCE_REQUIRED_DOCUMENT_TYPES: StaffDocumentType[] = [
  'Ambulance Registration & Permit',
  'Vehicle Insurance & Fitness Certificate',
  'Driver Commercial License & EMT Cert',
  'Medical Oxygen & Equipment Checklist',
  'Government Photo ID (Aadhaar)',
  'Police Clearance Certificate',
];

export interface StaffDocument {
  id: string;
  type: StaffDocumentType;
  fileName: string;
  fileSizeKb: number;
  checksumSha256: string;
  uploadedAt: string;
  status: VerificationStatus;
  documentNumber?: string;
  vehicleNumber?: string;
  expiryDate?: string;
  fileDataUrl?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  reviewerNotes?: string;
}

export interface StaffLocation {
  lat: number;
  lng: number;
  headingDeg: number;
  speedKmh: number;
  etaMinutes: number;
  statusLabel: string;
  updatedAt: string;
}

export type ClinicianDutyStatus = 'on_duty' | 'on_break' | 'offline';

export interface ClinicianDutySlot {
  id: string;
  label: string;
  startHm: string;
  endHm: string;
  enabled: boolean;
}

export interface StaffMember {
  id: string;
  growLifeUserId?: string;
  name: string;
  roleTitle: string;
  discipline: ClinicianDiscipline;
  qualificationLevel?: QualificationLevel;
  isDoctor?: boolean;
  qualificationDegree: string;
  qualificationBadge?: string;
  specializations: string[];
  languagesSpoken?: string[];
  conductVerified?: boolean;
  conductStrikes?: number;
  dutyStatus?: ClinicianDutyStatus;
  dutyNote?: string;
  dutyUpdatedAt?: string;
  availableSlots?: ClinicianDutySlot[];
  presentAvailabilityLabel: string;
  avatarUrl?: string;
  homeVisitFeeInr?: number;
  videoRatePerMinInr?: number;
  serviceIds: ServiceCategoryId[];
  registrationNumber: string;
  experienceYears: number;
  rating: number;
  ratingCount?: number;
  completedVisits: number;
  patientFlowSharePct?: number;
  patientFlowTier?: 'Priority Flow' | 'High Flow' | 'Standard Flow' | 'Quality Review';
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  walletBalanceInr?: number;
  settledPayoutsInr?: number;
  currentLocation: StaffLocation;
  documents?: StaffDocument[];
}

export interface VisitFeedback {
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
  submittedAt: string;
}

export type TrafficCondition = 'Light' | 'Moderate' | 'Heavy';

export interface VisitRouteMetrics {
  distanceKm: number;
  etaMinutes: number;
  trafficCondition: TrafficCondition;
  trafficDelayMinutes: number;
  fareInr: number;
  staffNetPayoutInr: number;
  advisory: string;
  updatedAt: string;
}

export interface VisitReassignmentEntry {
  fromStaffId: string;
  fromStaffName: string;
  toStaffId: string;
  toStaffName: string;
  reason: string;
  at: string;
}

export interface TreatmentConsentRecord {
  consentId: string;
  title: string;
  summary: string;
  patientCopyTitle: string;
  staffCopyTitle: string;
  signedByPatientAt: string | null;
  signedByStaffAt: string | null;
  zeroNegligenceAttestedByPatientAt?: string | null;
  zeroNegligenceAttestedByStaffAt?: string | null;
  noPhotoRequired?: boolean;
  patientCopyPhotoUrl: string | null;
  staffCopyPhotoUrl: string | null;
  patientPhotoUploadedAt: string | null;
  staffPhotoUploadedAt: string | null;
  qrExchangedAt?: string | null;
  qrVerifiedByPatientAt?: string | null;
  qrVerifiedByStaffAt?: string | null;
  qrExchangeCode?: string | null;
  confirmedForPayoutAt: string | null;
  payoutReleasedToStaffInr: number;
}

export interface VisitPrescriptionItem {
  medication: string;
  dosage: string;
  frequency: string;
  duration: string;
  notes?: string;
}

export interface ClinicalConsultationSummary {
  diagnosis: string;
  clinicalFindings?: string;
  vitalsSnapshot?: string;
  prescriptions: VisitPrescriptionItem[];
  followUpInstructions: string;
  followUpDueAt?: string;
  warningSigns?: string;
  recordedByName: string;
  recordedByRole?: string;
  recordedAt: string;
}

export interface VisitRecord {
  id: string;
  patientId: string;
  patientGrowLifeUserId?: string;
  patientName: string;
  familyMemberId?: string;
  familyMemberName?: string;
  familyRelationship?: FamilyRelationship;
  serviceId: ServiceCategoryId;
  serviceName: string;
  staffId: string;
  staffGrowLifeUserId?: string;
  staffName: string;
  staffRole: string;
  scheduledAt: string;
  selectedSlotId?: string;
  selectedSlotLabel?: string;
  address: string;
  patientCoords: { lat: number; lng: number };
  status: VisitStatus;
  dispatchDecision?: 'pending' | 'accepted' | 'reassigned';
  acceptedAt?: string | null;
  rejectedByStaffIds?: string[];
  reassignmentHistory?: VisitReassignmentEntry[];
  routeMetrics?: VisitRouteMetrics;
  treatmentConsent?: TreatmentConsentRecord;
  fulfillmentStatus?: FulfillmentStatus;
  delayMinutes?: number;
  delayReason?: string;
  delayAlertSentAt?: string;
  originalStaffId?: string;
  originalStaffName?: string;
  backupStaffId?: string;
  backupStaffName?: string;
  backupAssignedAt?: string;
  walletFeeState?: WalletFeeState;
  amountPaidInr: number;
  nursingCarePlan?: NursingCareDuration;
  nursingCarePlanLabel?: string;
  nursingCareHours?: number;
  therapyPackage?: TherapyPackageTracker;
  selectedProcedureId?: string;
  selectedProcedureName?: string;
  selectedProcedurePriceInr?: number;
  selectedFacilities?: string[];
  facilitiesFeeInr?: number;
  patientDebitInr?: number;
  staffDebitInr?: number;
  settlement?: VisitSettlement;
  cancellationInfo?: CancellationDetails;
  refundTracking?: RefundTrackingInfo;
  memberDiscountApplied: boolean;
  paymentId: string;
  paymentMethod: string;
  symptomsNote: string;
  clinicalSummary?: string;
  medicationsDispensed?: string[];
  consultationSummary?: ClinicalConsultationSummary;
  preVisitVitals?: PreVisitVitalsIntake;
  feedback?: VisitFeedback;
  reminderSent: boolean;
  createdAt: string;
}

export interface PreVisitVitalsIntake {
  temperatureF?: string;
  bloodPressure?: string;
  spo2Pct?: number;
  heartRateBpm?: number;
  symptomTags?: string[];
  notes?: string;
  prescriptionPhotoDataUrl?: string;
  prescriptionPhotoName?: string;
  submittedAt: string;
}

export type SocialTopicTag =
  | 'Fitness & Mobility'
  | 'Healing & Recovery'
  | 'Medical Education'
  | 'Nutrition & Wellness'
  | 'Ayurveda & Mind'
  | 'Patient Story';

export interface SocialPostComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  text: string;
  createdAt: string;
}

export interface SocialFeedPost {
  id: string;
  authorId: string;
  authorAccountKey?: string;
  authorName: string;
  authorRole: UserRole;
  authorTitle: string;
  authorAvatarUrl?: string;
  staffId?: string;
  verifiedClinician?: boolean;
  postType: 'photo_post' | 'educational_video' | 'fitness_healing_reel';
  topic: SocialTopicTag;
  locationLabel?: string;
  title: string;
  caption: string;
  clinicalTip?: string;
  recoveryOutcome?: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  hlsUrl?: string;
  videoAssetId?: string;
  videoStorageProvider?: VideoStorageProvider;
  videoSizeBytes?: number;
  durationSec?: number;
  tags: string[];
  likesCount: number;
  sharesCount?: number;
  likedByUserIds: string[];
  bookmarkedByUserIds: string[];
  comments: SocialPostComment[];
  createdAt: string;
}

export interface ReviewReelItem {
  id: string;
  visitId?: string;
  patientId: string;
  patientName: string;
  staffId: string;
  staffName: string;
  staffRole: string;
  serviceName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  caption: string;
  recoveryOutcome?: string;
  durationSec: number;
  coverImageUrl: string;
  videoUrl?: string;
  hlsUrl?: string;
  videoAssetId?: string;
  videoStorageProvider?: VideoStorageProvider;
  videoSizeBytes?: number;
  mediaType?: 'image' | 'video';
  contentType?: 'patient_review' | 'educational_video' | 'fitness_reel';
  topicTag?: SocialTopicTag;
  clinicalKeyTakeaway?: string;
  authorId?: string;
  authorAccountKey?: string;
  authorName?: string;
  authorRole?: UserRole;
  authorAvatarUrl?: string;
  likesCount: number;
  sharesCount?: number;
  likedByUserIds: string[];
  bookmarkedByUserIds?: string[];
  comments?: SocialPostComment[];
  createdAt: string;
}

export type VideoStorageProvider =
  | 'cloudflare_stream'
  | 's3_r2_cdn'
  | 'origin_range_stream';

export interface VideoMediaAssetRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  fileName: string;
  mimeType: 'video/mp4' | 'video/webm' | 'video/quicktime';
  sizeBytes: number;
  durationSec?: number;
  provider: VideoStorageProvider;
  storageKey?: string;
  externalUid?: string;
  streamUrl: string;
  hlsUrl?: string;
  posterUrl?: string;
  checksumSha256?: string;
  status: 'uploading' | 'ready' | 'attached';
  createdAt: string;
}

export interface VideoCdnStatusPayload {
  provider: VideoStorageProvider;
  providerLabel: string;
  cdnConfigured: boolean;
  cdnBaseUrl: string | null;
  maxUploadMb: number;
  chunkSizeBytes: number;
  supportsByteRangeStreaming: boolean;
  supportsAdaptiveHls: boolean;
}

export interface CommunityFollowEdge {
  followerKey: string;
  targetKey: string;
  createdAt: string;
}

export interface CommunityProfileSummary {
  accountKey: string;
  userId?: string;
  staffId?: string;
  name: string;
  handle: string;
  role: UserRole;
  title: string;
  bio: string;
  avatarUrl?: string;
  verifiedClinician: boolean;
  specialty?: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  reelsCount: number;
  isFollowing: boolean;
  followsYou: boolean;
}

export interface UserIdLookupResult {
  kind: 'staff' | 'patient';
  growLifeUserId: string;
  priorVisitCount: number;
  lastVisitAt?: string | null;
  isFavorite: boolean;
  staff?: StaffMember;
  patient?: {
    id: string;
    name: string;
    growLifeUserId: string;
    address?: string;
  };
}

export interface VideoConsultMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt: string;
}

export interface VideoConsultSession {
  id: string;
  patientId: string;
  patientName: string;
  staffId: string;
  staffName: string;
  qualificationBadge: string;
  ratePerMinInr: number;
  status: 'active' | 'completed';
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number;
  totalChargeInr: number;
  rating?: 1 | 2 | 3 | 4 | 5;
  reviewComment?: string;
  messages?: VideoConsultMessage[];
  blockedShareAttempts?: number;
}

export interface EncryptedMedicalRecordMeta {
  id: string;
  patientId: string;
  familyMemberId?: string;
  familyMemberName?: string;
  familyRelationship?: FamilyRelationship;
  recordType: 'Prescription' | 'Lab Report' | 'Physio Assessment' | 'Panchakarma Plan' | 'Vitals Log';
  title: string;
  clinicianName: string;
  createdAt: string;
  algorithm: 'aes-256-gcm';
  ivHex: string;
  authTagHex: string;
  keyFingerprint: string;
  ciphertextPreview: string;
}

export interface DecryptedMedicalRecord extends EncryptedMedicalRecordMeta {
  summary: string;
  diagnosisOrFindings: string;
  medicationsOrProtocol: string[];
  vitals?: string;
}

export type MedicationFrequency = 'once_daily' | 'twice_daily' | 'thrice_daily' | 'as_needed';

export type MedicationMealTiming = 'before_food' | 'after_food' | 'with_food' | 'anytime';

export type MedicationIntakeStatus = 'taken' | 'skipped';

export interface MedicationPlan {
  id: string;
  patientId: string;
  patientName: string;
  familyMemberId?: string;
  familyMemberName?: string;
  familyRelationship?: FamilyRelationship;
  medicineName: string;
  dosage: string;
  frequency: MedicationFrequency;
  mealTiming: MedicationMealTiming;
  reminderTimes: string[];
  pushEnabled: boolean;
  prescribedBy?: string;
  instructions?: string;
  packagingPhotoUrl?: string;
  packagingPhotoUpdatedAt?: string;
  active: boolean;
  lastNotifiedSlotKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicationIntakeLog {
  id: string;
  medicationId: string;
  patientId: string;
  familyMemberId?: string;
  familyMemberName?: string;
  familyRelationship?: FamilyRelationship;
  medicineName: string;
  dosage: string;
  scheduledTime?: string;
  status: MedicationIntakeStatus;
  takenAt: string;
  note?: string;
  loggedByName: string;
}

export type WellnessGoalCategory =
  | 'movement'
  | 'hydration'
  | 'sleep'
  | 'nutrition'
  | 'mindfulness'
  | 'vitals';

export type WellnessGoalStatus = 'not_started' | 'on_track' | 'at_risk' | 'completed';

export interface WellnessGoalProgressLog {
  id: string;
  delta: number;
  newValue: number;
  statusAfter: WellnessGoalStatus;
  note?: string;
  loggedAt: string;
  loggedByName: string;
}

export interface WellnessGoal {
  id: string;
  patientId: string;
  patientName: string;
  familyMemberId?: string;
  familyMemberName?: string;
  familyRelationship?: FamilyRelationship;
  title: string;
  category: WellnessGoalCategory;
  unitLabel: string;
  targetValue: number;
  currentValue: number;
  weekLabel: string;
  status: WellnessGoalStatus;
  progressLogs: WellnessGoalProgressLog[];
  createdAt: string;
  updatedAt: string;
}

export interface HipaaAuditEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action:
    | 'RECORD_ENCRYPT_CREATE'
    | 'RECORD_DECRYPT_READ'
    | 'ACCESS_DENIED'
    | 'STAFF_VERIFIED'
    | 'STAFF_REJECTED'
    | 'STAFF_DOC_UPLOADED'
    | 'AMBULANCE_DOC_UPLOADED'
    | 'STAFF_DOC_VERIFIED'
    | 'STAFF_DOC_REJECTED'
    | 'STAFF_DUTY_UPDATED'
    | 'DAILY_SETTLEMENT_BATCH'
    | 'POLICY_ACCEPTED'
    | 'AVATAR_UPDATED'
    | 'CONSENT_UPDATED'
    | 'LANGUAGE_PREFERENCE_UPDATED'
    | 'BACKUP_DISPATCHED'
    | 'AUTO_BACKUP_ENGINE_DISPATCHED'
    | 'AUTO_BACKUP_POLICY_UPDATED'
    | 'AUTOMATION_POLICY_UPDATED'
    | 'AUTOMATION_ENGINE_RUN'
    | 'REVENUE_INTEGRITY_POLICY_UPDATED'
    | 'REVENUE_INTEGRITY_REMEDIATED'
    | 'REVENUE_INTEGRITY_AUDIT_RUN'
    | 'FRAUD_RISK_POLICY_UPDATED'
    | 'FRAUD_RISK_SCAN_RUN'
    | 'FRAUD_RISK_ACTION_TAKEN'
    | 'STRICT_CANCELLATION_ACTION'
    | 'AUTO_REFUND_ISSUED'
    | 'CONDUCT_FLAG_BLOCKED'
    | 'HUMAN_SUPPORT_ESCALATION'
    | 'MEDICATION_SCHEDULE_ADDED'
    | 'MEDICATION_SCHEDULE_REMOVED'
    | 'MEDICATION_INTAKE_LOGGED'
    | 'MEDICATION_PUSH_TRIGGERED'
    | 'MEDICATION_PACKAGING_UPDATED'
    | 'WELLNESS_GOAL_CREATED'
    | 'WELLNESS_GOAL_PROGRESS_LOGGED'
    | 'WELLNESS_GOAL_UPDATED'
    | 'WELLNESS_GOAL_DELETED'
    | 'VISIT_ACCEPTED_BY_STAFF'
    | 'VISIT_REJECTED_AUTO_SHIFTED'
    | 'CONSENT_SIGNED'
    | 'CONSENT_PHOTO_UPLOADED'
    | 'CONSENT_QR_GENERATED'
    | 'CONSENT_QR_EXCHANGED'
    | 'PAYMENT_RELEASED_AFTER_CONSENT'
    | 'CONSULTATION_SUMMARY_SAVED'
    | 'VIDEO_CONTACT_SHARE_BLOCKED'
    | 'AUTH_QR_ID_LOGIN'
    | 'AUTH_BIOMETRIC_ENROLLED'
    | 'AUTH_BIOMETRIC_LOGIN'
    | 'AUTH_BIOMETRIC_REVOKED'
    | 'SOCIAL_POST_CREATED'
    | 'VIDEO_ASSET_UPLOADED'
    | 'COMMUNITY_FOLLOW_UPDATED'
    | 'FAVORITE_CLINICIAN_UPDATED'
    | 'THERAPY_SESSION_CHECKED'
    | 'FAMILY_PROFILE_UPDATED'
    | 'BACKGROUND_PUSH_UPDATED'
    | 'ENTERTAINMENT_CONTENT_BLOCKED'
    | 'ACCOUNT_DATA_DELETED'
    | 'DATA_EXPORTED'
    | 'DELETION_REQUEST_SUBMITTED'
    | 'ADMIN_USER_UPDATED'
    | 'ADMIN_STAFF_UPDATED'
    | 'ADMIN_VISIT_OVERRIDE'
    | 'ADMIN_SUPPORT_UPDATED'
    | 'ADMIN_CONTENT_MODERATED'
    | 'ADMIN_DELETION_UPDATED'
    | 'ADMIN_SERVICE_UPDATED'
    | 'ADMIN_VIDEO_CONSULT_UPDATED'
    | 'ADMIN_SPONSORSHIP_UPDATED'
    | 'ADMIN_NOTIFICATION_BROADCAST'
    | 'SPONSORSHIP_CREATED'
    | 'SPONSORSHIP_SESSION_UPDATED'
    | 'REFERRAL_REWARD_CREDITED'
    | 'QNA_QUESTION_CREATED'
    | 'QNA_ANSWER_POSTED'
    | 'QNA_ITEM_DELETED'
    | 'ADMIN_GROWTH_MODERATED'
    | 'ADMIN_STAFF_ACCESS_UPDATED'
    | 'ADMIN_STAFF_ACCESS_REVOKED'
    | 'ADMIN_PORTAL_CONFIG_UPDATED'
    | 'ADMIN_FACILITY_UPDATED'
    | 'ADMIN_CONTENT_UPDATED'
    | 'PUSH_DIAGNOSTIC_FCM_AUTH'
    | 'PUSH_DIAGNOSTIC_DRY_RUN'
    | 'PUSH_DIAGNOSTIC_SEND'
    | 'PUSH_DEVICE_PRUNED'
    | 'PUSH_DIAGNOSTIC_LOGS_CLEARED';
  targetId: string;
  outcome: 'allowed' | 'denied';
  detail: string;
}

export interface DataDeletionRequest {
  id: string;
  referenceId: string;
  contactIdentifier: string;
  scope: 'full_account' | 'health_data_only';
  reason?: string;
  status: 'received' | 'completed';
  requestedAt: string;
}

export interface AdminSanitizedUser {
  id: string;
  growLifeUserId?: string;
  phone: string;
  name: string;
  role: UserRole;
  address: string;
  staffId?: string;
  specialty?: ServiceCategoryId;
  registrationNumber?: string;
  walletBalanceInr: number;
  walletLocked: boolean;
  conductStrikes: number;
  familyMembersCount: number;
  adminPermissions?: AdminPermissionKey[];
  adminAccessPreset?: AdminAccessPresetId;
  adminAccessGrantedBy?: string;
  adminAccessUpdatedAt?: string;
  staffRestrictions?: StaffRestrictionKey[];
  subscription: SubscriptionInfo;
}

export type StaffRestrictionKey =
  | 'view_billing'
  | 'modify_visit_schedules'
  | 'access_medical_vaults';

export type AdminPermissionKey =
  | 'overview'
  | 'users'
  | 'staff'
  | 'visits'
  | 'fleet'
  | 'treasury'
  | 'moderation'
  | 'growth'
  | 'broadcast'
  | 'readiness';

export type AdminAccessPresetId =
  | 'support_agent'
  | 'dispatch_coordinator'
  | 'verification_officer'
  | 'growth_moderator'
  | 'finance_ops'
  | 'custom';

export interface AdminReadinessCheckItem {
  id: string;
  label: string;
  category: 'security' | 'payments' | 'messaging' | 'android' | 'infrastructure';
  status: 'ready' | 'action_required';
  currentMode: string;
  detail: string;
}

export interface AdminLaunchReadiness {
  readyCount: number;
  totalChecks: number;
  isPublicLaunchReady: boolean;
  verdictSummary: string;
  checks: AdminReadinessCheckItem[];
}

export interface AdminOverviewPayload {
  generatedAt: string;
  stats: {
    totalUsers: number;
    patientsCount: number;
    staffAccountsCount: number;
    adminsCount: number;
    activeSubscribersCount: number;
    totalStaffDirectory: number;
    verifiedStaffCount: number;
    pendingVerificationCount: number;
    totalVisits: number;
    activeVisitsCount: number;
    completedVisitsCount: number;
    cancelledVisitsCount: number;
    openSupportTicketsCount: number;
    reviewReelsCount: number;
    socialPostsCount: number;
    pendingDeletionRequestsCount: number;
    activeVideoConsultsCount?: number;
    activeSponsorshipsCount?: number;
    medicationsCount?: number;
    wellnessGoalsCount?: number;
    encryptedRecordsCount?: number;
    totalWalletFloatInr: number;
    grossVisitVolumeInr: number;
  };
  users: AdminSanitizedUser[];
  staff: StaffMember[];
  visits: VisitRecord[];
  supportTickets: SupportTicket[];
  reels: ReviewReelItem[];
  socialPosts: SocialFeedPost[];
  walletTransactions: WalletTransaction[];
  auditLogs: HipaaAuditEntry[];
  deletionRequests: DataDeletionRequest[];
  videoSessions: VideoConsultSession[];
  services?: ServiceOffering[];
  facilitiesCatalog?: CareFacilityAddon[];
  portalConfig?: PortalConfigState;
  sponsorships?: FamilyCareSponsorship[];
  launchReadiness: AdminLaunchReadiness;
  viewerPermissions?: AdminPermissionKey[];
  viewerIsFullAdmin?: boolean;
  viewerPreset?: AdminAccessPresetId;
}

export type PortalFeatureKey =
  | 'homeBooking'
  | 'liveTracking'
  | 'facilities'
  | 'videoConsult'
  | 'reelsCommunity'
  | 'healthVault'
  | 'medications'
  | 'doctorStaffPortal'
  | 'ambulanceDispatch'
  | 'growthReferrals'
  | 'askDoctorQna'
  | 'careFromAfar';

export interface PortalAnnouncementConfig {
  enabled: boolean;
  targetPortals: 'all' | 'patient' | 'staff';
  badge: string;
  title: string;
  message: string;
  ctaLabel?: string;
  ctaTab?: string;
  tone: 'emerald' | 'amber' | 'sky' | 'rose';
  updatedAt?: string;
  updatedBy?: string;
}

export interface PortalConfigState {
  announcement: PortalAnnouncementConfig;
  features: Record<PortalFeatureKey, boolean>;
  supportDeskEnabled: boolean;
  referralBonusInr: number;
  ambulanceEtaLabel: string;
  emergencyHelpline: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ServiceOverridePatch {
  name?: string;
  shortName?: string;
  tagline?: string;
  standardPriceInr?: number;
  memberPriceInr?: number;
  durationMinutes?: number;
  includes?: string[];
  available?: boolean;
}

export interface FacilityAddonOverride {
  label?: string;
  description?: string;
  priceInr?: number;
  available?: boolean;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  senderAvatarUrl?: string;
  visitId?: string;
  serviceName?: string;
  text: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: 'reminder' | 'tracking' | 'verification' | 'payment' | 'support' | 'refund' | 'medication' | 'chat';
  createdAt: string;
  read: boolean;
  visitId?: string;
  staffId?: string;
  roomId?: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceLabel?: string;
  createdAt: string;
  lastDeliveredAt?: string;
}

export interface FcmDeviceTokenRecord {
  id: string;
  userId: string;
  token: string;
  platform: 'android';
  deviceLabel?: string;
  createdAt: string;
  updatedAt: string;
  lastDeliveredAt?: string;
}

export interface BiometricCredentialRecord {
  id: string;
  userId: string;
  role: UserRole;
  deviceId: string;
  deviceLabel: string;
  biometryLabel: string;
  publicKeySpkiBase64: string;
  failedAttempts: number;
  lockedUntil: string | null;
  revokedAt: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}

export type SponsorshipPackageType =
  | 'monthly_care_pass'
  | 'weekly_nursing_checkup'
  | 'weekly_physio_checkup';

export type SponsorshipRegionId = 'north' | 'south' | 'west' | 'east' | 'universal';

export interface SponsorshipPackageOption {
  id: SponsorshipPackageType;
  title: string;
  shortTitle: string;
  cadenceLabel: string;
  amountInr: number;
  sessionsTotal: number;
  durationDays: number;
  serviceId?: ServiceCategoryId;
  summary: string;
}

export interface PublicFamilyEtaSnapshot {
  id: string;
  sponsorFirstName: string;
  sponsorCity: string;
  parentDisplayName: string;
  parentCity: string;
  packageType: SponsorshipPackageType;
  packageTitle: string;
  status: 'active' | 'completed';
  region: SponsorshipRegionId;
  blessingTitle: string;
  blessingNote: string;
  sessionsTotal: number;
  sessionsCompleted: number;
  clinician: {
    name: string;
    roleTitle: string;
    qualificationBadge?: string;
    rating: number;
    verificationStatus: VerificationStatus;
    statusLabel: string;
    etaMinutes: number;
    distanceKm: number;
    trafficCondition: TrafficCondition;
    speedKmh: number;
    updatedAt: string;
  };
  visitStatus?: VisitStatus;
  scheduledAt?: string;
  createdAt: string;
  expiresAt: string;
}

export interface FamilyCareSponsorship {
  id: string;
  sponsorUserId: string;
  sponsorName: string;
  sponsorCity: string;
  parentName: string;
  parentCity: string;
  familyMemberId?: string;
  packageType: SponsorshipPackageType;
  packageTitle: string;
  serviceId?: ServiceCategoryId;
  amountInr: number;
  paymentId: string;
  paymentMethod: string;
  status: 'active' | 'completed';
  region: SponsorshipRegionId;
  blessingTitle: string;
  blessingNote: string;
  shareToken: string;
  assignedStaffId: string;
  assignedStaffName: string;
  assignedStaffRole: string;
  linkedVisitId?: string;
  sessionsTotal: number;
  sessionsCompleted: number;
  createdAt: string;
  expiresAt: string;
  etaSnapshot?: PublicFamilyEtaSnapshot;
}

export type EmergencyContactCategory = 'ambulance' | 'care_desk' | 'doctor' | 'family';

export interface EmergencyContact {
  id: string;
  name: string;
  relationshipOrRole: string;
  phone: string;
  category: EmergencyContactCategory;
  notes?: string;
  isCustom?: boolean;
}

export interface OfflineCareUserSnapshot {
  id: string;
  growLifeUserId?: string;
  name: string;
  phone: string;
  role: UserRole;
  address: string;
  coords: { lat: number; lng: number };
  staffId?: string;
  familyMembers?: FamilyMemberProfile[];
  preferredLanguage?: string;
  walletBalanceInr: number;
  subscription: SubscriptionInfo;
}

export interface OfflineCareSnapshot {
  version: 1;
  userProfileSnapshot: OfflineCareUserSnapshot | null;
  visits: VisitRecord[];
  medications: MedicationPlan[];
  medicationLogs: MedicationIntakeLog[];
  emergencyContacts: EmergencyContact[];
  customEmergencyContacts: EmergencyContact[];
  updatedAt: string | null;
}

export interface AmbulanceFleetVehicle {
  staffId: string;
  growLifeUserId?: string;
  name: string;
  roleTitle: string;
  vehicleNumber: string;
  unitType: 'ALS ICU' | 'BLS Oxygen' | 'Emergency Transport';
  registrationNumber: string;
  verificationStatus: VerificationStatus;
  dutyStatus: ClinicianDutyStatus;
  dutyNote?: string;
  presentAvailabilityLabel: string;
  rating: number;
  completedVisits: number;
  currentLocation: StaffLocation;
  activeCallId?: string | null;
  verifiedDocsCount: number;
  totalDocsCount: number;
}

export interface AmbulanceDispatchCall {
  id: string;
  serviceId: ServiceCategoryId;
  serviceName: string;
  staffId: string;
  staffName: string;
  vehicleNumber?: string;
  patientDisplayName: string;
  isAssignedToCaller: boolean;
  status: VisitStatus;
  dispatchDecision: 'pending' | 'accepted' | 'reassigned';
  scheduledAt: string;
  areaLabel: string;
  patientCoords: { lat: number; lng: number };
  symptomsSummary: string;
  amountPaidInr: number;
  routeMetrics?: VisitRouteMetrics;
  delayMinutes?: number;
  delayReason?: string;
  createdAt: string;
}

export interface AmbulanceFleetPayload {
  generatedAt: string;
  viewerRole: 'admin' | 'ambulance_owner';
  viewerStaffId?: string;
  vehicles: AmbulanceFleetVehicle[];
  activeCalls: AmbulanceDispatchCall[];
  summary: {
    totalFleet: number;
    verifiedCount: number;
    enRouteUnitsCount: number;
    standbyUnitsCount: number;
    pendingDispatchCount: number;
    activeCallsCount: number;
  };
}

export interface ReferralInviteRecord {
  id: string;
  referralCode: string;
  referrerUserId: string;
  referrerName: string;
  refereeUserId: string;
  refereeFirstName: string;
  rewardPerPartyInr: number;
  status: 'credited' | 'flagged' | 'reversed';
  networkSignalHash?: string;
  deviceSignalHash?: string;
  flaggedReason?: string;
  reversedAt?: string;
  createdAt: string;
}

export interface ReferralValidatePayload {
  valid: boolean;
  referralCode?: string;
  referrerFirstName?: string;
  bonusInr: number;
}

export interface ReferralSummaryPayload {
  referralCode: string;
  shareUrl: string;
  rewardPerInviteInr: number;
  maxRewardedInvites: number;
  totalReferred: number;
  remainingRewards: number;
  totalEarnedInr: number;
  alreadyRedeemedCode: string | null;
  recentInvites: Array<{
    id: string;
    refereeFirstName: string;
    rewardInr: number;
    createdAt: string;
  }>;
}

export type DoctorQnaCategory =
  | 'general_fever'
  | 'senior_care'
  | 'child_care'
  | 'physio_recovery'
  | 'emergency_triage'
  | 'lab_diagnostics'
  | 'mental_wellness';

export interface DoctorQnaAnswer {
  id: string;
  staffId?: string;
  authorUserId: string;
  authorName: string;
  authorTitle: string;
  isVerifiedClinician: boolean;
  body: string;
  recommendedServiceId?: ServiceCategoryId;
  createdAt: string;
}

export interface DoctorQnaItem {
  id: string;
  authorUserId: string;
  authorDisplayName: string;
  category: DoctorQnaCategory;
  title: string;
  question: string;
  cityTag?: string;
  helpfulUserIds: string[];
  answers: DoctorQnaAnswer[];
  pinned?: boolean;
  pinnedAt?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  assignedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReferralBurstAlert {
  signalType: 'network' | 'device';
  signalHash: string;
  count: number;
  referralCodes: string[];
  totalPayoutExposureInr: number;
  latestAt: string;
}

export interface AdminGrowthOverviewPayload {
  summary: {
    totalReferrals: number;
    totalPayoutInr: number;
    flaggedCount: number;
    reversedCount: number;
    burstAlertsCount: number;
    totalQuestions: number;
    unansweredCount: number;
    pinnedCount: number;
  };
  referrals: ReferralInviteRecord[];
  burstAlerts: ReferralBurstAlert[];
  qnaItems: DoctorQnaItem[];
  onDutyDoctors: Array<{
    id: string;
    name: string;
    roleTitle: string;
    discipline: ClinicianDiscipline;
    dutyStatus?: ClinicianDutyStatus;
  }>;
}

