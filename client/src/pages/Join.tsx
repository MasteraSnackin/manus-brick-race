import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Ghost,
  Loader2,
  Lock,
  LogIn,
  Medal,
  RefreshCw,
  Users,
} from "lucide-react";
import { Header } from "@/components/Header";
import { LazyBrickScene } from "@/components/LazyBrickScene";
import { Stars } from "@/components/Stars";
import {
  BrickColor,
  BrickSetData,
  LeaderboardEntry,
  formatTime,
  setStats,
} from "@shared/brick";
import { trpc } from "@/lib/trpc";
import { ensurePlayer, getPlayer } from "@/lib/identity";

interface JoinRoom {
  code: string;
  name: string;
  creatorName: string;
  creatorPlayerId: string;
  members: Array<{ playerId: string; name: string; isCreator: boolean }>;
  leaderboard: LeaderboardEntry[];
  journeyFinishes: number;
  set: {
    id: string;
    title: string;
    description: string;
    accent: BrickColor;
    ownerName: string;
    data: BrickSetData;
  };
}

const AVATAR_COLORS = ["bg-sun", "bg-cobalt text-white", "bg-brick text-white", "bg-grass text-white", "bg-[#F25F9C] text-white"];

export default function JoinPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();
  const [, setLocation] = useLocation();
  const [name, setName] = useState(() => getPlayer()?.name ?? "");

  const roomQuery = trpc.rooms.get.useQuery(
    { code },
    { enabled: code.length >= 3, retry: false, refetchOnWindowFocus: false }
  );
  const joinMutation = trpc.rooms.join.useMutation();

  const room = roomQuery.data as JoinRoom | undefined;

  useEffect(() => {
    if (!room) return;
    const previousTitle = document.title;
    const description = document.querySelector('meta[name="description"]');
    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDescription = document.querySelector('meta[property="og:description"]');
    const previousDescription = description?.getAttribute("content") ?? "";
    const previousOgTitle = ogTitle?.getAttribute("content") ?? "";
    const previousOgDescription = ogDescription?.getAttribute("content") ?? "";
    const inviteDescription = `${room.set.title}: a private brick build. Add your name, race it and land on the friends leaderboard.`;
    document.title = `Join ${room.creatorName}'s build — Manus Brick Race`;
    description?.setAttribute("content", inviteDescription);
    ogTitle?.setAttribute("content", `Join ${room.creatorName}'s build — Manus Brick Race`);
    ogDescription?.setAttribute("content", inviteDescription);
    return () => {
      document.title = previousTitle;
      description?.setAttribute("content", previousDescription);
      ogTitle?.setAttribute("content", previousOgTitle);
      ogDescription?.setAttribute("content", previousOgDescription);
    };
  }, [room?.code, room?.set.title, room?.creatorName]);

  async function join() {
    if (!room) return;
    const identity = ensurePlayer(name);
    setName(identity.name);
    try {
      await joinMutation.mutateAsync({
        code: room.code,
        playerId: identity.id,
        playerName: identity.name,
      });
      toast.success(`You're in, ${identity.name}. Grab a part!`);
      setLocation(`/race/${room.set.id}?room=${room.code}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't join the room.");
    }
  }

  if (roomQuery.isLoading) {
    return (
      <div className="min-h-screen bg-paper">
        <Header />
        <main className="mx-auto grid max-w-5xl gap-5 px-4 py-10 lg:grid-cols-2">
          <div className="panel h-72 animate-pulse bg-cream" />
          <div className="panel h-72 animate-pulse bg-cream" />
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
          <h1 className="mt-6 font-display text-3xl font-semibold">Invite not found</h1>
          <p className="mt-3 text-muted-ink">
            {roomQuery.error?.message ??
              "This invite code doesn't match a room. Ask your friend for a fresh link."}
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
          <p className="mt-6 max-w-sm text-xs text-muted-ink">
            Invite codes are the only way into a friend's build. Sets are never listed publicly.
          </p>
        </main>
      </div>
    );
  }

  const stats = setStats(room.set.data);
  const existingPlayer = getPlayer();

  return (
    <div className="min-h-screen bg-paper pb-12">
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-cobalt"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>

        <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="panel p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border-2 border-ink bg-sun px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider">
                You're invited
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-cream px-3 py-1 font-mono text-[11px] font-semibold">
                <Lock className="h-3 w-3" /> Friends only
              </span>
            </div>

            <p className="mt-5 text-sm font-semibold text-muted-ink">
              {room.creatorName} built a brick set and wants you to race it.
            </p>
            <h1 className="mt-1 font-display text-4xl font-bold leading-[1.05] sm:text-5xl">
              {room.set.title}
            </h1>
            <p className="mt-2 text-muted-ink">
              {room.set.description || "A build waiting for a challenger."}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border-2 border-ink bg-cream px-2 py-2.5">
                <p className="font-display text-2xl font-semibold">{stats.steps}</p>
                <p className="font-mono text-[10px] uppercase text-muted-ink">steps</p>
              </div>
              <div className="rounded-xl border-2 border-ink bg-cream px-2 py-2.5">
                <p className="font-display text-2xl font-semibold">{stats.pieces}</p>
                <p className="font-mono text-[10px] uppercase text-muted-ink">pieces</p>
              </div>
              <div className="rounded-xl border-2 border-ink bg-cream px-2 py-2.5">
                <p className="font-display text-2xl font-semibold">{room.members.length}</p>
                <p className="font-mono text-[10px] uppercase text-muted-ink">builders</p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border-[3px] border-ink bg-paper-deep/70 p-4">
              <label htmlFor="join-name" className="block text-xs font-bold uppercase tracking-wider text-muted-ink">
                Your builder name
              </label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  id="join-name"
                  value={name}
                  maxLength={24}
                  placeholder="e.g. Brick Leo"
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && name.trim()) void join();
                  }}
                  className="brick-input min-w-0 flex-1"
                />
                <button
                  type="button"
                  onClick={() => void join()}
                  disabled={!name.trim() || joinMutation.isPending}
                  className="btn-brick justify-center bg-cobalt text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {joinMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  Join the race
                </button>
              </div>
              <p className="mt-2 text-[11px] text-muted-ink">
                Friends will see this name on the room leaderboard. You can change it before each race.
              </p>
              {existingPlayer && existingPlayer.name !== name.trim() ? (
                <p className="mt-1 text-[11px] text-muted-ink">
                  Previously playing as <strong>{existingPlayer.name}</strong>.
                </p>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <Link
                href={`/room/${room.code}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-cobalt hover:underline"
              >
                <Medal className="h-4 w-4" /> Peek at the leaderboard first
              </Link>
              <span className="font-mono text-[11px] text-muted-ink">ROOM {room.code}</span>
            </div>

            <div className="mt-5 rounded-xl border-2 border-dashed border-ink/25 bg-cream/60 p-3 text-xs text-muted-ink">
              <p className="flex items-start gap-2">
                <Ghost className="mt-0.5 h-4 w-4 shrink-0 text-cobalt" />
                Finish one race and your best run becomes a ghost to race against next time. This set stays
                private to this room — no public gallery, no scraping.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="panel overflow-hidden">
              <div className="relative h-[300px] sm:h-[380px]">
                <LazyBrickScene
                  data={room.set.data}
                  placedStepCount={room.set.data.steps.length}
                  interactive
                  autoRotate
                  ariaLabel={`${room.set.title} preview`}
                />
                <span className="absolute left-3 top-3 rounded-full border-2 border-ink bg-paper/95 px-3 py-1 font-mono text-[10px] font-bold uppercase">
                  The build
                </span>
                <span className="absolute bottom-3 right-3 rounded-full border-2 border-ink bg-sun px-3 py-1 font-mono text-[10px] font-bold uppercase">
                  Drag to orbit
                </span>
              </div>
            </div>

            <div className="panel p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold">In the room</h2>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-ink">
                  <Users className="h-3.5 w-3.5" /> {room.members.length}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {room.members.map((member, index) => (
                  <span
                    key={member.playerId}
                    className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-cream py-1 pl-1 pr-3 text-xs font-semibold"
                  >
                    <span
                      className={`grid h-6 w-6 place-items-center rounded-full border border-ink font-mono text-[10px] ${
                        AVATAR_COLORS[index % AVATAR_COLORS.length]
                      }`}
                    >
                      {member.name.slice(0, 1).toUpperCase()}
                    </span>
                    {member.name}
                    {member.isCreator ? <span className="font-mono text-[9px] text-muted-ink">CREATOR</span> : null}
                  </span>
                ))}
                {room.members.length === 0 ? (
                  <p className="text-sm text-muted-ink">No one yet — you could be first.</p>
                ) : null}
              </div>

              <div className="mt-4 border-t-2 border-dashed border-ink/15 pt-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold">Best times</h3>
                  <span className="font-mono text-[10px] text-muted-ink">RACE MODE</span>
                </div>
                {room.leaderboard.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-ink">
                    No race times yet. Join and set the first one.
                  </p>
                ) : (
                  <ol className="mt-2 space-y-1.5">
                    {room.leaderboard.slice(0, 3).map((entry) => (
                      <li key={entry.playerId} className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="font-mono text-xs font-bold text-muted-ink">{entry.rank}.</span>
                          <span className="truncate font-semibold">{entry.playerName}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="font-mono text-xs">{formatTime(entry.timeMs)}</span>
                          <Stars value={entry.stars} size="sm" />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
                {room.journeyFinishes > 0 ? (
                  <p className="mt-2 text-[11px] text-muted-ink">
                    Plus {room.journeyFinishes} calm {room.journeyFinishes === 1 ? "journey" : "journeys"} completed.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <p className="mx-auto mt-8 max-w-2xl text-center text-xs text-muted-ink">
          Manus Brick Race is an independent toy-brick building game. It isn't affiliated with or endorsed by
          the LEGO Group.
          <Link href="/" className="ml-1 inline-flex items-center gap-1 font-semibold text-cobalt">
            Build your own <ArrowRight className="h-3 w-3" />
          </Link>
        </p>
      </main>
    </div>
  );
}
