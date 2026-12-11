import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { ApiError, fetchRoomsAvailability } from '../services/api';
import type { Booking, Room } from '../types';
import {
  addDays,
  formatDateDisplay,
  formatTimeInIST,
  getIstDayBoundsMs,
  getNowInIST,
  isPastDateTime,
  minutesToTime,
} from '../utils/time';

export interface PrefillBooking {
  roomId: number;
  date: string;
  startTime: string;
  endTime: string;
}

interface DashboardPageProps {
  refreshTrigger: number;
  onRoomsLoaded: (rooms: Room[]) => void;
  onOpenBookingModal: (prefill?: PrefillBooking) => void;
  onUnauthorized: () => void;
}

const HOUR_WIDTH_PX = 88;
const TOTAL_HOURS = 24;
const TIMELINE_WIDTH_PX = HOUR_WIDTH_PX * TOTAL_HOURS;
const SLOTS_PER_DAY = 48; // 30-minute intervals

export function DashboardPage({
  refreshTrigger,
  onRoomsLoaded,
  onOpenBookingModal,
  onUnauthorized,
}: DashboardPageProps) {
  const [selectedDate, setSelectedDate] = useState<string>(() => getNowInIST().date);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowIST, setNowIST] = useState(() => getNowInIST());

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hasAutoScrolledRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Keep current IST time indicator updated every minute
  useEffect(() => {
    const interval = setInterval(() => {
      setNowIST(getNowInIST());
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  const loadSchedule = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchRoomsAvailability(selectedDate, controller.signal);
      if (controller.signal.aborted) return;
      setRooms(data.rooms);
      setBookings(data.bookings);
      onRoomsLoaded(data.rooms);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to load room availability. Please try again.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [selectedDate, onRoomsLoaded, onUnauthorized]);

  useEffect(() => {
    loadSchedule();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadSchedule, refreshTrigger]);

  // Focus horizontal scroll on normal office hours (08:30) when timeline renders
  useEffect(() => {
    if (!isLoading && !errorMessage && scrollContainerRef.current && !hasAutoScrolledRef.current) {
      scrollContainerRef.current.scrollLeft = 8.5 * HOUR_WIDTH_PX;
      hasAutoScrolledRef.current = true;
    }
  }, [isLoading, errorMessage]);

  const handleTodayClick = () => {
    const today = getNowInIST().date;
    setSelectedDate(today);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        left: 8.5 * HOUR_WIDTH_PX,
        behavior: 'smooth',
      });
    }
  };

  const handleSlotClick = (roomId: number, slotIndex: number) => {
    const startMinutes = slotIndex * 30;
    const startTime = minutesToTime(startMinutes);
    if (isPastDateTime(selectedDate, startTime)) {
      return;
    }
    const endMinutes = Math.min(startMinutes + 60, 24 * 60);
    const endTime = minutesToTime(endMinutes);
    onOpenBookingModal({
      roomId,
      date: selectedDate,
      startTime,
      endTime,
    });
  };

  const isViewingToday = selectedDate === nowIST.date;
  const currentTimeLeftPx = (nowIST.minutes / 60) * HOUR_WIDTH_PX;
  const { startMs: dayStartMs, endMs: dayEndMs } = getIstDayBoundsMs(selectedDate);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Room Availability
          </h1>
          <p className="text-sm text-slate-600">
            Find an available meeting room and book your next meeting.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenBookingModal()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg bg-[#4F46E5] text-white text-sm font-medium hover:bg-[#4338CA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 transition-colors shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Book a Room</span>
        </button>
      </div>

      {/* Controls Bar: Date navigation, timezone, and legend */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, -1))}
              aria-label="Previous day"
              className="p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 border-r border-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4F46E5] min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="relative flex items-center px-2.5">
              <CalendarIcon className="h-4 w-4 text-slate-400 mr-2 shrink-0" aria-hidden="true" />
              <input
                type="date"
                aria-label="Select date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="text-sm font-medium text-slate-800 bg-transparent focus:outline-none py-1.5 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, 1))}
              aria-label="Next day"
              className="p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 border-l border-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4F46E5] min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleTodayClick}
            className={`px-3 py-2 rounded-lg border text-sm font-medium min-h-[38px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
              isViewingToday
                ? 'border-indigo-200 bg-indigo-50 text-[#4F46E5]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Today
          </button>

          <span className="text-sm font-medium text-slate-700 ml-1 hidden sm:inline">
            {formatDateDisplay(selectedDate)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-4 text-xs text-slate-600">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-medium">
            <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>Timezone: IST (Asia/Kolkata)</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-3 w-3 rounded-sm bg-emerald-100 border border-emerald-400 inline-block"
                aria-hidden="true"
              />
              <span>Available</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-3 w-3 rounded-sm bg-indigo-100 border border-[#4F46E5] inline-block"
                aria-hidden="true"
              />
              <span>Booked</span>
            </span>
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div
          aria-label="Loading room availability"
          className="bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="h-11 bg-slate-50 border-b border-slate-200 animate-pulse" />
          <div className="divide-y divide-slate-200">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex items-center h-20 px-4 gap-4">
                <div className="w-40 sm:w-52 shrink-0 flex flex-col gap-2">
                  <div className="h-4 w-24 bg-slate-200 rounded animate-pulse" />
                  <div className="h-3 w-36 bg-slate-100 rounded animate-pulse" />
                </div>
                <div className="flex-1 h-12 bg-slate-100 rounded animate-pulse" />
              </div>
            ))}
          </div>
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
              Unable to load room availability
            </h2>
            <p className="text-sm text-slate-600 max-w-md">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={loadSchedule}
            className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Scheduling Grid */}
      {!isLoading && !errorMessage && (
        <div className="flex flex-col gap-2">
          {bookings.length === 0 && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 flex items-center justify-between gap-2">
              <span>
                No bookings scheduled for {formatDateDisplay(selectedDate)}. All six rooms are
                available—click any upcoming time slot below to book.
              </span>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div
              ref={scrollContainerRef}
              className="overflow-x-auto timeline-scroll relative"
            >
              <div className="w-max min-w-full">
                {/* Timeline Header Row */}
                <div className="flex border-b border-slate-200 bg-slate-50">
                  <div className="sticky left-0 z-20 w-[160px] sm:w-[240px] shrink-0 bg-slate-50 border-r border-slate-200 px-3 sm:px-4 py-3 flex items-center">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Meeting Rooms
                    </span>
                  </div>

                  <div className="relative flex" style={{ width: `${TIMELINE_WIDTH_PX}px` }}>
                    {Array.from({ length: TOTAL_HOURS }).map((_, hour) => (
                      <div
                        key={hour}
                        style={{ width: `${HOUR_WIDTH_PX}px` }}
                        className="shrink-0 border-r border-slate-200 px-2 py-3 text-xs font-medium text-slate-600 select-none"
                      >
                        {`${String(hour).padStart(2, '0')}:00`}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Room Rows */}
                <div className="divide-y divide-slate-200 relative">
                  {rooms.map((room) => {
                    const roomBookings = bookings.filter((b) => b.roomId === room.id);

                    return (
                      <div key={room.id} className="flex group">
                        {/* Sticky Room Info Column */}
                        <div className="sticky left-0 z-20 w-[160px] sm:w-[240px] shrink-0 bg-white border-r border-slate-200 px-3 sm:px-4 py-3 flex flex-col justify-center gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {room.name}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                              <Users className="h-3 w-3 text-slate-500" aria-hidden="true" />
                              {room.capacity}
                            </span>
                          </div>
                          <p
                            className="text-xs text-slate-500 truncate"
                            title={room.equipment.join(', ')}
                          >
                            {room.equipment.join(', ')}
                          </p>
                        </div>

                        {/* 24-Hour Slot Track */}
                        <div
                          className="relative flex h-[78px]"
                          style={{ width: `${TIMELINE_WIDTH_PX}px` }}
                        >
                          {/* Clickable 30-min intervals */}
                          {Array.from({ length: SLOTS_PER_DAY }).map((_, slotIdx) => {
                            const slotStartTime = minutesToTime(slotIdx * 30);
                            const past = isPastDateTime(selectedDate, slotStartTime);
                            const isHourBoundary = slotIdx % 2 === 1;

                            return (
                              <button
                                key={slotIdx}
                                type="button"
                                disabled={past}
                                onClick={() => handleSlotClick(room.id, slotIdx)}
                                title={
                                  past
                                    ? `${room.name} — ${slotStartTime} (Past time)`
                                    : `Book ${room.name} at ${slotStartTime} IST`
                                }
                                aria-label={
                                  past
                                    ? `${room.name} ${slotStartTime} unavailable`
                                    : `Book ${room.name} starting at ${slotStartTime}`
                                }
                                style={{ width: `${HOUR_WIDTH_PX / 2}px` }}
                                className={`h-full shrink-0 border-r ${
                                  isHourBoundary ? 'border-slate-200' : 'border-slate-100'
                                } transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4F46E5] ${
                                  past
                                    ? 'bg-slate-50/90 cursor-not-allowed'
                                    : 'bg-emerald-50/35 hover:bg-emerald-100/75 cursor-pointer'
                                }`}
                              />
                            );
                          })}

                          {/* Current Time Indicator (when viewing today) */}
                          {isViewingToday && (
                            <div
                              aria-hidden="true"
                              style={{ left: `${currentTimeLeftPx}px` }}
                              className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10 pointer-events-none"
                            >
                              <div className="w-2 h-2 rounded-full bg-red-500 -ml-[3px] -mt-0.5" />
                            </div>
                          )}

                          {/* Booked Blocks (supports midnight-crossing bookings) */}
                          {roomBookings.map((booking) => {
                            const clampedStartMs = Math.max(booking.startTime, dayStartMs);
                            const clampedEndMs = Math.min(booking.endTime, dayEndMs);
                            if (clampedEndMs <= clampedStartMs) return null;

                            const startHours = (clampedStartMs - dayStartMs) / 3_600_000;
                            const durationHours = (clampedEndMs - clampedStartMs) / 3_600_000;

                            const leftPx = startHours * HOUR_WIDTH_PX;
                            const widthPx = Math.max(durationHours * HOUR_WIDTH_PX, 28);
                            const isCompact = widthPx < 100;

                            const startLabel = formatTimeInIST(booking.startTime);
                            const endLabel = formatTimeInIST(booking.endTime);

                            return (
                              <div
                                key={booking.id}
                                style={{
                                  left: `${leftPx + 2}px`,
                                  width: `${widthPx - 4}px`,
                                }}
                                title={`${booking.title} (${startLabel}–${endLabel} IST) • ${booking.organiserName}`}
                                className="absolute top-1.5 bottom-1.5 z-10 rounded-md bg-indigo-50 border border-indigo-300 border-l-4 border-l-[#4F46E5] px-2 py-1 flex flex-col justify-center overflow-hidden shadow-2xs"
                              >
                                <p className="text-xs font-semibold text-indigo-950 truncate leading-tight">
                                  {booking.title}
                                </p>
                                {!isCompact && (
                                  <p className="text-[11px] text-indigo-700 truncate leading-tight mt-0.5">
                                    {startLabel}–{endLabel} · {booking.organiserName}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
