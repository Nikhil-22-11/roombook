import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { CreateBookingModal } from './components/CreateBookingModal';
import { Navbar, type AppPage } from './components/Navbar';
import { Toast, type ToastMessage } from './components/Toast';
import { DashboardPage, type PrefillBooking } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { fetchCurrentUser, fetchRoomsAvailability, logout } from './services/api';
import type { Room, User } from './types';
import { getNowInIST } from './utils/time';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [bookingPrefill, setBookingPrefill] = useState<PrefillBooking | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now();
    setToast({ id, type, message });
    setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 4000);
  }, []);

  const handleOpenBookingModal = async (prefill?: PrefillBooking) => {
    if (rooms.length === 0) {
      try {
        const data = await fetchRoomsAvailability(getNowInIST().date);
        setRooms(data.rooms);
      } catch {
        // Ignore; modal will still open and handle empty rooms if server is unreachable
      }
    }
    setBookingPrefill(prefill ?? null);
    setIsBookingModalOpen(true);
  };

  const handleUnauthorized = useCallback(() => {
    setUser(null);
    setIsBookingModalOpen(false);
    setActivePage('dashboard');
    showToast('error', 'Your session has expired. Please sign in again.');
  }, [showToast]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      setUser(null);
      setRooms([]);
      setActivePage('dashboard');
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#4F46E5]" aria-label="Checking session" />
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={(loggedInUser) => setUser(loggedInUser)} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Navbar
        user={user}
        activePage={activePage}
        onNavigate={setActivePage}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
      />

      <div className="flex-1">
        {activePage === 'dashboard' ? (
          <DashboardPage
            refreshTrigger={refreshTrigger}
            onRoomsLoaded={setRooms}
            onOpenBookingModal={handleOpenBookingModal}
            onUnauthorized={handleUnauthorized}
          />
        ) : (
          <MyBookingsPage
            user={user}
            refreshTrigger={refreshTrigger}
            onOpenBookingModal={() => handleOpenBookingModal()}
            onBookingCancelled={() => setRefreshTrigger((n) => n + 1)}
            onShowToast={showToast}
            onUnauthorized={handleUnauthorized}
          />
        )}
      </div>

      <CreateBookingModal
        isOpen={isBookingModalOpen}
        user={user}
        rooms={rooms}
        prefill={bookingPrefill}
        onClose={() => setIsBookingModalOpen(false)}
        onBookingCreated={() => {
          setIsBookingModalOpen(false);
          setRefreshTrigger((n) => n + 1);
          showToast('success', 'Meeting room booked successfully.');
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
