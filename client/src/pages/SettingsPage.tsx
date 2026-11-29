import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  Settings as SettingsIcon,
  Mail,
  Lock,
  ArrowLeft,
  Download,
  Sliders,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ExportFormat } from '@algoforge/shared';
import { useUser } from '../hooks/useAuth';
import {
  useUpdateEmail,
  useUpdatePassword,
  useUpdatePreferences,
} from '../hooks/useSettings';
import { useRequestExport, useDownloadExport } from '../hooks/useExport';
import { useUIStore, DensityMode } from '../store/useUIStore';
import { extractApiError } from '../api/client';

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Australia/Sydney',
];

export default function SettingsPage() {
  const [searchParams] = useSearchParams();
  const exportIdParam = searchParams.get('exportId') || undefined;

  const { data: user } = useUser();
  const { density, setDensity } = useUIStore();

  const updatePreferences = useUpdatePreferences();
  const updateEmail = useUpdateEmail();
  const updatePassword = useUpdatePassword();
  const requestExport = useRequestExport();
  const downloadExport = useDownloadExport();

  const [timezone, setTimezone] = useState(
    () => user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(
    Boolean(user?.autoSyncEnabled ?? true)
  );
  const [prefDensity, setPrefDensity] = useState<DensityMode>(density);

  const [email, setEmail] = useState(user?.email || '');
  const [emailPassword, setEmailPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [emailStatus, setEmailStatus] = useState<{ type: 'success' | 'error' | ''; text: string }>({
    type: '',
    text: '',
  });
  const [passwordStatus, setPasswordStatus] = useState<{
    type: 'success' | 'error' | '';
    text: string;
  }>({ type: '', text: '' });

  const [exportFormat, setExportFormat] = useState<ExportFormat>('json');
  const [includeAttempts, setIncludeAttempts] = useState(true);
  const [includeNotes, setIncludeNotes] = useState(true);

  useEffect(() => {
    if (user) {
      if (user.email) setEmail(user.email);
      if (user.timezone) setTimezone(user.timezone);
      if (typeof user.autoSyncEnabled === 'boolean') {
        setAutoSyncEnabled(user.autoSyncEnabled);
      }
    }
  }, [user]);

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    setDensity(prefDensity);
    updatePreferences.mutate(
      {
        timezone,
        autoSyncEnabled,
        density: prefDensity,
      },
      {
        onSuccess: () => toast.success('Preferences saved'),
      }
    );
  };

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setEmailStatus({ type: '', text: '' });
    updateEmail.mutate(
      {
        email: email.trim(),
        currentPassword: emailPassword || undefined,
      },
      {
        onSuccess: () => {
          setEmailPassword('');
          setEmailStatus({ type: 'success', text: 'Email updated successfully.' });
        },
        onError: (err) => {
          setEmailStatus({
            type: 'error',
            text: extractApiError(err, 'Failed to update email.'),
          });
        },
      }
    );
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus({ type: '', text: '' });
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    updatePassword.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          setCurrentPassword('');
          setNewPassword('');
          setConfirmPassword('');
          setPasswordStatus({
            type: 'success',
            text: 'Password updated and other sessions revoked.',
          });
        },
        onError: (err) => {
          setPasswordStatus({
            type: 'error',
            text: extractApiError(err, 'Failed to update password.'),
          });
        },
      }
    );
  };

  const timezones = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      <Helmet>
        <title>Settings — AlgoForge</title>
      </Helmet>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-brand-primary/12 border border-brand-primary/25 text-brand-primary rounded-lg">
            <SettingsIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-text-main tracking-tight">
              Account &amp; Workspace Settings
            </h1>
            <p className="text-xs text-text-muted">
              Manage scheduling timezone, auto-sync, UI density, credentials, and exports.
            </p>
          </div>
        </div>
        <Link to="/app/profile" className="btn-secondary text-xs">
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Profile
        </Link>
      </div>

      {/* Ready Export Download Banner */}
      {exportIdParam && (
        <div className="surface-card p-4 border-success/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
            <span className="text-text-main font-medium">
              Your requested data export is ready to download.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadExport.mutate({
                exportId: exportIdParam,
                format: exportFormat,
              })
            }
            disabled={downloadExport.isPending}
            className="btn-primary text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            {downloadExport.isPending ? 'Downloading...' : 'Download Export'}
          </button>
        </div>
      )}

      {/* Workspace Preferences */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-brand-primary" />
          <h2 className="text-base font-bold text-text-main">
            Workspace Preferences
          </h2>
        </div>

        <form onSubmit={handleSavePreferences} className="space-y-4 max-w-lg">
          <div>
            <label htmlFor="pref-tz" className="input-label">
              Timezone (for contest alerts &amp; morning auto-sync)
            </label>
            <select
              id="pref-tz"
              className="input-field font-mono text-xs"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pref-density" className="input-label">
              Row Density
            </label>
            <select
              id="pref-density"
              className="input-field text-xs"
              value={prefDensity}
              onChange={(e) => setPrefDensity(e.target.value as DensityMode)}
            >
              <option value="comfortable">Comfortable (Default)</option>
              <option value="compact">Compact (High-Density Tables)</option>
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-text-main cursor-pointer">
            <input
              type="checkbox"
              checked={autoSyncEnabled}
              onChange={(e) => setAutoSyncEnabled(e.target.checked)}
            />
            Enable automated background platform sync
          </label>

          <button
            type="submit"
            disabled={updatePreferences.isPending}
            className="btn-primary text-xs"
          >
            {updatePreferences.isPending ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>
      </div>

      {/* Multi-Format Data Export */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Download className="w-4 h-4 text-brand-primary" />
          <h2 className="text-base font-bold text-text-main">Data Export</h2>
        </div>

        <p className="text-xs text-text-muted max-w-xl">
          Generate an asynchronous export of your sheet hierarchy, notes, attempt history, and integrations. You will receive a live notification when the file is ready.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-lg">
          {(
            [
              { id: 'json', label: 'JSON', desc: 'Full backup' },
              { id: 'csv', label: 'CSV', desc: 'Spreadsheet' },
              { id: 'markdown', label: 'Markdown', desc: 'Notes archive' },
              { id: 'anki', label: 'Anki TSV', desc: 'Flashcards' },
            ] as const
          ).map((fmt) => (
            <button
              key={fmt.id}
              type="button"
              onClick={() => setExportFormat(fmt.id)}
              className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                exportFormat === fmt.id
                  ? 'border-brand-primary bg-brand-primary/10'
                  : 'border-border-subtle bg-bg-elevated hover:border-border-strong'
              }`}
            >
              <div className="text-xs font-bold text-text-main">{fmt.label}</div>
              <div className="text-[11px] text-text-muted">{fmt.desc}</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-4 text-xs text-text-main">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeNotes}
              onChange={(e) => setIncludeNotes(e.target.checked)}
            />
            Include notes
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAttempts}
              onChange={(e) => setIncludeAttempts(e.target.checked)}
            />
            Include SM-2 attempt logs
          </label>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() =>
              requestExport.mutate({
                format: exportFormat,
                includeAttempts,
                includeNotes,
              })
            }
            disabled={requestExport.isPending}
            className="btn-primary text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            {requestExport.isPending
              ? 'Queueing Export...'
              : `Export as ${exportFormat.toUpperCase()}`}
          </button>

          {exportIdParam && (
            <button
              type="button"
              onClick={() =>
                downloadExport.mutate({
                  exportId: exportIdParam,
                  format: exportFormat,
                })
              }
              disabled={downloadExport.isPending}
              className="btn-secondary text-xs"
            >
              Download Latest File
            </button>
          )}
        </div>
      </div>

      {/* Change Email */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-brand-primary" />
          <h2 className="text-base font-bold text-text-main">Change Email</h2>
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4 max-w-md">
          {emailStatus.text && (
            <div
              role="status"
              className={`p-3 rounded-lg text-xs border ${
                emailStatus.type === 'error'
                  ? 'bg-danger/10 text-danger border-danger/25'
                  : 'bg-success/10 text-success border-success/25'
              }`}
            >
              {emailStatus.text}
            </div>
          )}

          <div>
            <label htmlFor="set-email" className="input-label">
              New Email Address
            </label>
            <input
              id="set-email"
              type="email"
              required
              className="input-field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="set-email-pw" className="input-label">
              Current Password (Required to Confirm)
            </label>
            <input
              id="set-email-pw"
              type="password"
              required
              className="input-field"
              value={emailPassword}
              onChange={(e) => setEmailPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={updateEmail.isPending || email.trim() === user?.email}
            className="btn-primary text-xs"
          >
            {updateEmail.isPending ? 'Updating...' : 'Update Email'}
          </button>
        </form>
      </div>

      {/* Change Password */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-brand-primary" />
          <h2 className="text-base font-bold text-text-main">Change Password</h2>
        </div>

        <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
          {passwordStatus.text && (
            <div
              role="status"
              className={`p-3 rounded-lg text-xs border ${
                passwordStatus.type === 'error'
                  ? 'bg-danger/10 text-danger border-danger/25'
                  : 'bg-success/10 text-success border-success/25'
              }`}
            >
              {passwordStatus.text}
            </div>
          )}

          <div>
            <label htmlFor="cur-pw" className="input-label">
              Current Password
            </label>
            <input
              id="cur-pw"
              type="password"
              required
              className="input-field"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="new-pw" className="input-label">
              New Password
            </label>
            <input
              id="new-pw"
              type="password"
              required
              minLength={8}
              className="input-field"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <p className="text-[11px] text-text-muted mt-1">
              At least 8 characters with 1 letter and 1 number.
            </p>
          </div>

          <div>
            <label htmlFor="conf-pw" className="input-label">
              Confirm New Password
            </label>
            <input
              id="conf-pw"
              type="password"
              required
              className="input-field"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={updatePassword.isPending}
            className="btn-primary text-xs"
          >
            {updatePassword.isPending ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
