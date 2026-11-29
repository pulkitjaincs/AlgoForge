import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  Users,
  Plus,
  Hash,
  Copy,
  Check,
  LogOut,
  Loader2,
  Trophy,
  Flame,
  Activity,
  Timer,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useMyGroups,
  useCreateGroup,
  useJoinGroup,
  useGroupDetail,
  useLeaveGroup,
  useLeaderboard,
  useGroupFeed,
  useCreateChallenge,
} from '../hooks/useGroups';
import { useCreateRoom, useJoinRoom } from '../hooks/useRooms';
import { useTopics } from '../hooks/useTopics';
import { extractApiError } from '../api/client';
import { formatRelativeTime } from '../utils/date';
import { Modal } from '../components/shared/Modal';

type DetailTab = 'leaderboard' | 'challenges' | 'feed' | 'rooms';

export default function GroupsPage() {
  const navigate = useNavigate();
  const myGroupsQuery = useMyGroups();
  const createGroup = useCreateGroup();
  const joinGroup = useJoinGroup();
  const leaveGroup = useLeaveGroup();
  const createRoom = useCreateRoom();
  const joinRoom = useJoinRoom();
  const { data: topics = [] } = useTopics('');

  const groups: any[] = useMemo(() => myGroupsQuery.data || [], [myGroupsQuery.data]);

  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<DetailTab>('leaderboard');

  const [lbWindow, setLbWindow] = useState<'7d' | '30d' | 'all'>('7d');
  const [lbSource, setLbSource] = useState<'combined' | 'local'>('combined');

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isChallengeModalOpen, setIsChallengeModalOpen] = useState(false);
  const [isCreateRoomModalOpen, setIsCreateRoomModalOpen] = useState(false);

  const [newGroupName, setNewGroupName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [challengeForm, setChallengeForm] = useState(() => ({
    title: '',
    metric: 'solved_count' as 'solved_count' | 'weighted_score' | 'streak_days' | 'revision_count',
    targetValue: 10,
    endsAt: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
  }));

  const [roomForm, setRoomForm] = useState({
    title: 'Evening Mock Sprint',
    durationMinutes: 60,
    questionIds: [] as string[],
  });

  // Select first group automatically when available
  useEffect(() => {
    if (!selectedGroupId && groups.length > 0) {
      setSelectedGroupId(groups[0].id);
    } else if (
      selectedGroupId &&
      groups.length > 0 &&
      !groups.some((g) => g.id === selectedGroupId)
    ) {
      setSelectedGroupId(groups[0].id);
    }
  }, [groups, selectedGroupId]);

  // Reset active tab when switching groups
  useEffect(() => {
    setActiveTab('leaderboard');
  }, [selectedGroupId]);

  const groupDetailQuery = useGroupDetail(selectedGroupId);
  const leaderboardQuery = useLeaderboard(selectedGroupId, {
    window: lbWindow,
    source: lbSource,
  });
  const feedQuery = useGroupFeed(selectedGroupId);
  const createChallenge = useCreateChallenge(selectedGroupId);

  const availableQuestions = useMemo(() => {
    const out: Array<{ id: string; title: string; difficulty?: string }> = [];
    topics.forEach((t) => {
      (t.questions || []).forEach((q) =>
        out.push({ id: q.id, title: q.title, difficulty: q.difficulty })
      );
      (t.subTopics || []).forEach((st) =>
        (st.questions || []).forEach((q) =>
          out.push({ id: q.id, title: q.title, difficulty: q.difficulty })
        )
      );
    });
    return out;
  }, [topics]);

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success('Invite code copied');
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    createGroup.mutate(
      { name: newGroupName.trim() },
      {
        onSuccess: (created) => {
          setIsCreateModalOpen(false);
          setNewGroupName('');
          if (created?.id) setSelectedGroupId(created.id);
          toast.success('Study group created');
        },
      }
    );
  };

  const handleJoinGroup = (e: React.FormEvent) => {
    e.preventDefault();
    joinGroup.mutate(
      { inviteCode: inviteCode.trim() },
      {
        onSuccess: (joined) => {
          setIsJoinModalOpen(false);
          setInviteCode('');
          if (joined?.id) setSelectedGroupId(joined.id);
          toast.success('Joined study group');
        },
      }
    );
  };

  const handleConfirmLeave = () => {
    if (!selectedGroupId) return;
    leaveGroup.mutate(selectedGroupId, {
      onSuccess: () => {
        setSelectedGroupId('');
        setIsLeaveModalOpen(false);
        toast.success('Left group');
      },
    });
  };

  const handleCreateChallenge = (e: React.FormEvent) => {
    e.preventDefault();
    createChallenge.mutate(
      {
        title: challengeForm.title.trim(),
        metric: challengeForm.metric,
        targetValue: Number(challengeForm.targetValue) || 10,
        endsAt: new Date(`${challengeForm.endsAt}T23:59:59Z`).toISOString(),
      },
      {
        onSuccess: () => {
          setIsChallengeModalOpen(false);
          setChallengeForm({ ...challengeForm, title: '' });
        },
      }
    );
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (roomForm.questionIds.length === 0) {
      toast.error('Select at least 1 problem from your sheet');
      return;
    }
    createRoom.mutate(
      {
        title: roomForm.title.trim(),
        groupId: selectedGroupId || undefined,
        durationMinutes: Number(roomForm.durationMinutes) || 60,
        questionIds: roomForm.questionIds,
      },
      {
        onSuccess: (room) => {
          setIsCreateRoomModalOpen(false);
          navigate(`/app/rooms/${room.id}`);
        },
      }
    );
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCodeInput.trim()) return;
    joinRoom.mutate(roomCodeInput.trim(), {
      onSuccess: (room) => {
        navigate(`/app/rooms/${room.id}`);
      },
    });
  };

  const groupDetail = groupDetailQuery.data;
  const rawFeed = feedQuery.data as any;
  const activities: any[] = Array.isArray(rawFeed)
    ? rawFeed
    : rawFeed?.activities || [];
  const challenges: any[] = Array.isArray(rawFeed)
    ? []
    : rawFeed?.challenges || [];

  return (
    <div className="space-y-6 animate-fade-in">
      <Helmet>
        <title>Study Groups &amp; Rooms — AlgoForge</title>
      </Helmet>

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight">
            Study Groups &amp; Mock Rooms
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Weighted multi-platform leaderboards, weekly challenges, and real-time mock interview sprints.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsJoinModalOpen(true)}
            className="btn-secondary text-xs"
          >
            <Hash className="w-3.5 h-3.5" />
            Join Group
          </button>
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="btn-primary text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Group
          </button>
        </div>
      </div>

      {/* Main Content */}
      {myGroupsQuery.isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 surface-card h-64 animate-pulse" />
          <div className="lg:col-span-8 surface-card h-96 animate-pulse" />
        </div>
      ) : myGroupsQuery.isError ? (
        <div className="surface-card p-6 border-danger/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0" />
            <div>
              <p className="text-sm font-semibold text-text-main">
                Failed to load study groups
              </p>
              <p className="text-xs text-text-muted">
                {extractApiError(myGroupsQuery.error)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => myGroupsQuery.refetch()}
            className="btn-secondary text-xs"
          >
            Retry
          </button>
        </div>
      ) : groups.length === 0 ? (
        <div className="surface-card text-center py-14 px-6 space-y-4">
          <div className="w-12 h-12 rounded-xl bg-brand-primary/12 border border-brand-primary/25 flex items-center justify-center mx-auto">
            <Users className="w-6 h-6 text-brand-primary" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-text-main">
              You are not in any study groups yet
            </h2>
            <p className="text-xs text-text-muted max-w-md mx-auto mt-1">
              Create a group to track weekly solve deltas with peers, or launch a solo/peer mock sprint room.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="btn-primary text-xs"
            >
              Create Group
            </button>
            <button
              type="button"
              onClick={() => setIsJoinModalOpen(true)}
              className="btn-secondary text-xs"
            >
              Join via Invite Code
            </button>
            <button
              type="button"
              onClick={() => setIsCreateRoomModalOpen(true)}
              className="btn-secondary text-xs"
            >
              Start Mock Sprint Room
            </button>
          </div>
        </div>
      ) : (
        /* Split-Pane Master-Detail Layout */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Pane: My Groups List */}
          <div className="lg:col-span-4 space-y-2.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-text-muted px-1">
              My Groups ({groups.length})
            </h2>
            {groups.map((group: any) => {
              const selected = group.id === selectedGroupId;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setSelectedGroupId(group.id)}
                  className={`w-full text-left surface-card p-4 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                    selected
                      ? 'border-brand-primary bg-brand-primary/8'
                      : 'hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-brand-primary/15 text-brand-primary flex items-center justify-center font-bold text-sm shrink-0">
                      {group.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text-main truncate">
                        {group.name}
                      </p>
                      <p className="text-[11px] font-mono text-text-muted tabular-nums">
                        {group._count?.members || 1} members · {group.inviteCode}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Pane: Group Invite Bar + Detail Tabs */}
          <div className="lg:col-span-8 surface-card p-5 space-y-5">
            {groupDetailQuery.isLoading || !groupDetail ? (
              <div className="py-16 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-brand-primary" />
              </div>
            ) : (
              <>
                {/* Invite Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-subtle">
                  <div>
                    <h2 className="text-xl font-bold text-text-main">
                      {groupDetail.name}
                    </h2>
                    <p className="text-xs text-text-muted mt-0.5 tabular-nums">
                      {groupDetail.members?.length || 0} active members
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyCode(groupDetail.inviteCode)}
                      className="btn-secondary text-xs py-1.5 px-3 font-mono"
                    >
                      {copiedCode === groupDetail.inviteCode ? (
                        <Check className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {groupDetail.inviteCode}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsLeaveModalOpen(true)}
                      className="btn-secondary-danger text-xs py-1.5 px-3"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Leave
                    </button>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap items-center gap-1 border-b border-border-subtle">
                  {[
                    { id: 'leaderboard' as const, label: 'Leaderboard', icon: Trophy },
                    { id: 'challenges' as const, label: 'Weekly Challenges', icon: Flame },
                    { id: 'feed' as const, label: 'Activity Feed', icon: Activity },
                    { id: 'rooms' as const, label: 'Study Rooms', icon: Timer },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                          active
                            ? 'border-brand-primary text-brand-primary'
                            : 'border-transparent text-text-muted hover:text-text-main'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Tab 1: Leaderboard */}
                {activeTab === 'leaderboard' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg border border-border-subtle bg-bg-elevated p-0.5 text-xs">
                        {(['7d', '30d', 'all'] as const).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setLbWindow(w)}
                            className={`px-2.5 py-1 rounded-md font-mono cursor-pointer ${
                              lbWindow === w
                                ? 'bg-bg-surface text-text-main font-semibold shadow-xs'
                                : 'text-text-muted'
                            }`}
                          >
                            {w.toUpperCase()}
                          </button>
                        ))}
                      </div>

                      <div className="inline-flex rounded-lg border border-border-subtle bg-bg-elevated p-0.5 text-xs">
                        {[
                          { id: 'combined' as const, label: 'Combined' },
                          { id: 'local' as const, label: 'Local Sheet' },
                        ].map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setLbSource(s.id)}
                            className={`px-2.5 py-1 rounded-md cursor-pointer ${
                              lbSource === s.id
                                ? 'bg-bg-surface text-text-main font-semibold shadow-xs'
                                : 'text-text-muted'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {leaderboardQuery.isLoading ? (
                      <div className="py-10 flex justify-center">
                        <Loader2 className="w-5 h-5 animate-spin text-brand-primary" />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {(leaderboardQuery.data || []).map((row: any, idx: number) => (
                          <div
                            key={row.id}
                            className="p-3 rounded-lg bg-bg-elevated border border-border-subtle flex items-center justify-between gap-3 tabular-nums"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-6 text-center font-mono text-xs font-bold text-text-muted">
                                #{idx + 1}
                              </span>
                              <div className="w-8 h-8 rounded-full bg-brand-primary/15 text-brand-primary flex items-center justify-center font-bold text-xs shrink-0">
                                {(row.name || 'U').charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-text-main truncate">
                                  {row.name}
                                </p>
                                <p className="text-[11px] font-mono text-text-muted truncate">
                                  @{row.username || 'user'} · {row.solveStreak ?? 0}d streak
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <p className="text-sm font-bold font-mono text-brand-primary">
                                {row.weightedScore ?? row.solvedThisWeek ?? 0} pts
                              </p>
                              <p className="text-[11px] font-mono text-text-muted">
                                {row.totalSolved ?? row.solvedThisWeek ?? 0} solved
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 2: Weekly Challenges */}
                {activeTab === 'challenges' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-text-muted">
                        Shared group milestones to keep everyone accountable.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsChallengeModalOpen(true)}
                        className="btn-primary text-xs py-1.5 px-3"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        New Challenge
                      </button>
                    </div>

                    {challenges.length === 0 ? (
                      <p className="text-xs text-text-muted p-6 text-center border border-dashed border-border-subtle rounded-lg">
                        No active weekly challenges yet. Launch one for your group.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {challenges.map((ch: any) => (
                          <div
                            key={ch.id}
                            className="p-3.5 rounded-lg bg-bg-elevated border border-border-subtle flex items-center justify-between gap-3"
                          >
                            <div>
                              <p className="text-sm font-semibold text-text-main">
                                {ch.title}
                              </p>
                              <p className="text-xs font-mono text-text-muted tabular-nums">
                                Target: {ch.targetValue} ({ch.metric.replace(/_/g, ' ')}) · Ends{' '}
                                {new Date(ch.endsAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 3: Activity Feed */}
                {activeTab === 'feed' && (
                  <div className="space-y-2.5">
                    {feedQuery.isLoading ? (
                      <div className="py-10 flex justify-center">
                        <Loader2 className="w-5 h-5 animate-spin text-brand-primary" />
                      </div>
                    ) : activities.length === 0 ? (
                      <p className="text-xs text-text-muted p-6 text-center border border-dashed border-border-subtle rounded-lg">
                        No recent group activity yet.
                      </p>
                    ) : (
                      activities.map((act: any) => (
                        <div
                          key={act.id}
                          className="p-3 rounded-lg bg-bg-elevated border border-border-subtle flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-text-main">
                              {act.user?.name || 'Member'}
                            </span>{' '}
                            <span className="text-text-muted">
                              {act.type?.replace(/_/g, ' ')}
                              {act.payload?.title ? `: ${act.payload.title}` : ''}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-text-muted shrink-0">
                            {formatRelativeTime(act.createdAt)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Tab 4: Study Rooms */}
                {activeTab === 'rooms' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-bg-elevated border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-text-main">
                          Timed Mock Sprint Arena
                        </h3>
                        <p className="text-xs text-text-muted">
                          Launch a synchronized WebSocket sprint using questions from your sheet.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsCreateRoomModalOpen(true)}
                        className="btn-primary text-xs shrink-0"
                      >
                        <Timer className="w-3.5 h-3.5" />
                        Create Study Room
                      </button>
                    </div>

                    <form onSubmit={handleJoinRoom} className="flex gap-2">
                      <input
                        type="text"
                        className="input-field font-mono text-xs"
                        placeholder="Enter room invite code (e.g. A1B2C3D4)..."
                        value={roomCodeInput}
                        onChange={(e) => setRoomCodeInput(e.target.value)}
                      />
                      <button
                        type="submit"
                        disabled={joinRoom.isPending}
                        className="btn-secondary text-xs shrink-0"
                      >
                        Join Room
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create Study Group"
      >
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div>
            <label htmlFor="grp-name" className="input-label">
              Group Name
            </label>
            <input
              id="grp-name"
              type="text"
              required
              className="input-field"
              placeholder="e.g. Systems Prep Crew"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createGroup.isPending}
              className="btn-primary"
            >
              Create Group
            </button>
          </div>
        </form>
      </Modal>

      {/* Join Group Modal */}
      <Modal
        isOpen={isJoinModalOpen}
        onClose={() => setIsJoinModalOpen(false)}
        title="Join Study Group"
      >
        <form onSubmit={handleJoinGroup} className="space-y-4">
          <div>
            <label htmlFor="grp-code" className="input-label">
              Invite Code
            </label>
            <input
              id="grp-code"
              type="text"
              required
              className="input-field font-mono"
              placeholder="Enter invite code"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsJoinModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={joinGroup.isPending} className="btn-primary">
              Join Group
            </button>
          </div>
        </form>
      </Modal>

      {/* Leave Group Modal */}
      <Modal
        isOpen={isLeaveModalOpen}
        onClose={() => setIsLeaveModalOpen(false)}
        title="Leave Group"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-muted">
            Are you sure you want to leave this group? You will need an invite code to rejoin.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsLeaveModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmLeave}
              disabled={leaveGroup.isPending}
              className="btn-primary-danger"
            >
              Leave Group
            </button>
          </div>
        </div>
      </Modal>

      {/* Create Challenge Modal */}
      <Modal
        isOpen={isChallengeModalOpen}
        onClose={() => setIsChallengeModalOpen(false)}
        title="Create Weekly Challenge"
      >
        <form onSubmit={handleCreateChallenge} className="space-y-4">
          <div>
            <label className="input-label">Challenge Title</label>
            <input
              type="text"
              required
              className="input-field"
              placeholder="e.g. 15 Graph Problems This Week"
              value={challengeForm.title}
              onChange={(e) =>
                setChallengeForm({ ...challengeForm, title: e.target.value })
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="input-label">Metric</label>
              <select
                className="input-field text-xs"
                value={challengeForm.metric}
                onChange={(e) =>
                  setChallengeForm({
                    ...challengeForm,
                    metric: e.target.value as any,
                  })
                }
              >
                <option value="solved_count">Solved Count</option>
                <option value="weighted_score">Weighted Score</option>
                <option value="streak_days">Streak Days</option>
                <option value="revision_count">Revisions</option>
              </select>
            </div>
            <div>
              <label className="input-label">Target Value</label>
              <input
                type="number"
                min={1}
                required
                className="input-field font-mono"
                value={challengeForm.targetValue}
                onChange={(e) =>
                  setChallengeForm({
                    ...challengeForm,
                    targetValue: Number(e.target.value),
                  })
                }
              />
            </div>
          </div>
          <div>
            <label className="input-label">End Date</label>
            <input
              type="date"
              required
              className="input-field font-mono"
              value={challengeForm.endsAt}
              onChange={(e) =>
                setChallengeForm({ ...challengeForm, endsAt: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsChallengeModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createChallenge.isPending}
              className="btn-primary"
            >
              Launch Challenge
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Study Room Modal */}
      <Modal
        isOpen={isCreateRoomModalOpen}
        onClose={() => setIsCreateRoomModalOpen(false)}
        title="Create Timed Study Room"
        maxWidthClass="md:max-w-lg"
      >
        <form onSubmit={handleCreateRoom} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="input-label">Room Title</label>
              <input
                type="text"
                required
                className="input-field"
                value={roomForm.title}
                onChange={(e) => setRoomForm({ ...roomForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="input-label">Duration (min)</label>
              <input
                type="number"
                min={15}
                max={240}
                required
                className="input-field font-mono"
                value={roomForm.durationMinutes}
                onChange={(e) =>
                  setRoomForm({ ...roomForm, durationMinutes: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div>
            <label className="input-label">
              Select Problems from Sheet ({roomForm.questionIds.length}/10)
            </label>
            {availableQuestions.length === 0 ? (
              <p className="text-xs text-text-muted">
                Add questions to your Sheet first to create a mock sprint room.
              </p>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1.5 border border-border-subtle rounded-lg p-2 bg-bg-elevated">
                {availableQuestions.slice(0, 40).map((q) => {
                  const checked = roomForm.questionIds.includes(q.id);
                  return (
                    <label
                      key={q.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-bg-surface text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            if (checked) {
                              setRoomForm({
                                ...roomForm,
                                questionIds: roomForm.questionIds.filter((id) => id !== q.id),
                              });
                            } else if (roomForm.questionIds.length < 10) {
                              setRoomForm({
                                ...roomForm,
                                questionIds: [...roomForm.questionIds, q.id],
                              });
                            }
                          }}
                        />
                        <span className="truncate text-text-main">{q.title}</span>
                      </span>
                      <span className="text-[10px] font-mono text-text-muted shrink-0">
                        {q.difficulty || 'Medium'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreateRoomModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createRoom.isPending || roomForm.questionIds.length === 0}
              className="btn-primary"
            >
              Create Room
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
