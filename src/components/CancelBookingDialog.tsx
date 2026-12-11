import { useEffect } from 'react';
import { AlertCircle, AlertTriangle, Calendar, Clock, Loader2, MapPin } from 'lucide-react';
import type { Booking } from '../types';
import { formatDateDisplayFromMs, formatTimeInIST } from '../utils/time';

interface CancelBookingDialogProps {
  booking: Booking | null;
  isCancelling: boolean;
  errorMessage: string | null;
  onKeep: () => void;
  onConfirmCancel: () => void;
}

export function CancelBookingDialog({
  booking,
  isCancelling,
  errorMessage,
  onKeep,
  onConfirmCancel,
}: CancelBookingDialogProps) {
  useEffect(() => {
    if (!booking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCancelling) {
        onKeep();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [booking, isCancelling, onKeep]);

  if (!booking) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="cancel-dialog-title"
      aria-describedby="cancel-dialog-desc"
    >
      <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden">
        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-full bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5 text-red-600" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 id="cancel-dialog-title" className="text-lg font-semibold text-slate-900">
                Cancel booking?
              </h2>
              <p id="cancel-dialog-desc" className="text-sm text-slate-600">
                Are you sure you want to cancel this booking?
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 flex flex-col gap-1.5">
            <p className="text-sm font-semibold text-slate-900">{booking.title}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {booking.roomName}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {formatDateDisplayFromMs(booking.startTime)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {formatTimeInIST(booking.startTime)} – {formatTimeInIST(booking.endTime)} IST
              </span>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs text-red-800">{errorMessage}</p>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onKeep}
            disabled={isCancelling}
            className="px-4 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-60 transition-colors"
          >
            Keep Booking
          </button>
          <button
            type="button"
            onClick={onConfirmCancel}
            disabled={isCancelling}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[38px] rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {isCancelling ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Cancelling...</span>
              </>
            ) : (
              <span>Cancel Booking</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
