import React, { useState } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import type { UserRole, VisitFeedback } from '../types/grow-life.ts';

interface PostVisitFeedbackProps {
  visitId: string;
  staffName: string;
  userRole: UserRole;
  feedback?: VisitFeedback;
  onSubmitFeedback: (visitId: string, rating: number, comment?: string) => Promise<void>;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export const PostVisitFeedback: React.FC<PostVisitFeedbackProps> = ({
  visitId,
  staffName,
  userRole,
  feedback,
  onSubmitFeedback,
}) => {
  const [editing, setEditing] = useState(false);
  const [selectedRating, setSelectedRating] = useState<number>(feedback?.rating || 0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>(feedback?.comment || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canRate = userRole === 'patient' || userRole === 'admin';

  if (feedback && !editing) {
    return (
      <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              Your Rating
            </span>
            <div className="inline-flex items-center gap-0.5" aria-label={`Rated ${feedback.rating} out of 5 stars`}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`w-3.5 h-3.5 ${
                    star <= feedback.rating
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-slate-300 dark:text-slate-600'
                  }`}
                  aria-hidden="true"
                />
              ))}
            </div>
            <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {feedback.rating}/5 · {RATING_LABELS[feedback.rating]}
            </span>
          </div>

          {feedback.comment && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">“{feedback.comment}”</p>
          )}
        </div>

        {canRate && (
          <button
            type="button"
            onClick={() => {
              setSelectedRating(feedback.rating);
              setComment(feedback.comment || '');
              setEditing(true);
            }}
            className="self-start sm:self-center text-xs font-semibold text-emerald-800 dark:text-emerald-400 hover:underline whitespace-nowrap"
          >
            Update Rating
          </button>
        )}
      </div>
    );
  }

  if (!canRate) {
    return (
      <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
        Awaiting patient rating for this completed visit.
      </div>
    );
  }

  const activeRating = hoverRating || selectedRating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedRating < 1 || selectedRating > 5) {
      setError('Please tap a star rating from 1 to 5.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitFeedback(visitId, selectedRating, comment.trim() || undefined);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your rating.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            Rate your visit with {staffName}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Tap 1 to 5 stars to share how your session went
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Rate visit from 1 to 5 stars"
          className="flex items-center gap-1"
          onMouseLeave={() => setHoverRating(0)}
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = star <= activeRating;
            return (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={selectedRating === star}
                aria-label={`${star} ${star === 1 ? 'star' : 'stars'} — ${RATING_LABELS[star]}`}
                onMouseEnter={() => setHoverRating(star)}
                onClick={() => {
                  setSelectedRating(star);
                  setError(null);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              >
                <Star
                  className={`w-5 h-5 transition-colors ${
                    filled
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-slate-300 dark:text-slate-600 hover:text-amber-400'
                  }`}
                />
              </button>
            );
          })}
          {activeRating > 0 && (
            <span className="ml-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300 whitespace-nowrap">
              {RATING_LABELS[activeRating]}
            </span>
          )}
        </div>
      </div>

      {error && (
        <p className="text-xs font-medium text-red-700 dark:text-red-400">{error}</p>
      )}

      {selectedRating > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center pt-1">
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={300}
            placeholder="Share a quick note about your visit (optional)"
            className="flex-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none min-h-[42px]"
          />
          <div className="flex items-center gap-2 shrink-0">
            {editing && (
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[42px]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 whitespace-nowrap min-h-[42px]"
            >
              {submitting ? 'Saving…' : 'Submit Rating'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
};
