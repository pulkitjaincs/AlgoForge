import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Link as LinkIcon,
  Save,
  Globe,
  Lock,
  Settings as SettingsIcon,
  ArrowRight,
  Copy,
  Check,
  Pin,
} from 'lucide-react';
import { toast } from 'sonner';
import { UpdateProfileInput } from '@algoforge/shared';
import { usersApi } from '../api/users';
import { useUser } from '../hooks/useAuth';
import { useMySheets } from '../hooks/useSheets';

export default function ProfilePage() {
  const { data: user } = useUser();
  const { data: mySheets = [] } = useMySheets();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState({
    username: '',
    headline: '',
    targetRole: '',
    bio: '',
    avatarUrl: '',
    isProfilePublic: false,
    pinnedSheetIds: [] as string[],
  });

  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'unavailable' | 'error'
  >('idle');
  const [copiedSvg, setCopiedSvg] = useState(false);

  useEffect(() => {
    if (user) {
      setFormData({
        username: user.username || '',
        headline: user.headline || '',
        targetRole: user.targetRole || '',
        bio: user.bio || '',
        avatarUrl: user.avatarUrl || '',
        isProfilePublic: Boolean(user.isProfilePublic),
        pinnedSheetIds: Array.isArray(user.pinnedSheetIds) ? user.pinnedSheetIds : [],
      });
    }
  }, [user]);

  const checkUsername = async () => {
    if (!formData.username || formData.username === user?.username) {
      setUsernameStatus('idle');
      return;
    }
    setUsernameStatus('checking');
    try {
      const res = await usersApi.checkUsername(formData.username);
      setUsernameStatus(res.available ? 'available' : 'unavailable');
    } catch {
      setUsernameStatus('error');
    }
  };

  const updateProfile = useMutation({
    mutationFn: (data: UpdateProfileInput) => usersApi.updateProfile(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user'] });
      if (formData.username) {
        queryClient.invalidateQueries({ queryKey: ['publicProfile', formData.username] });
      }
      toast.success('Profile updated');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile.mutate({
      username: formData.username.trim() || undefined,
      headline: formData.headline.trim() || null,
      targetRole: formData.targetRole.trim() || null,
      bio: formData.bio,
      avatarUrl: formData.avatarUrl.trim(),
      isProfilePublic: formData.isProfilePublic,
      pinnedSheetIds: formData.pinnedSheetIds,
    });
  };

  if (!user) return null;

  const publicSheets = mySheets.filter((s: any) => s.isPublic !== false);
  const badgeMarkdown = user.username
    ? `![AlgoForge Stats](${window.location.origin}${usersApi.getCardSvgUrl(user.username)})`
    : '';

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      <Helmet>
        <title>Profile — AlgoForge</title>
      </Helmet>

      <div>
        <h1 className="text-2xl font-bold text-text-main tracking-tight">Profile</h1>
        <p className="text-xs text-text-muted mt-0.5">
          Configure your public portfolio, headline, pinned sheets, and GitHub README card.
        </p>
      </div>

      <div className="surface-card p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Avatar Summary */}
          <div className="flex flex-col sm:flex-row items-center gap-5 pb-5 border-b border-border-subtle">
            {formData.avatarUrl ? (
              <img
                src={formData.avatarUrl}
                alt={user.name || 'Avatar'}
                loading="lazy"
                className="w-20 h-20 rounded-full bg-bg-elevated border border-border-subtle object-cover shrink-0"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-brand-primary/15 text-brand-primary flex items-center justify-center text-3xl font-bold border border-brand-primary/25 shrink-0">
                {user.name?.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="flex-1 min-w-0 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h2 className="text-xl font-bold text-text-main">{user.name}</h2>
                {user.username && (
                  <span className="text-xs font-mono font-semibold text-brand-primary bg-brand-primary/12 px-2 py-0.5 rounded border border-brand-primary/25">
                    @{user.username}
                  </span>
                )}
              </div>
              <p className="text-xs text-text-muted mt-0.5">{user.email}</p>
              {user.createdAt && (
                <p className="text-[11px] font-mono text-text-muted mt-2">
                  Member since {new Date(user.createdAt).toLocaleDateString()}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="prof-avatar" className="input-label">
                Avatar URL
              </label>
              <input
                id="prof-avatar"
                type="url"
                className="input-field"
                placeholder="https://example.com/avatar.jpg"
                value={formData.avatarUrl}
                onChange={(e) => setFormData({ ...formData, avatarUrl: e.target.value })}
              />
            </div>

            <div>
              <label htmlFor="prof-username" className="input-label">
                Username
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">
                    @
                  </span>
                  <input
                    id="prof-username"
                    type="text"
                    className={`input-field pl-7 font-mono ${
                      usernameStatus === 'available'
                        ? 'border-success'
                        : usernameStatus === 'unavailable'
                          ? 'border-danger'
                          : ''
                    }`}
                    placeholder="johndoe"
                    value={formData.username}
                    onChange={(e) => {
                      setFormData({ ...formData, username: e.target.value });
                      setUsernameStatus('idle');
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={checkUsername}
                  disabled={
                    usernameStatus === 'checking' ||
                    !formData.username ||
                    formData.username === user.username
                  }
                  className="btn-secondary text-xs shrink-0"
                >
                  {usernameStatus === 'checking' ? 'Checking...' : 'Check'}
                </button>
              </div>
              {usernameStatus === 'available' && (
                <p className="text-xs text-success mt-1">Username is available.</p>
              )}
              {usernameStatus === 'unavailable' && (
                <p className="text-xs text-danger mt-1">Username is already taken.</p>
              )}
              {usernameStatus === 'error' && (
                <p className="text-xs text-danger mt-1">Error checking username.</p>
              )}
            </div>

            <div>
              <label htmlFor="prof-role" className="input-label">
                Target Role
              </label>
              <input
                id="prof-role"
                type="text"
                className="input-field"
                placeholder="e.g. Backend SDE-2"
                value={formData.targetRole}
                onChange={(e) => setFormData({ ...formData, targetRole: e.target.value })}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="prof-headline" className="input-label">
                Headline
              </label>
              <input
                id="prof-headline"
                type="text"
                maxLength={160}
                className="input-field"
                placeholder="e.g. Competitive programmer & distributed systems enthusiast"
                value={formData.headline}
                onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="prof-bio" className="input-label">
                Bio
              </label>
              <textarea
                id="prof-bio"
                className="input-field min-h-[90px] resize-none"
                placeholder="Share your preparation goals or stack..."
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
              />
            </div>

            {/* Pinned Public Sheets */}
            {publicSheets.length > 0 && (
              <div className="md:col-span-2 space-y-2">
                <label className="input-label flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5" />
                  Pinned Public Sheets (up to 6)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {publicSheets.map((s: any) => {
                    const checked = formData.pinnedSheetIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className="flex items-center gap-2 p-2.5 rounded-lg bg-bg-elevated border border-border-subtle text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            if (checked) {
                              setFormData({
                                ...formData,
                                pinnedSheetIds: formData.pinnedSheetIds.filter((id) => id !== s.id),
                              });
                            } else if (formData.pinnedSheetIds.length < 6) {
                              setFormData({
                                ...formData,
                                pinnedSheetIds: [...formData.pinnedSheetIds, s.id],
                              });
                            }
                          }}
                        />
                        <span className="truncate text-text-main font-medium">{s.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Public Profile Visibility Toggle */}
            <div className="md:col-span-2 p-4 bg-bg-elevated border border-border-subtle rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {formData.isProfilePublic ? (
                    <Globe className="w-4 h-4 text-brand-primary" />
                  ) : (
                    <Lock className="w-4 h-4 text-text-muted" />
                  )}
                  <h3 className="text-sm font-semibold text-text-main">
                    Public Portfolio Visibility
                  </h3>
                </div>
                {user.isProfilePublic && user.username ? (
                  <Link
                    to={`/u/${encodeURIComponent(user.username)}`}
                    className="text-xs text-brand-primary hover:underline inline-flex items-center gap-1"
                  >
                    <LinkIcon className="w-3 h-3" />
                    View public profile (/u/{user.username})
                  </Link>
                ) : (
                  <p className="text-xs text-text-muted">
                    Enable and set a username to unlock your shareable profile &amp; README SVG card.
                  </p>
                )}
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  aria-label="Enable public profile"
                  className="sr-only peer"
                  checked={formData.isProfilePublic}
                  onChange={(e) =>
                    setFormData({ ...formData, isProfilePublic: e.target.checked })
                  }
                />
                <div className="w-11 h-6 bg-bg-overlay border border-border-strong rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-primary" />
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-border-subtle">
            <button
              type="submit"
              disabled={updateProfile.isPending}
              className="btn-primary text-xs"
            >
              <Save className="w-3.5 h-3.5" />
              {updateProfile.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Embeddable GitHub README Card */}
      {user.isProfilePublic && user.username && (
        <div className="surface-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-text-main">
                GitHub README Stats Badge
              </h3>
              <p className="text-xs text-text-muted">
                Embed live AlgoForge + platform stats directly in your GitHub profile README.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(badgeMarkdown);
                setCopiedSvg(true);
                toast.success('Markdown snippet copied');
                setTimeout(() => setCopiedSvg(false), 2000);
              }}
              className="btn-secondary text-xs shrink-0"
            >
              {copiedSvg ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
              Copy Markdown
            </button>
          </div>
          <code className="block p-3 rounded-lg bg-bg-elevated border border-border-subtle text-xs font-mono text-text-main overflow-x-auto">
            {badgeMarkdown}
          </code>
        </div>
      )}

      {/* Security Settings Link */}
      <div className="surface-card p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-brand-primary/12 text-brand-primary border border-brand-primary/25 shrink-0">
            <SettingsIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text-main">
              Workspace Preferences, Security &amp; Exports
            </h3>
            <p className="text-xs text-text-muted">
              Configure timezone, auto-sync, density, email/password, and JSON/CSV/Markdown/Anki exports.
            </p>
          </div>
        </div>
        <Link to="/app/settings" className="btn-secondary text-xs shrink-0">
          Open Settings
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
