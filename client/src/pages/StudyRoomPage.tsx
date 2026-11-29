import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useQueryClient } from '@tanstack/react-query';
import {
  Timer,
  Play,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Trophy,
  Activity,
  ArrowLeft,
  AlertCircle,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { useRoomDetail, useStartRoom, useMarkRoomSolved } from '../hooks/useRooms';
import { useUser } from '../hooks/useAuth';
import { extractApiError } from '../api/client';
import { formatDuration } from '../utils/date';

interface SolveFeedItem {
  id: string;
  userName: string;
  questionId: string;
  score: number;
  timestamp: string;
}

export default function StudyRoomPage() {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const queryClient = useQueryClient();
  const { data: user } = useUser();
  const roomQuery = useRoomDetail(roomId);
  const startRoom = useStartRoom(roomId);
  const markSolved = useMarkRoomSolved(roomId);

  const [now, setNow] = useState(() => Date.now());
  const [wsConnected, setWsConnected] = useState(false);
  const [copied, setCopied] = useState(false);
  const [solveFeed, setSolveFeed] = useState<SolveFeedItem[]>([]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!roomId) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/rooms?roomId=${encodeURIComponent(roomId)}`;

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onerror = () => setWsConnected(false);
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'room:solve' && msg.payload) {
            setSolveFeed((prev) => [
              {
                id: `${Date.now()}-${Math.random()}`,
                userName: msg.payload.user?.name || 'Participant',
                questionId: msg.payload.questionId,
                score: msg.payload.score ?? 0,
                timestamp: msg.timestamp || new Date().toISOString(),
              },
              ...prev.slice(0, 29),
            ]);
          }
          if (
            msg.type === 'room:state' ||
            msg.type === 'room:solve' ||
            msg.type === 'room:end'
          ) {
            queryClient.invalidateQueries({ queryKey: ['rooms', roomId] });
          }
        } catch {
          // ignore malformed WS frames
        }
      };
    } catch {
      setWsConnected(false);
    }

    return () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [roomId, queryClient]);

  const room = roomQuery.data as any;

  const myParticipant = useMemo(() => {
    if (!room?.participants || !user) return null;
    return room.participants.find((p: any) => p.userId === user.id) || null;
  }, [room, user]);

  const mySolvedIds: string[] =
    myParticipant?.solvedIds || myParticipant?.solvedQuestionIds || [];

  const remainingSeconds = room?.endsAt
    ? Math.max(0, Math.floor((new Date(room.endsAt).getTime() - now) / 1000))
    : (room?.durationMinutes || 60) * 60;

  if (roomQuery.isLoading) {
    return (
      <div className="py-20 text-center space-y-3 text-text-muted">
        <Helmet>
          <title>Study Room — AlgoForge</title>
        </Helmet>
        <div className="w-8 h-8 border-2 border-brand-primary/25 border-t-brand-primary rounded-full animate-spin mx-auto" />
        <p className="text-xs font-mono uppercase tracking-wider">Connecting to Study Room...</p>
      </div>
    );
  }

  if (roomQuery.isError || !room) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <Helmet>
          <title>Study Room — AlgoForge</title>
        </Helmet>
        <div className="surface-card p-6 border-danger/30 space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-text-main">
                Could not load study room
              </h2>
              <p className="text-xs text-text-muted mt-1">
                {extractApiError(roomQuery.error, 'Room not found or unauthorized.')}
              </p>
            </div>
          </div>
          <Link to="/app/groups" className="btn-secondary text-xs w-fit">
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Groups
          </Link>
        </div>
      </div>
    );
  }

  const isHost = user?.id === room.hostId;
  const isLobby = room.status === 'LOBBY' || room.status === 'WAITING';
  const isActive = room.status === 'ACTIVE';
  const questions: any[] = room.questions || [];
  const questionTitleById = new Map(questions.map((q) => [q.id, q.title]));

  const sortedParticipants = [...(room.participants || [])].sort(
    (a: any, b: any) => (b.score ?? 0) - (a.score ?? 0)
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <Helmet>
        <title>{room.title} — Study Room | AlgoForge</title>
      </Helmet>

      {/* Room Header & Synced Sprint Clock */}
      <div className="surface-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/app/groups" className="btn-ghost text-xs py-1 px-2">
              <ArrowLeft className="w-3.5 h-3.5" />
              Groups
            </Link>
            <span className="badge bg-brand-primary/12 text-brand-primary border border-brand-primary/25 font-mono">
              {room.status}
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-mono ${
                wsConnected ? 'text-success' : 'text-text-muted'
              }`}
            >
              {wsConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {wsConnected ? 'Live' : 'Polling'}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight">{room.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(room.inviteCode);
              setCopied(true);
              toast.success('Room invite code copied');
              setTimeout(() => setCopied(false), 2000);
            }}
            className="btn-secondary text-xs font-mono py-2 px-3"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
            Code: {room.inviteCode}
          </button>

          <div className="px-4 py-2 rounded-lg bg-bg-elevated border border-border-subtle flex items-center gap-2">
            <Timer className="w-4 h-4 text-brand-primary" />
            <span className="text-xl font-mono font-bold text-text-main tabular-nums">
              {formatDuration(remainingSeconds)}
            </span>
          </div>

          {isLobby && isHost && (
            <button
              type="button"
              onClick={() => startRoom.mutate()}
              disabled={startRoom.isPending}
              className="btn-primary text-xs py-2.5 px-4"
            >
              <Play className="w-3.5 h-3.5" />
              Start Sprint
            </button>
          )}
        </div>
      </div>

      {/* Main Arena Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Problem Checklist */}
        <div className="lg:col-span-7 surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-text-main">
              Sprint Problem Set ({questions.length})
            </h2>
            <span className="text-xs font-mono text-text-muted tabular-nums">
              {mySolvedIds.length}/{questions.length} solved
            </span>
          </div>

          <div className="space-y-2.5">
            {questions.map((q: any, idx: number) => {
              const solved = mySolvedIds.includes(q.id);
              return (
                <div
                  key={q.id}
                  className="p-3.5 rounded-lg bg-bg-elevated border border-border-subtle flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-text-muted tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-text-main truncate">
                        {q.title}
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-bg-surface border border-border-subtle text-text-muted">
                        {q.difficulty || 'Medium'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {q.problemUrl && q.problemUrl !== '#' && (
                      <a
                        href={q.problemUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary text-xs py-1 px-2.5"
                      >
                        Open
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={!isActive || solved || markSolved.isPending}
                      onClick={() => markSolved.mutate(q.id)}
                      className={`text-xs py-1 px-3 ${
                        solved ? 'btn-secondary text-success border-success/30' : 'btn-primary'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {solved ? 'Solved' : 'Mark Solved'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Standings & Live Solve Feed */}
        <div className="lg:col-span-5 space-y-5">
          <div className="surface-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-text-main flex items-center gap-2">
              <Trophy className="w-4 h-4 text-brand-primary" />
              Participant Standings
            </h2>
            <div className="space-y-2 tabular-nums">
              {sortedParticipants.map((p: any, idx: number) => {
                const displayName = p.user?.name || p.name || 'Participant';
                const solvedArr = p.solvedIds || p.solvedQuestionIds || [];
                return (
                  <div
                    key={p.id || p.userId}
                    className="p-2.5 rounded-lg bg-bg-elevated border border-border-subtle flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xs font-mono font-bold text-text-muted w-5">
                        #{idx + 1}
                      </span>
                      <span className="text-sm font-medium text-text-main truncate">
                        {displayName}
                      </span>
                    </div>
                    <div className="text-right shrink-0 text-xs font-mono">
                      <span className="font-bold text-brand-primary">
                        {p.score ?? 0} pts
                      </span>
                      <span className="text-text-muted ml-2">
                        ({solvedArr.length} solved)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="surface-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-text-main flex items-center gap-2">
              <Activity className="w-4 h-4 text-brand-ai" />
              Live Solve Feed
            </h2>
            {solveFeed.length === 0 ? (
              <p className="text-xs text-text-muted">
                Solves will appear here in real time during the sprint.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {solveFeed.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-bg-elevated border border-border-subtle text-xs flex items-center justify-between gap-2"
                  >
                    <span className="truncate text-text-main">
                      <strong>{item.userName}</strong> solved{' '}
                      {questionTitleById.get(item.questionId) || 'a problem'}
                    </span>
                    <span className="font-mono text-brand-primary shrink-0 tabular-nums">
                      {item.score} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
