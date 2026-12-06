import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Crown,
  Flag,
  Link2,
  Loader2,
  Lock,
  Medal,
  Radio,
  RefreshCw,
  Trophy,
  Users,
  Wind,
} from "lucide-react";
import { Header } from "@/components/Header";
import { LazyBrickScene } from "@/components/LazyBrickScene";
import { BrickIcon } from "@/components/BrickIcon";
import { Stars } from "@/components/Stars";
import {
  BrickColor,
  BrickSetData,
  LeaderboardEntry,
  formatTime,
  setStats,
} from "@shared/brick";
import { trpc } from "@/lib/trpc";
import { getPlayer, rememberOwnerToken } from "@/lib/identity";

interface RoomDto {
  code: string;
  name: string;
  creatorPlayerId: string;
  creatorName: string;
  members: Array<{ playerId: string; name: string; isCreator: boolean }>;
  leaderboard: LeaderboardEntry[];
  journeyFinishes: number;
  activePlayers?: Array<{ playerId: string; name: string; status: "lobby" | "room" | "racing" }>;
  set: {
    id: string;
    title: string;
    description: string;
    accent: BrickColor;
    status: "draft" | "locked";
    ownerName: string;
    data: BrickSetData;
  };
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-sun">
        <Trophy className="h-4 w-4" />
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-[#A8ADB4]/40">
        <Medal className="h-4 w-4" />
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-[#D9B98B]/40">
        <Medal className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink/20 font-mono text-xs font-bold text-muted-ink">
      {rank}
    </span>
  );
}

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();
  const [copied, setCopied] = useState(false);
  const [live, setLive] = useState(false);

  const roomQuery = trpc.rooms.get.useQuery(
    { code },
    {
      enabled: code.length >= 3,
      retry: false,
      refetchInterval: live ? 15_000 : 5_000,
      refetchOnWindowFocus: true,
    }
  );

  const room = roomQuery.data as RoomDto | undefined;
  const player = getPlayer();
  const heartbeat = trpc.rooms.heartbeat.useMutation();
  const remix = trpc.sets.remix.useMutation();
  const [, navigate] = useLocation();
  const refetchRoom = roomQuery.refetch;

  useEffect(() => {
    if (!room?.code) return;
    setLive(false);
    const source = new EventSource(
      `/api/rooms/${encodeURIComponent(room.code)}/events`
    );
    const onReady = () => {
      setLive(true);
      void refetchRoom();
    };
    const onRoom = () => {
      void refetchRoom();
    };
    source.addEventListener("ready", onReady);
    source.addEventListener("room", onRoom);
    source.onerror = () => setLive(false);
    return () => {
      source.removeEventListener("ready", onReady);
      source.removeEventListener("room", onRoom);
      source.close();
    };
  }, [room?.code, refetchRoom]);

  useEffect(() => {
    if (!room || !player) return;
    const send = () => {
      heartbeat.mutate({
        code: room.code,
        playerId: player.id,
        playerName: player.name,
        status: "room",
      });
    };
    send();
    const interval = window.setInterval(send, 10_000);
    return () => window.clearInterval(interval);
  }, [room?.code, player?.id, player?.name]);

  async function remixBuild() {
    if (!room) return;
    try {
      const result = await remix.mutateAsync({
        id: room.set.id,
        inviteCode: room.code,
        creatorName: player?.name ?? room.creatorName,
      });
      rememberOwnerToken(result.set.id, result.ownerToken);
      toast.success("Remix created — this copy is yours to edit.");
      navigate(`/studio/${result.set.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't remix this build.");
    }
  }

  async function copyInviteLink() {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/j/${room.code}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      toast.success("Invite link copied.");
    } catch {
      toast.error(`Copy failed — share the code ${room.code} instead.`);
    }
  }

  async function copyCode() {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      toast.success(`Room code ${room.code} copied.`);
    } catch {
      toast.error(`The room code is ${room.code}.`);
    }
  }

  if (roomQuery.isLoading) {
    return (
      <div className="min-h-screen bg-paper">
        <Header />
        <main className="mx-auto max-w-5xl px-4 py-10">
          <div className="panel flex h-64 items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-cobalt" />
          </div>
        </main>
      </div>
    );
  }

  if (roomQuery.error || !room) {
    return (
      <div className="min-h-screen bg-paper">
        <Header />
        <main className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
          <div className="grid h-16 w-16 place-items-center rounded-2xl border-[3px] border-ink bg-sun shadow-brick">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-6 font-display text-3xl font-semibold">Room not found</h1>
          <p className="mt-3 text-muted-ink">
            {roomQuery.error?.message ??
              "That invite code doesn't match a room. Ask the builder for a fresh invite link."}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => roomQuery.refetch()}
              className="btn-brick bg-cobalt text-white"
            >
              <RefreshCw className="h-4 w-4" /> Try again
            </button>
            <Link href="/" className="btn-brick bg-cream text-ink">
              <ArrowLeft className="h-4 w-4" /> Home
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const stats = setStats(room.set.data);
  const leader = room.leaderboard[0];
  const presenceById = new Map((room.activePlayers ?? []).map((entry) => [entry.playerId, entry]));
  const racingNames = (room.activePlayers ?? [])
    .filter((entry) => entry.status === "racing" && entry.playerId !== player?.id)
    .map((entry) => entry.name);

  return (
    <div className="min-h-screen bg-paper pb-12">
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-cobalt"
          >
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
          <div className="flex items-center gap-2">
            <span className="rounded-full border-2 border-ink bg-cream px-3 py-1 font-mono text-xs font-semibold">
              ROOM {room.code}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-grass/20 px-3 py-1 font-mono text-[11px] font-semibold">
              <Lock className="h-3 w-3" /> PRIVATE
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border-2 border-ink px-3 py-1 font-mono text-[11px] font-semibold ${
                live ? "bg-cobalt/15" : "bg-cream text-muted-ink"
              }`}
              title={live ? "Live room updates connected" : "Falling back to periodic refresh"}
            >
              <Radio className={`h-3 w-3 ${live ? "text-grass" : ""}`} />
              {live ? "LIVE" : "POLLING"}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-muted-ink">
              <Users className="h-3.5 w-3.5" /> Friends leaderboard
            </p>
            <h1 className="mt-1 font-display text-4xl font-bold leading-tight sm:text-5xl">{room.name}</h1>
            <p className="mt-1 text-sm text-muted-ink">
              {room.set.title} · {stats.steps} steps · created by {room.creatorName}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyInviteLink()}
              className="btn-brick bg-cream text-sm text-ink"
            >
              {copied ? <Link2 className="h-4 w-4 text-grass" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy invite link"}
            </button>
            <button
              type="button"
              onClick={() => void remixBuild()}
              disabled={remix.isPending}
              className="btn-brick bg-sun text-sm text-ink disabled:opacity-60"
            >
              {remix.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
              Remix
            </button>
            <Link
              href={`/race/${room.set.id}?room=${room.code}`}
              className="btn-brick bg-cobalt text-sm text-white"
            >
              <Flag className="h-4 w-4" /> {room.leaderboard.length ? "Start a rematch" : "Race this build"}
            </Link>
          </div>
        </div>

        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <div className="panel overflow-hidden">
              <div className="relative h-[320px] sm:h-[400px]">
                <LazyBrickScene
                  data={room.set.data}
                  placedStepCount={room.set.data.steps.length}
                  interactive
                  autoRotate
                  ariaLabel={`${room.set.title} finished build`}
                />
                <span className="absolute left-3 top-3 rounded-full border-2 border-ink bg-paper/95 px-3 py-1 font-mono text-[10px] font-bold uppercase">
                  Finished build
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t-[3px] border-ink bg-cream/60 px-4 py-3">
                <div>
                  <p className="font-display text-lg font-semibold">{room.set.title}</p>
                  <p className="text-xs text-muted-ink">{room.set.description}</p>
                </div>
                <div className="flex gap-4 font-mono text-[11px] text-muted-ink">
                  <span>{stats.pieces} PCS</span>
                  <span>{stats.colors} COLORS</span>
                </div>
              </div>
            </div>

            <div className="panel p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold">Builders</h2>
                <span className="font-mono text-[11px] text-muted-ink">
                  {room.members.length} JOINED · {(room.activePlayers ?? []).length} HERE
                </span>
              </div>
              {racingNames.length ? (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-sun px-2.5 py-1 text-[11px] font-semibold">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-brick" />
                  {racingNames.join(", ")} {racingNames.length === 1 ? "is" : "are"} racing now…
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {room.members.map((member, index) => {
                  const isYou = member.playerId === player?.id;
                  const presence = presenceById.get(member.playerId);
                  return (
                    <span
                      key={member.playerId}
                      className={`inline-flex items-center gap-2 rounded-full border-2 py-1 pl-1 pr-3 text-xs font-semibold ${
                        isYou ? "border-cobalt bg-cobalt/10" : "border-ink bg-cream"
                      }`}
                    >
                      <span
                        className={`grid h-6 w-6 place-items-center rounded-full border border-ink font-mono text-[10px] text-ink ${
                          ["bg-sun", "bg-[#F25F9C]", "bg-grass", "bg-[#00A6C8]", "bg-[#D9B98B]"][index % 5]
                        }`}
                      >
                        {member.name.slice(0, 1).toUpperCase()}
                      </span>
                      {member.name}
                      {member.isCreator ? <Crown className="h-3 w-3 text-ink" /> : null}
                      {isYou ? <span className="font-mono text-[9px] text-cobalt">YOU</span> : null}
                      {presence ? (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase ${
                            presence.status === "racing" ? "bg-sun text-ink" : "bg-grass text-white"
                          }`}
                        >
                          {presence.status === "racing" ? "racing" : "here"}
                        </span>
                      ) : null}
                    </span>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-muted-ink">
                Share the invite link to add more friends. Only people with this link or code can open the
                build.
              </p>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b-[3px] border-ink bg-sun px-5 py-4">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5" />
                <h2 className="font-display text-2xl font-semibold">Race board</h2>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider">
                Best run per player
              </span>
            </div>

            {room.leaderboard.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <div className="flex -space-x-2">
                  {(["red", "yellow", "blue"] as BrickColor[]).map((color, index) => (
                    <BrickIcon
                      key={color}
                      color={color}
                      variant="1x1"
                      className={`h-12 w-12 drop-shadow-[0_3px_0_rgba(23,23,31,0.35)] ${
                        index === 1 ? "-translate-y-2" : ""
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-5 font-display text-xl font-semibold">No finishes yet</p>
                <p className="mt-1 max-w-xs text-sm text-muted-ink">
                  Be the first to race this build and your time will sit at the top until a friend beats it.
                </p>
                <Link
                  href={`/race/${room.set.id}?room=${room.code}`}
                  className="btn-brick mt-5 bg-cobalt text-white"
                >
                  <Flag className="h-4 w-4" /> Set the first time
                </Link>
              </div>
            ) : (
              <ol className="divide-y-2 divide-ink/10">
                {room.leaderboard.map((entry) => {
                  const isYou = entry.playerId === player?.id;
                  return (
                    <li
                      key={entry.playerId}
                      className={`flex items-center gap-3 px-4 py-3 sm:px-5 ${
                        isYou ? "bg-cobalt/5" : ""
                      }`}
                    >
                      <RankBadge rank={entry.rank} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-display text-base font-semibold">{entry.playerName}</span>
                          {entry.isCreator ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full border border-ink bg-sun px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase">
                              <Crown className="h-2.5 w-2.5" /> creator
                            </span>
                          ) : null}
                          {isYou ? (
                            <span className="rounded-full bg-cobalt px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase text-white">
                              you
                            </span>
                          ) : null}
                        </p>
                        <p className="font-mono text-[10px] text-muted-ink">
                          {entry.attempts} {entry.attempts === 1 ? "attempt" : "attempts"} · {entry.misses}{" "}
                          {entry.misses === 1 ? "miss" : "misses"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="timer-digits text-lg font-semibold leading-none">
                          {formatTime(entry.timeMs)}
                        </p>
                        <Stars value={entry.stars} size="sm" className="mt-1 justify-end" />
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="border-t-[3px] border-ink bg-cream/70 px-5 py-3 text-[11px] text-muted-ink">
              <p>
                Sorted by fastest finish time. Stars show accuracy: 3 stars for 90%+ clean steps, 2 for 70%+,
                1 otherwise.
              </p>
              {room.journeyFinishes > 0 ? (
                <p className="mt-1 inline-flex items-center gap-1">
                  <Wind className="h-3.5 w-3.5 text-grass" />
                  {room.journeyFinishes} calm {room.journeyFinishes === 1 ? "journey" : "journeys"} completed
                  (kept off the race board).
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {leader ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[3px] border-ink bg-cobalt px-5 py-4 text-white shadow-brick">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-white/80 bg-white/15">
                <Trophy className="h-5 w-5" />
              </span>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-white/70">Current leader</p>
                <p className="font-display text-lg font-semibold">
                  {leader.playerName} · {formatTime(leader.timeMs)}
                </p>
              </div>
            </div>
            <Link
              href={`/race/${room.set.id}?room=${room.code}`}
              className="btn-brick bg-sun text-sm text-ink"
            >
              Beat it <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : null}

        <div className="mt-8 flex flex-col items-center gap-2 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="font-mono text-[11px] text-muted-ink">INVITE CODE</span>
            <button
              type="button"
              onClick={() => void copyCode()}
              className="inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-cream px-3 py-1 font-mono text-sm font-bold tracking-[0.2em] hover:bg-paper-deep"
              title="Copy room code"
            >
              {room.code} <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void copyInviteLink()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-cobalt hover:underline"
            >
              <Link2 className="h-3.5 w-3.5" /> Copy link
            </button>
          </div>
          <p className="max-w-2xl text-xs text-muted-ink">
            This room and its build are visible only to people who have the invite link or code. Manus Brick
            Race is an independent toy-brick building game, not affiliated with or endorsed by the LEGO Group.
          </p>
        </div>
      </main>
    </div>
  );
}
