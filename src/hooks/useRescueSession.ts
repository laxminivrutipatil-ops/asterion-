import { useCallback, useEffect, useState } from 'react';
import type { RescueDashboardState, RescueSessionInfo } from '../types/rescue';

export function useRescueSession() {
  const [session, setSession] = useState<RescueSessionInfo | null>(null);
  const [dashboard, setDashboard] = useState<RescueDashboardState | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const rescueFetch = useCallback(
    async <T = unknown>(
      url: string,
      options: RequestInit = {}
    ): Promise<T> => {
      if (!session?.token) {
        throw new Error('Rescue officer session expired. Please sign in again.');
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
        dashboard?: RescueDashboardState;
      } & T;

      if (res.status === 401 || res.status === 403) {
        setSession(null);
        setDashboard(null);
        throw new Error(
          payload.error || 'Rescue officer authorization required.'
        );
      }

      if (!res.ok) {
        throw new Error(payload.error || 'Operation failed.');
      }

      if (payload.dashboard) {
        setDashboard(payload.dashboard);
        setSession((prev) =>
          prev ? { ...prev, officer: payload.dashboard!.officer } : prev
        );
      }

      return payload;
    },
    [session?.token]
  );

  const refreshDashboard = useCallback(async () => {
    if (!session?.token) return;
    setDashboardLoading(true);
    try {
      const data = await rescueFetch<RescueDashboardState>(
        '/api/rescue/dashboard'
      );
      setDashboard(data);
      setSession((prev) =>
        prev && data.officer ? { ...prev, officer: data.officer } : prev
      );
      setActionError(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to refresh rescue dispatch data.'
      );
    } finally {
      setDashboardLoading(false);
    }
  }, [session?.token, rescueFetch]);

  useEffect(() => {
    if (!session?.token) return;
    refreshDashboard();
    const timer = window.setInterval(() => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        void refreshDashboard();
      }
    }, 8000);
    return () => window.clearInterval(timer);
  }, [session?.token, refreshDashboard]);

  const login = useCallback(async (email: string, password: string) => {
    setActionError(null);
    const res = await fetch('/api/rescue/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json().catch(() => ({}))) as
      | (RescueSessionInfo & { error?: string })
      | { error?: string };

    if (!res.ok || !('token' in data)) {
      const message = data.error || 'Invalid rescue officer credentials.';
      setActionError(message);
      throw new Error(message);
    }

    setSession(data);
  }, []);

  const rotatePassword = useCallback(
    async (input: {
      email: string;
      currentPassword: string;
      newPassword: string;
    }) => {
      setActionError(null);
      const res = await fetch('/api/rescue/auth/rotate-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as
        | (RescueSessionInfo & { error?: string })
        | { error?: string };

      if (!res.ok || !('token' in data)) {
        const message =
          data.error || 'Failed to update rescue officer password.';
        setActionError(message);
        throw new Error(message);
      }

      setSession(data);
    },
    []
  );

  const changePassword = useCallback(
    async (input: { currentPassword: string; newPassword: string }) => {
      const data = await rescueFetch<RescueSessionInfo>(
        '/api/rescue/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      );
      if (data && 'token' in data) {
        setSession(data);
      }
    },
    [rescueFetch]
  );

  const logout = useCallback(async () => {
    const token = session?.token;
    setSession(null);
    setDashboard(null);
    setActionError(null);
    if (token) {
      try {
        await fetch('/api/rescue/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Best-effort token revocation
      }
    }
  }, [session?.token]);

  return {
    session,
    dashboard,
    setDashboard,
    dashboardLoading,
    actionError,
    setActionError,
    login,
    rotatePassword,
    changePassword,
    logout,
    refreshDashboard,
    rescueFetch,
  };
}
