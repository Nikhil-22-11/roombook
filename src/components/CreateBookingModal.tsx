import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Clock, Loader2, Monitor, Users, X } from 'lucide-react';
import { ApiError, createBooking } from '../services/api';
import type { Booking, Room, User } from '../types';
import {
  formatDuration,
  getNowInIST,
  isPastDateTime,
  istDateTimeToIso,
  minutesToTime,
  timeToMinutes,
} from '../utils/time';
import type { PrefillBooking } from '../pages/DashboardPage';

interface CreateBookingModalProps {
  isOpen: boolean;
  user: User;
  rooms: Room[];
  prefill?: PrefillBooking | null;
  onClose: () => void;
  onBookingCreated: (booking: Booking) => void;
}

interface FieldErrors {
  title?: string;
  roomId?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  duration?: string;
}

function getDefaultTimes(): { date: string; startTime: string; endTime: string } {
  const now = getNowInIST();
  const nextSlot = Math.ceil((now.minutes + 1) / 30) * 30;
  if (nextSlot >= 23 * 60 + 30) {
    const [y, m, d] = now.date.split('-').map(Number);
    const tomorrow = new Date(Date.UTC(y, m - 1, d + 1));
    const dateStr = `${tomorrow.getUTCFullYear()}-${String(tomorrow.getUTCMonth() + 1).padStart(
      2,
      '0'
    )}-${String(tomorrow.getUTCDate()).padStart(2, '0')}`;
    return { date: dateStr, startTime: '09:00', endTime: '10:00' };
  }
  const endSlot = Math.min(nextSlot + 60, 24 * 60);
  return {
    date: now.date,
    startTime: minutesToTime(nextSlot),
    endTime: minutesToTime(endSlot),
  };
}

export function CreateBookingModal({
  isOpen,
  user,
  rooms,
  prefill,
  onClose,
  onBookingCreated,
}: CreateBookingModalProps) {
  const [title, setTitle] = useState('');
  const [roomId, setRoomId] = useState<number>(rooms[0]?.id ?? 0);
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const defaults = getDefaultTimes();
    setTitle('');
    setRoomId(prefill?.roomId ?? rooms[0]?.id ?? 0);
    setDate(prefill?.date ?? defaults.date);
    setStartTime(prefill?.startTime ?? defaults.startTime);
    setEndTime(prefill?.endTime ?? defaults.endTime);
    setFieldErrors({});
    setServerError(null);
    setIsSubmitting(false);
  }, [isOpen, prefill, rooms]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const selectedRoom = rooms.find((r) => r.id === roomId);

  const durationMinutes =
    startTime && endTime ? timeToMinutes(endTime) - timeToMinutes(startTime) : 0;

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};

    if (!title.trim()) {
      errors.title = 'Meeting title is required.';
    }
    if (!roomId) {
      errors.roomId = 'Please select a meeting room.';
    }
    if (!date) {
      errors.date = 'Booking date is required.';
    }
    if (!startTime) {
      errors.startTime = 'Start time is required.';
    }
    if (!endTime) {
      errors.endTime = 'End time is required.';
    }

    if (date && startTime && isPastDateTime(date, startTime)) {
      errors.startTime = 'Start time cannot be in the past.';
    }

    if (startTime && endTime) {
      const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
      if (diff <= 0) {
        errors.endTime = 'End time must be later than start time.';
      } else if (diff < 15) {
        errors.duration = 'Booking duration must be at least 15 minutes.';
      } else if (diff > 240) {
        errors.duration = 'Booking duration cannot exceed 4 hours.';
      }
    }

    return errors;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createBooking({
        roomId,
        title: title.trim(),
        startTime: istDateTimeToIso(date, startTime),
        endTime: istDateTimeToIso(date, endTime),
      });
      onBookingCreated(created);
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('An unexpected error occurred while creating the booking. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-xl sm:rounded-lg border border-slate-200 shadow-lg flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <h2 id="booking-modal-title" className="text-lg font-semibold text-slate-900">
            Book a Meeting Room
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 overflow-hidden">
          <div className="px-5 py-4 overflow-y-auto flex flex-col gap-4">
            {/* Prominent Server-Side Error Banner */}
            {serverError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 flex items-start gap-2.5"
              >
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-sm font-medium text-red-800">{serverError}</p>
              </div>
            )}

            {/* Meeting Title */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="booking-title" className="text-sm font-medium text-slate-700">
                Meeting Title <span className="text-red-600">*</span>
              </label>
              <input
                id="booking-title"
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: undefined }));
                }}
                placeholder="e.g., Q3 Product Roadmap Review"
                disabled={isSubmitting}
                className={`w-full px-3 py-2.5 rounded-lg border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                  fieldErrors.title
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                    : 'border-slate-300 focus:border-[#4F46E5] focus:ring-indigo-100'
                }`}
              />
              {fieldErrors.title && (
                <p className="text-xs text-red-600">{fieldErrors.title}</p>
              )}
            </div>

            {/* Meeting Room */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="booking-room" className="text-sm font-medium text-slate-700">
                Meeting Room <span className="text-red-600">*</span>
              </label>
              <select
                id="booking-room"
                required
                value={roomId}
                onChange={(e) => {
                  setRoomId(Number(e.target.value));
                  if (fieldErrors.roomId) setFieldErrors((p) => ({ ...p, roomId: undefined }));
                }}
                disabled={isSubmitting || rooms.length === 0}
                className={`w-full px-3 py-2.5 rounded-lg border bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 transition-colors ${
                  fieldErrors.roomId
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                    : 'border-slate-300 focus:border-[#4F46E5] focus:ring-indigo-100'
                }`}
              >
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} ({room.capacity} people)
                  </option>
                ))}
              </select>
              {fieldErrors.roomId && (
                <p className="text-xs text-red-600">{fieldErrors.roomId}</p>
              )}

              {selectedRoom && (
                <div className="mt-1 flex flex-wrap items-center gap-3 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    Capacity: {selectedRoom.capacity} people
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    |
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Monitor className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    Equipment: {selectedRoom.equipment.join(', ')}
                  </span>
                </div>
              )}
            </div>

            {/* Organiser (Read-only) */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="booking-organiser" className="text-sm font-medium text-slate-700">
                Organiser
              </label>
              <input
                id="booking-organiser"
                type="text"
                readOnly
                value={user.name}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-600 cursor-default focus:outline-none"
              />
            </div>

            {/* Date & Time Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="booking-date" className="text-sm font-medium text-slate-700">
                  Booking Date <span className="text-red-600">*</span>
                </label>
                <input
                  id="booking-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    if (fieldErrors.date || fieldErrors.startTime) {
                      setFieldErrors((p) => ({ ...p, date: undefined, startTime: undefined }));
                    }
                  }}
                  disabled={isSubmitting}
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    fieldErrors.date
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                      : 'border-slate-300 focus:border-[#4F46E5] focus:ring-indigo-100'
                  }`}
                />
                {fieldErrors.date && <p className="text-xs text-red-600">{fieldErrors.date}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="booking-start" className="text-sm font-medium text-slate-700">
                  Start Time <span className="text-red-600">*</span>
                </label>
                <input
                  id="booking-start"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    if (fieldErrors.startTime || fieldErrors.duration) {
                      setFieldErrors((p) => ({
                        ...p,
                        startTime: undefined,
                        duration: undefined,
                      }));
                    }
                  }}
                  disabled={isSubmitting}
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    fieldErrors.startTime
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                      : 'border-slate-300 focus:border-[#4F46E5] focus:ring-indigo-100'
                  }`}
                />
                {fieldErrors.startTime && (
                  <p className="text-xs text-red-600">{fieldErrors.startTime}</p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="booking-end" className="text-sm font-medium text-slate-700">
                  End Time <span className="text-red-600">*</span>
                </label>
                <input
                  id="booking-end"
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                    if (fieldErrors.endTime || fieldErrors.duration) {
                      setFieldErrors((p) => ({
                        ...p,
                        endTime: undefined,
                        duration: undefined,
                      }));
                    }
                  }}
                  disabled={isSubmitting}
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    fieldErrors.endTime
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                      : 'border-slate-300 focus:border-[#4F46E5] focus:ring-indigo-100'
                  }`}
                />
                {fieldErrors.endTime && (
                  <p className="text-xs text-red-600">{fieldErrors.endTime}</p>
                )}
              </div>
            </div>

            {/* Calculated Duration & Helper */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>Calculated Duration (IST)</span>
                </span>
                <span
                  className={`font-semibold ${
                    durationMinutes >= 15 && durationMinutes <= 240
                      ? 'text-slate-900'
                      : 'text-red-600'
                  }`}
                >
                  {durationMinutes > 0 ? formatDuration(durationMinutes) : '—'}
                </span>
              </div>

              {fieldErrors.duration && (
                <p className="text-xs text-red-600">{fieldErrors.duration}</p>
              )}

              <p className="text-xs text-slate-500">
                Bookings must be between 15 minutes and 4 hours.
              </p>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-60 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#4F46E5] text-white text-sm font-medium hover:bg-[#4338CA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Booking...</span>
                </>
              ) : (
                <span>Confirm Booking</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
