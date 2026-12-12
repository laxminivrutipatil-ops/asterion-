import { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import type { AdminAuthStatus } from '../../types/admin';

interface AdminLoginViewProps {
  authStatus: AdminAuthStatus | null;
  loadingStatus: boolean;
  onLogin: (email: string, password: string) => Promise<void>;
  onSetupFirstRun: (email: string, password: string) => Promise<void>;
  onRotatePassword: (input: {
    currentEmail: string;
    currentPassword: string;
    newEmail?: string;
    newPassword: string;
  }) => Promise<void>;
  onReturnToCitizen: () => void;
  onOpenRescue?: () => void;
}

export function AdminLoginView({
  authStatus,
  loadingStatus,
  onLogin,
  onSetupFirstRun,
  onRotatePassword,
  onReturnToCitizen,
  onOpenRescue,
}: AdminLoginViewProps) {
  const [mode, setMode] = useState<'login' | 'create_new_password'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSetupMode = Boolean(authStatus?.needsFirstRunSetup);
  const isCreateNewPasswordMode = !isSetupMode && mode === 'create_new_password';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both administrator email and password.');
      return;
    }

    if (isSetupMode) {
      if (password.length < 8) {
        setErrorMessage('Administrator password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.');
        return;
      }
    }

    if (isCreateNewPasswordMode) {
      if (newPassword.length < 8) {
        setErrorMessage('New password must be at least 8 characters.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMessage('New passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isSetupMode) {
        await onSetupFirstRun(email.trim(), password);
      } else if (isCreateNewPasswordMode) {
        await onRotatePassword({
          currentEmail: email.trim(),
          currentPassword: password,
          newEmail: email.trim(),
          newPassword,
        });
      } else {
        await onLogin(email.trim(), password);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#0B1F3A] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto my-auto space-y-5">
        {/* Top Agency Identity */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <svg
              width="38"
              height="38"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect
                width="36"
                height="36"
                rx="8"
                fill="#122C50"
                stroke="#2DD4BF"
                strokeOpacity="0.5"
                strokeWidth="1.2"
              />
              <path
                d="M18 6.5L8.5 10.6V17.5C8.5 23.8 12.6 29.4 18 31C23.4 29.4 27.5 23.8 27.5 17.5V10.6L18 6.5Z"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M11.5 20.5C13.3 18.8 15.3 18.8 17 20.1C18.7 21.4 20.7 21.4 24.5 19.3"
                stroke="#2DD4BF"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M18 11.5V16.5M15.5 14H20.5"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            <div className="text-white">
              <div className="font-display font-bold text-xl tracking-tight">
                Jeevsetu
              </div>
              <div className="text-xs text-teal-200/90 font-medium">
                Emergency Operations Control Room
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onReturnToCitizen}
            className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Citizen Portal</span>
          </button>
        </div>

        {/* Auth Card */}
        <div className="bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              {isSetupMode ? (
                <UserCheck className="w-5 h-5 text-[#0D9488]" aria-hidden="true" />
              ) : isCreateNewPasswordMode ? (
                <KeyRound className="w-5 h-5 text-[#0D9488]" aria-hidden="true" />
              ) : (
                <Lock className="w-5 h-5 text-[#0B1F3A]" aria-hidden="true" />
              )}
              <div>
                <h1 className="font-display font-bold text-base text-[#0B1F3A]">
                  {loadingStatus
                    ? 'Checking Portal Security...'
                    : isSetupMode
                      ? 'Claim Administrator Account'
                      : isCreateNewPasswordMode
                        ? 'Create New Admin Password'
                        : 'Administrator Sign In'}
                </h1>
                <p className="text-xs text-slate-500">
                  {isSetupMode
                    ? 'First-run setup: configure the primary administrator credentials'
                    : isCreateNewPasswordMode
                      ? 'Verify current credentials to set a new administrator password'
                      : 'Authorized Coastal & Civic Control Room personnel only'}
                </p>
              </div>
            </div>
          </div>

          {/* Mode Toggle when already configured */}
          {!loadingStatus && !isSetupMode && (
            <div className="px-6 pt-4 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                }}
                className={`h-9 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#0B1F3A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('create_new_password');
                  setErrorMessage(null);
                }}
                className={`h-9 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'create_new_password'
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Create New Password
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {isSetupMode && (
              <div className="rounded-lg bg-teal-50 border border-teal-200 p-3 text-xs text-teal-950 leading-relaxed">
                No environment administrator credentials were found. Create the
                authorized administrator email and password now to lock this
                control room.
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-900 flex items-start gap-2"
              >
                <ShieldAlert
                  className="w-4 h-4 text-red-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ops-commander@agency.gov"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/20 focus:border-[#0B1F3A]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isSetupMode
                  ? 'Create Password (min. 8 characters)'
                  : isCreateNewPasswordMode
                    ? 'Current Password'
                    : 'Password'}
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full h-11 pl-3.5 pr-11 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/20 focus:border-[#0B1F3A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {isCreateNewPasswordMode && (
              <div>
                <label
                  htmlFor="admin-new-password"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  New Password (min. 8 characters)
                </label>
                <input
                  id="admin-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new strong password"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 focus:border-[#0D9488]"
                />
              </div>
            )}

            {(isSetupMode || isCreateNewPasswordMode) && (
              <div>
                <label
                  htmlFor="admin-password-confirm"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Confirm {isCreateNewPasswordMode ? 'New ' : ''}Password
                </label>
                <input
                  id="admin-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/20 focus:border-[#0B1F3A]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || loadingStatus}
              className={`w-full min-h-[44px] rounded-lg disabled:opacity-60 text-white font-display font-bold text-sm transition-colors cursor-pointer ${
                isCreateNewPasswordMode
                  ? 'bg-[#0D9488] hover:bg-[#0F766E]'
                  : 'bg-[#0B1F3A] hover:bg-[#132E54]'
              }`}
            >
              {submitting
                ? 'Updating...'
                : isSetupMode
                  ? 'Initialize Administrator Access'
                  : isCreateNewPasswordMode
                    ? 'Save New Password & Sign In'
                    : 'Sign In to Control Room'}
            </button>

            <p className="text-[11px] text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
              {isCreateNewPasswordMode
                ? 'Forgot your current password? Update ADMIN_EMAIL / ADMIN_PASSWORD in Settings → Secrets to reset access securely.'
                : 'Access is restricted strictly to authorized administrator accounts. Rescue officers and citizens cannot access this dashboard.'}
              {onOpenRescue && (
                <button
                  type="button"
                  onClick={onOpenRescue}
                  className="block mt-1.5 font-semibold text-[#0D9488] hover:underline cursor-pointer"
                >
                  Rescue Officer Portal →
                </button>
              )}
            </p>
          </form>
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400 mt-4">
        Jeevsetu Coastal &amp; Civic Emergency Management Authority
      </p>
    </div>
  );
}
