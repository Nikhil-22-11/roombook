import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarX2,
  Clock,
  MapPin,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { CancelBookingDialog } from '../components/CancelBookingDialog';
import { ApiError, cancelBooking, fetchMyUpcomingBookings } from '../services/api';
import type { Booking, User } from '../types';
import { formatDateDisplayFromMs, formatDuration, formatTimeInIST } from '../utils/time';

interface MyBookingsPageProps {
  user: User;
  refreshTrigger: number;
  onOpenBookingModal: () => void;
  onBookingCancelled: () => void;
  onShowToast: (type: 'success' | 'error', message: string) => void;
  onUnauthorized: () => void;
}

export function MyBookingsPage({
  user,
  refreshTrigger,
  onOpenBookingModal,
  onBookingCancelled,
  onShowToast,
  onUnauthorized,
}: MyBookingsPageProps) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [bookingToCancel, setBookingToCancel] = useState<Booking | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const list = await fetchMyUpcomingBookings();
      setBookings(list);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to load your upcoming bookings. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings, refreshTrigger]);

  const handleConfirmCancel = async () => {
    if (!bookingToCancel) return;
    setIsCancelling(true);
    setCancelError(null);
    try {
      await cancelBooking(bookingToCancel.id);
      setBookingToCancel(null);
      onShowToast('success', 'Booking cancelled successfully.');
      onBookingCancelled();
      loadBookings();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setBookingToCancel(null);
        onUnauthorized();
        return;
      }
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to cancel this booking. Please try again.';
      setCancelError(msg);
      onShowToast('error', msg);
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            My Bookings
          </h1>
          <p className="text-sm text-slate-600">
            View and manage your upcoming meeting room reservations.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenBookingModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg bg-[#4F46E5] text-white text-sm font-medium hover:bg-[#4338CA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 transition-colors shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Book a Room</span>
        </button>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div
          aria-label="Loading upcoming bookings"
          className="bg-white border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-200"
        >
          <div className="h-11 bg-slate-50 animate-pulse" />
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="p-4 flex items-center justify-between gap-4">
              <div className="flex flex-col gap-2 flex-1">
                <div className="h-4 w-48 bg-slate-200 rounded animate-pulse" />
                <div className="h-3 w-32 bg-slate-100 rounded animate-pulse" />
              </div>
              <div className="h-8 w-28 bg-slate-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMessage && (
        <div
          role="alert"
          className="bg-white border border-red-200 rounded-lg p-6 sm:p-8 flex flex-col items-center text-center gap-3"
        >
          <div className="h-10 w-10 rounded-full bg-red-50 flex items-center justify-center">
            <AlertCircle className="h-5 w-5 text-red-600" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold text-slate-900">
              Unable to load your bookings
            </h2>
            <p className="text-sm text-slate-600 max-w-md">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={loadBookings}
            className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !errorMessage && bookings.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-8 sm:p-12 flex flex-col items-center text-center gap-3">
          <div className="h-11 w-11 rounded-full bg-slate-100 flex items-center justify-center">
            <CalendarX2 className="h-5 w-5 text-slate-500" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold text-slate-900">
              You have no upcoming bookings.
            </h2>
            <p className="text-sm text-slate-500">
              Reserve a meeting room to see your upcoming schedule here.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBookingModal}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg bg-[#4F46E5] text-white text-sm font-medium hover:bg-[#4338CA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Book a Room</span>
          </button>
        </div>
      )}

      {/* Desktop Table & Mobile Stacked Cards */}
      {!isLoading && !errorMessage && bookings.length > 0 && (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Meeting Title</th>
                    <th className="px-4 py-3">Room</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Start Time</th>
                    <th className="px-4 py-3">End Time</th>
                    <th className="px-4 py-3">Duration</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {bookings.map((booking) => {
                    const durationMins = Math.round(
                      (booking.endTime - booking.startTime) / 60_000
                    );
                    const isOrganiser = booking.organiserId === user.id;

                    return (
                      <tr key={booking.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5 font-medium text-slate-900">
                          {booking.title}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{booking.roomName}</td>
                        <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                          {formatDateDisplayFromMs(booking.startTime)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                          {formatTimeInIST(booking.startTime)} IST
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                          {formatTimeInIST(booking.endTime)} IST
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                          {formatDuration(durationMins)}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {isOrganiser && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelError(null);
                                setBookingToCancel(booking);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-600 hover:bg-red-50 hover:border-red-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 transition-colors"
                            >
                              Cancel Booking
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden flex flex-col gap-3">
            {bookings.map((booking) => {
              const durationMins = Math.round(
                (booking.endTime - booking.startTime) / 60_000
              );
              const isOrganiser = booking.organiserId === user.id;

              return (
                <article
                  key={booking.id}
                  className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-slate-900 leading-snug">
                      {booking.title}
                    </h2>
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-xs font-medium text-[#4F46E5] shrink-0">
                      {formatDuration(durationMins)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5 text-sm text-slate-600">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      <span>{booking.roomName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      <span>{formatDateDisplayFromMs(booking.startTime)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      <span>
                        {formatTimeInIST(booking.startTime)} – {formatTimeInIST(booking.endTime)} IST
                      </span>
                    </div>
                  </div>

                  {isOrganiser && (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelError(null);
                        setBookingToCancel(booking);
                      }}
                      className="mt-1 w-full py-2.5 min-h-[40px] rounded-lg border border-red-200 bg-white text-sm font-medium text-red-600 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 transition-colors"
                    >
                      Cancel Booking
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      <CancelBookingDialog
        booking={bookingToCancel}
        isCancelling={isCancelling}
        errorMessage={cancelError}
        onKeep={() => {
          if (!isCancelling) setBookingToCancel(null);
        }}
        onConfirmCancel={handleConfirmCancel}
      />
    </main>
  );
}
