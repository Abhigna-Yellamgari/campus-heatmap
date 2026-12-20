import { useEffect, useState } from 'react';
import { AdminPortal } from './components/AdminPortal';
import { HomePage } from './components/HomePage';
import { LoginView } from './components/LoginView';
import { StudentPortal } from './components/StudentPortal';
import { WorkerPortal } from './components/WorkerPortal';
import { api, setAuthToken } from './lib/api';
import type { AuthUser, CampusLocation, ComplaintCategory, UserRole } from './types';

export default function App() {
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [locations, setLocations] = useState<CampusLocation[]>([]);
  const [categories, setCategories] = useState<ComplaintCategory[]>([]);
  const [referenceError, setReferenceError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.getLocations(), api.getCategories()])
      .then(([locRes, catRes]) => {
        if (!active) return;
        setLocations(locRes.locations);
        setCategories(catRes.categories);
      })
      .catch((err) => {
        if (active) {
          setReferenceError(err instanceof Error ? err.message : 'Unable to load campus directory.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = (token: string, authenticatedUser: AuthUser) => {
    setAuthToken(token);
    setUser(authenticatedUser);
    setSelectedRole(authenticatedUser.role);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore logout failure when clearing client state.
    }
    setAuthToken(null);
    setUser(null);
    setSelectedRole(null);
  };

  if (referenceError && !user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-xl p-6 space-y-3 text-center">
          <h1 className="font-display text-lg font-bold text-[#0B1F3A]">Unable to Connect</h1>
          <p className="text-sm text-slate-600">{referenceError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (user) {
    if (user.role === 'student') {
      return (
        <StudentPortal
          user={user}
          locations={locations}
          categories={categories}
          onLogout={handleLogout}
        />
      );
    }
    if (user.role === 'admin') {
      return (
        <AdminPortal
          user={user}
          locations={locations}
          categories={categories}
          onLogout={handleLogout}
        />
      );
    }
    return (
      <WorkerPortal
        user={user}
        locations={locations}
        categories={categories}
        onLogout={handleLogout}
      />
    );
  }

  if (selectedRole) {
    return (
      <LoginView
        role={selectedRole}
        onBack={() => setSelectedRole(null)}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return <HomePage onSelectPortal={(role) => setSelectedRole(role)} />;
}
