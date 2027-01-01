import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  HeartPulse,
  ImagePlus,
  Stethoscope,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import type { PreVisitVitalsIntake, VisitRecord } from '../types/grow-life.ts';

export interface SavePreVisitVitalsInput {
  temperatureF?: string;
  bloodPressure?: string;
  spo2Pct?: number;
  heartRateBpm?: number;
  symptomTags?: string[];
  notes?: string;
  prescriptionPhotoDataUrl?: string;
  prescriptionPhotoName?: string;
}

interface PreVisitVitalsModalProps {
  open: boolean;
  visit: VisitRecord | null;
  onClose: () => void;
  onSubmit: (visitId: string, payload: SavePreVisitVitalsInput) => Promise<void>;
}

const SYMPTOM_QUICK_TAGS = [
  'Fever / Chills',
  'Breathlessness',
  'Chest Tightness',
  'Dizziness',
  'Wound / Dressing',
  'Ongoing Meds',
];

async function compressPrescriptionPhoto(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load selected image file.'));
      el.src = objectUrl;
    });
    const maxDim = 1080;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable on this device.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const PreVisitVitalsModal: React.FC<PreVisitVitalsModalProps> = ({
  open,
  visit,
  onClose,
  onSubmit,
}) => {
  const [temperatureF, setTemperatureF] = useState('');
  const [bloodPressure, setBloodPressure] = useState('');
  const [spo2Text, setSpo2Text] = useState('');
  const [heartRateText, setHeartRateText] = useState('');
  const [symptomTags, setSymptomTags] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoName, setPhotoName] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !visit) return;
    const existing: PreVisitVitalsIntake | undefined = visit.preVisitVitals;
    setTemperatureF(existing?.temperatureF || '');
    setBloodPressure(existing?.bloodPressure || '');
    setSpo2Text(existing?.spo2Pct !== undefined ? String(existing.spo2Pct) : '');
    setHeartRateText(existing?.heartRateBpm !== undefined ? String(existing.heartRateBpm) : '');
    setSymptomTags(existing?.symptomTags || []);
    setNotes(existing?.notes || '');
    setPhotoDataUrl(existing?.prescriptionPhotoDataUrl || '');
    setPhotoName(existing?.prescriptionPhotoName || '');
    setError(null);
  }, [open, visit]);

  if (!open || !visit) return null;

  const parsedSpo2 = spo2Text.trim() ? Number(spo2Text.trim()) : undefined;
  const lowSpo2Warning =
    parsedSpo2 !== undefined && Number.isFinite(parsedSpo2) && parsedSpo2 < 94;

  const toggleSymptomTag = (tag: string) => {
    setSymptomTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag].slice(0, 8),
    );
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('Please select a JPEG, PNG, or WebP photo of your prescription.');
      return;
    }
    try {
      const compressed = await compressPrescriptionPhoto(file);
      if (compressed.length > 940_000) {
        setError('Image is still too large after compression. Choose a clearer smaller photo.');
        return;
      }
      setPhotoDataUrl(compressed);
      setPhotoName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach prescription photo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (
      parsedSpo2 !== undefined &&
      (!Number.isFinite(parsedSpo2) || parsedSpo2 < 50 || parsedSpo2 > 100)
    ) {
      setError('SpO2 must be a reading between 50% and 100%.');
      return;
    }

    const parsedHr = heartRateText.trim() ? Number(heartRateText.trim()) : undefined;
    if (
      parsedHr !== undefined &&
      (!Number.isFinite(parsedHr) || parsedHr < 30 || parsedHr > 240)
    ) {
      setError('Pulse / Heart Rate must be between 30 and 240 bpm.');
      return;
    }

    if (
      !temperatureF.trim() &&
      !bloodPressure.trim() &&
      parsedSpo2 === undefined &&
      parsedHr === undefined &&
      symptomTags.length === 0 &&
      !notes.trim() &&
      !photoDataUrl
    ) {
      setError('Enter any reading, symptom, note, or prescription photo—or tap Skip for Now.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit(visit.id, {
        temperatureF: temperatureF.trim() || undefined,
        bloodPressure: bloodPressure.trim() || undefined,
        spo2Pct: parsedSpo2 !== undefined ? Math.round(parsedSpo2) : undefined,
        heartRateBpm: parsedHr !== undefined ? Math.round(parsedHr) : undefined,
        symptomTags: symptomTags.length > 0 ? symptomTags : undefined,
        notes: notes.trim() || undefined,
        prescriptionPhotoDataUrl: photoDataUrl || undefined,
        prescriptionPhotoName: photoName || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share pre-visit vitals.');
    } finally {
      setSaving(false);
    }
  };

  const isAmbulance = visit.serviceId === 'ambulance-service';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pre-visit-vitals-title"
      data-testid="pre-visit-vitals-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div className="grow-life-bento-card w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl border border-[#D5E2DA] dark:border-slate-700 p-5 sm:p-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Booking Confirmed · Optional 30-Second Check-In</span>
            </div>
            <h2
              id="pre-visit-vitals-title"
              className="mt-1 text-lg font-bold font-display text-slate-900 dark:text-white leading-snug"
            >
              Share Vitals or Old Prescription (If Available)
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {visit.staffName} ({visit.serviceName}) will see your readings &amp; photo before stepping inside.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip pre-visit vitals prompt"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-emerald-50 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Core 3-Metric Quick Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Temperature */}
            <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#F4F8F6] dark:bg-slate-800/75 p-3 space-y-2">
              <label className="block">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  <Thermometer className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Temperature (°F)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  maxLength={12}
                  value={temperatureF}
                  onChange={(e) => setTemperatureF(e.target.value)}
                  placeholder="e.g. 101.2"
                  aria-label="Temperature in Fahrenheit"
                  className="mt-1.5 w-full rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[40px]"
                />
              </label>
              <div className="flex flex-wrap gap-1">
                {['98.6', '100.4', '102.0'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTemperatureF(val)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-mono font-semibold transition-colors ${
                      temperatureF === val
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-[#D5E2DA] dark:border-slate-700'
                    }`}
                  >
                    {val}°F
                  </button>
                ))}
              </div>
            </div>

            {/* Blood Pressure */}
            <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#F4F8F6] dark:bg-slate-800/75 p-3 space-y-2">
              <label className="block">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  <HeartPulse className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  Blood Pressure
                </span>
                <input
                  type="text"
                  maxLength={16}
                  value={bloodPressure}
                  onChange={(e) => setBloodPressure(e.target.value)}
                  placeholder="e.g. 128/84"
                  aria-label="Blood Pressure"
                  className="mt-1.5 w-full rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[40px]"
                />
              </label>
              <div className="flex flex-wrap gap-1">
                {['120/80', '145/92', '95/60'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setBloodPressure(val)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-mono font-semibold transition-colors ${
                      bloodPressure === val
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-[#D5E2DA] dark:border-slate-700'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            {/* SpO2 */}
            <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#F4F8F6] dark:bg-slate-800/75 p-3 space-y-2">
              <label className="block">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  SpO₂ (%)
                </span>
                <input
                  type="number"
                  min={50}
                  max={100}
                  inputMode="numeric"
                  value={spo2Text}
                  onChange={(e) => setSpo2Text(e.target.value)}
                  placeholder="e.g. 98"
                  aria-label="SpO2 Oxygen Percentage"
                  className="mt-1.5 w-full rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[40px]"
                />
              </label>
              <div className="flex flex-wrap gap-1">
                {['98', '95', '91'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSpo2Text(val)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-mono font-semibold transition-colors ${
                      spo2Text === val
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-[#D5E2DA] dark:border-slate-700'
                    }`}
                  >
                    {val}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {lowSpo2Warning && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-rose-900 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>
                SpO₂ below 94% flagged urgently for {visit.staffName}
                {isAmbulance ? ' with onboard oxygen priority.' : '.'}
              </span>
            </div>
          )}

          {/* Optional Pulse + Quick Symptom Toggles */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
              Quick Symptom / Care Flags (Tap if applicable)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SYMPTOM_QUICK_TAGS.map((tag) => {
                const active = symptomTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleSymptomTag(tag)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold min-h-[36px] transition-colors ${
                      active
                        ? 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white shadow-xs'
                        : 'border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Previous Prescription Photo + Optional Heart Rate */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#F4F8F6] dark:bg-slate-800/75 p-3 space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <ImagePlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Previous Prescription Photo
              </span>
              {photoDataUrl ? (
                <div className="flex items-center gap-2.5">
                  <img
                    src={photoDataUrl}
                    alt="Previous prescription attachment"
                    className="h-14 w-14 rounded-xl object-cover border border-[#D5E2DA] dark:border-slate-700 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                      {photoName || 'Prescription attached'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoDataUrl('');
                        setPhotoName('');
                      }}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove Photo
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-400 dark:border-emerald-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-800 min-h-[44px]">
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Attach / Snap Rx Photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(e) => void handlePhotoSelect(e)}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-700/80 bg-[#F4F8F6] dark:bg-slate-800/75 p-3 space-y-2">
              <label className="block">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <Stethoscope className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  Pulse / Note (Optional)
                </span>
                <input
                  type="number"
                  min={30}
                  max={240}
                  inputMode="numeric"
                  value={heartRateText}
                  onChange={(e) => setHeartRateText(e.target.value)}
                  placeholder="Pulse bpm (e.g. 84)"
                  aria-label="Pulse heart rate bpm"
                  className="mt-1.5 w-full rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono tabular-nums text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[44px]"
                />
              </label>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Allergies or Extra Context (Optional)
            </span>
            <input
              type="text"
              maxLength={320}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Took paracetamol 650mg at 6 AM · Diabetic on Metformin"
              className="mt-1.5 w-full rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none min-h-[42px]"
            />
          </label>

          {/* Footer Buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[44px]"
            >
              Skip for Now
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-600 hover:to-teal-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Sharing with Clinician…' : 'Share with Arriving Clinician'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
