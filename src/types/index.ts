export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Room {
  id: number;
  name: string;
  capacity: number;
  equipment: string[];
}

export interface Booking {
  id: number;
  roomId: number;
  roomName: string;
  organiserId: number;
  organiserName: string;
  title: string;
  /** UTC Unix timestamp in milliseconds */
  startTime: number;
  /** UTC Unix timestamp in milliseconds */
  endTime: number;
  createdAt: number;
}

export interface CreateBookingPayload {
  roomId: number;
  title: string;
  /** ISO 8601 timestamp with timezone offset */
  startTime: string;
  /** ISO 8601 timestamp with timezone offset */
  endTime: string;
}

export interface RoomsAvailabilityResponse {
  date: string;
  rooms: Room[];
  bookings: Booking[];
}
