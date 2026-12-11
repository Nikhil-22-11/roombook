import type {
  Booking,
  CreateBookingPayload,
  RoomsAvailabilityResponse,
  User,
} from '../types';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface ErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      'Unable to reach the server. Please check your connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errBody = body as ErrorPayload | null;
    const message =
      errBody?.error?.message || `Request failed with status ${response.status}.`;
    const code = errBody?.error?.code;
    throw new ApiError(message, response.status, code);
  }

  return body as T;
}

export async function login(email: string, password: string): Promise<User> {
  const data = await requestJson<{ user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return data.user;
}

export async function fetchCurrentUser(): Promise<User | null> {
  try {
    const data = await requestJson<{ user: User }>('/api/auth/me');
    return data.user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

export async function logout(): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export async function fetchRoomsAvailability(
  date: string,
  signal?: AbortSignal
): Promise<RoomsAvailabilityResponse> {
  const params = new URLSearchParams({ date });
  return requestJson<RoomsAvailabilityResponse>(`/api/rooms?${params.toString()}`, {
    signal,
  });
}

export async function fetchMyUpcomingBookings(): Promise<Booking[]> {
  const data = await requestJson<{ bookings: Booking[] }>('/api/bookings/me');
  return data.bookings;
}

export async function createBooking(payload: CreateBookingPayload): Promise<Booking> {
  const data = await requestJson<{ booking: Booking }>('/api/bookings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.booking;
}

export async function cancelBooking(bookingId: number): Promise<void> {
  await requestJson<void>(`/api/bookings/${bookingId}`, {
    method: 'DELETE',
  });
}
