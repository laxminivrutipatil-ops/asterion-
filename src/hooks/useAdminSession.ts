import { useCallback, useEffect, useState } from 'react';
import type {
  AdminAuthStatus,
  AdminDashboardState,
  AdminSessionInfo,
} from '../types/admin';

export function useAdminSession() {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [session, setSession] = useState<AdminSessionInfo | null>(null);
  const [dashboard, setDashboard] = useState<AdminDashboardState | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadAuthStatus = useCallback(async () => {
    setAuthStatusLoading(true);
    try {
      const res = await fetch('/api/admin/auth/status');
      if (res.ok) {
        const data = (await res.json()) as AdminAuthStatus;
        setAuthStatus(data);
      }
    } catch {
      // Transient error
    } finally {
      setAuthStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  const adminFetch = useCallback(
    async <T = unknown>(
      url: string,
      options: RequestInit = {}
    ): Promise<T> => {
      if (!session?.token) {
        throw new Error('Administrator session expired. Please sign in again.');
      }

      const headers = new Headers(options.headers);
      headers.set('Authorization', `Bearer ${session.token}`);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(url, {
        ...options,
        headers,
      });

      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        dashboard?: AdminDashboardState;
      } & T;

      if (res.status === 401 || res.status === 403) {
        setSession(null);
        setDashboard(null);
        throw new Error(
          payload.error || 'Administrator authorization required.'
        );
      }

      if (!res.ok) {
        throw new Error(payload.error || 'Operation failed.');
      }

      if (payload.dashboard) {
        setDashboard(payload.dashboard);
      }

      return payload;
    },
    [session?.token]
  );

  const refreshDashboard = useCallback(async () => {
    if (!session?.token) return;
    setDashboardLoading(true);
    try {
      const data = await adminFetch<AdminDashboardState>('/api/admin/dashboard');
      setDashboard(data);
      setActionError(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to refresh dashboard.'
      );
    } finally {
      setDashboardLoading(false);
    }
  }, [session?.token, adminFetch]);

  useEffect(() => {
    if (!session?.token) return;
    refreshDashboard();
    const timer = window.setInterval(refreshDashboard, 10000);
    return () => window.clearInterval(timer);
  }, [session?.token, refreshDashboard]);

  const setupFirstRunAdmin = useCallback(
    async (email: string, password: string) => {
      setActionError(null);
      const res = await fetch('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as
        | (AdminSessionInfo & { error?: string })
        | { error?: string };

      if (!res.ok || !('token' in data)) {
        const message = data.error || 'Failed to complete administrator setup.';
        setActionError(message);
        throw new Error(message);
      }

      setSession(data);
      setAuthStatus({
        configured: true,
        needsFirstRunSetup: false,
        envConfigured: false,
      });
    },
    []
  );

  const login = useCallback(async (email: string, password: string) => {
    setActionError(null);
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json().catch(() => ({}))) as
      | (AdminSessionInfo & { error?: string })
      | { error?: string };

    if (!res.ok || !('token' in data)) {
      const message = data.error || 'Invalid administrator credentials.';
      setActionError(message);
      throw new Error(message);
    }

    setSession(data);
  }, []);

  const rotatePassword = useCallback(
    async (input: {
      currentEmail: string;
      currentPassword: string;
      newEmail?: string;
      newPassword: string;
    }) => {
      setActionError(null);
      const res = await fetch('/api/admin/auth/rotate-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as
        | (AdminSessionInfo & { error?: string })
        | { error?: string };

      if (!res.ok || !('token' in data)) {
        const message = data.error || 'Failed to update administrator password.';
        setActionError(message);
        throw new Error(message);
      }

      setSession(data);
    },
    []
  );

  const changePassword = useCallback(
    async (input: {
      currentPassword: string;
      newEmail?: string;
      newPassword: string;
    }) => {
      const data = await adminFetch<AdminSessionInfo>(
        '/api/admin/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      );
      if (data && 'token' in data) {
        setSession(data);
      }
    },
    [adminFetch]
  );

  const logout = useCallback(async () => {
    const token = session?.token;
    setSession(null);
    setDashboard(null);
    setActionError(null);
    if (token) {
      try {
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Best-effort server token revocation
      }
    }
  }, [session?.token]);

  return {
    authStatus,
    authStatusLoading,
    session,
    dashboard,
    dashboardLoading,
    actionError,
    setActionError,
    setupFirstRunAdmin,
    login,
    rotatePassword,
    changePassword,
    logout,
    refreshDashboard,
    adminFetch,
  };
}
