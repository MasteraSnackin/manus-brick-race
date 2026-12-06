import {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useParams } from "wouter";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Flag,
  Ghost,
  Hand,
  Loader2,
  Lock,
  Medal,
  MousePointerClick,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  Users,
  Wind,
} from "lucide-react";
import { Header } from "@/components/Header";
import { LazyBrickScene } from "@/components/LazyBrickScene";
import { BrickIcon } from "@/components/BrickIcon";
import { PracticeRace } from "@/components/PracticeRace";
import { Stars } from "@/components/Stars";
import {
  BrickColor,
  BrickSetData,
  LeaderboardEntry,
  RunEvent,
  accuracyPct,
  colorHex,
  colorLabel,
  colorSymbol,
  formatClock,
  formatTime,
  liveStars as computeLiveStars,
  setStats,
  starsFromEvents,
  trayOptions,
} from "@shared/brick";
import { shareResultCard } from "@/lib/resultCard";
import { trpc } from "@/lib/trpc";
import {
  PlayerIdentity,
  ensurePlayer,
  getOwnerToken,
  getPlayer,
  hasSeenPractice,
  markPracticeSeen,
} from "@/lib/identity";

interface RaceSet {
  id: string;
  title: string;
  description: string;
  sourceType: string;
  accent: BrickColor;
  status: "draft" | "locked";
  isDemo: boolean;
  canEdit: boolean;
  ownerName: string;
  data: BrickSetData;
}

interface RaceRoom {
  code: string;
  name: string;
  creatorPlayerId: string;
  creatorName: string;
  members: Array<{ playerId: string; name: string; isCreator: boolean }>;
  leaderboard: LeaderboardEntry[];
  journeyFinishes: number;
  activePlayers?: Array<{ playerId: string; name: string; status: "lobby" | "room" | "racing" }>;
  set: RaceSet;
}

interface RaceResult {
  stars: number;
  rank: number | null;
  personalBest: boolean;
  leaderboard: LeaderboardEntry[];
}

type Phase = "lobby" | "countdown" | "racing" | "finished";
type Mode = "race" | "journey";
type SubmitState = "idle" | "saving" | "saved" | "error";

function newRunId(): string {
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

function Confetti() {
  const pieces = useMemo(() => {
    const colors = [
      colorHex("red"),
      colorHex("yellow"),
      colorHex("blue"),
      colorHex("green"),
      colorHex("pink"),
      colorHex("azure"),
    ];
    return Array.from({ length: 34 }, (_, index) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.7,
      duration: 1.9 + Math.random() * 1.5,
      size: 5 + Math.random() * 7,
      rotate: Math.random() * 360,
      color: colors[index % colors.length],
    }));
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {pieces.map((piece, index) => (
        <span
          key={index}
          className="confetti-piece"
          style={
            {
              left: `${piece.left}%`,
              width: piece.size,
              height: piece.size * 1.7,
              backgroundColor: piece.color,
              animationDelay: `${piece.delay}s`,
              animationDuration: `${piece.duration}s`,
              transform: `rotate(${piece.rotate}deg)`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function LoadingStage({ label }: { label: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-paper px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-cobalt" />
        <p className="font-display text-xl text-ink">{label}</p>
      </div>
    </div>
  );
}

function ProblemCard({
  title,
  message,
  retry,
  backHref,
}: {
  title: string;
  message: string;
  retry?: () => void;
  backHref: string;
}) {
  return (
    <div className="min-h-screen bg-paper">
      <Header />
      <main className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-2xl border-[3px] border-ink bg-sun shadow-brick">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="mt-6 font-display text-3xl font-semibold">{title}</h1>
        <p className="mt-3 text-muted-ink">{message}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {retry ? (
            <button type="button" onClick={retry} className="btn-brick bg-cobalt text-white">
              <RefreshCw className="h-4 w-4" /> Try again
            </button>
          ) : null}
          <Link href={backHref} className="btn-brick bg-cream text-ink">
            <ArrowLeft className="h-4 w-4" /> Back home
          </Link>
        </div>
      </main>
    </div>
  );
}

export default function RacePage() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? "";
  const roomCode = useMemo(() => {
    const value = new URLSearchParams(window.location.search).get("room");
    return value ? value.trim().toUpperCase() : undefined;
  }, []);
  const ownerToken = useMemo(() => (id ? getOwnerToken(id) : null), [id]);

  const utils = trpc.useUtils();
  const [player, setPlayer] = useState<PlayerIdentity | null>(() => getPlayer());
  const [name, setName] = useState(() => getPlayer()?.name ?? "");
  const [mode, setMode] = useState<Mode>("race");
  const [phase, setPhase] = useState<Phase>("lobby");
  const [countdown, setCountdown] = useState(3);
  const [stepIndex, setStepIndex] = useState(0);
  const [misses, setMisses] = useState(0);
  const [selectedColor, setSelectedColor] = useState<BrickColor | null>(null);
  const [wrongColor, setWrongColor] = useState<BrickColor | null>(null);
  const [note, setNote] = useState("");
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [finalTime, setFinalTime] = useState(0);
  const [runId, setRunId] = useState(() => newRunId());
  const [starting, setStarting] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [result, setResult] = useState<RaceResult | null>(null);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const practiceAutoRef = useRef(false);
  const [ghost, setGhost] = useState<{
    id: string;
    timeMs: number;
    stars: number;
    misses: number;
    events: RunEvent[];
    playerName?: string;
  } | null>(null);
  const [ghostEnabled, setGhostEnabled] = useState(true);
  const [ghostTarget, setGhostTarget] = useState<{ playerId: string; name: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const [sharingCard, setSharingCard] = useState(false);

  const startedAtRef = useRef(0);
  const pausedAtRef = useRef(0);
  const wrongTimerRef = useRef<number | null>(null);
  const finishTitleRef = useRef<HTMLHeadingElement | null>(null);

  const roomQuery = trpc.rooms.get.useQuery(
    { code: roomCode ?? "" },
    { enabled: !!roomCode, retry: false, refetchOnWindowFocus: false }
  );
  const setQuery = trpc.sets.get.useQuery(
    {
      id,
      ownerToken: ownerToken ?? undefined,
      inviteCode: roomCode,
    },
    { enabled: !roomCode && !!id, retry: false, refetchOnWindowFocus: false }
  );

  const room = roomCode ? (roomQuery.data as RaceRoom | undefined) : undefined;
  const set = (roomCode ? room?.set : setQuery.data) as RaceSet | undefined;

  const ghostQuery = trpc.runs.best.useQuery(
    {
      setId: set?.id ?? "",
      playerId: player?.id ?? "",
      ownerToken: ownerToken ?? undefined,
      inviteCode: roomCode,
    },
    { enabled: !!set && !!player, retry: false, staleTime: 5_000 }
  );

  const friendGhostQuery = trpc.runs.best.useQuery(
    {
      setId: set?.id ?? "",
      playerId: player?.id ?? "00000000",
      targetPlayerId: ghostTarget?.playerId,
      ownerToken: ownerToken ?? undefined,
      inviteCode: roomCode,
    },
    {
      enabled: !!set && !!player && !!ghostTarget,
      retry: false,
      staleTime: 5_000,
    }
  );

  const joinMutation = trpc.rooms.join.useMutation();
  const heartbeat = trpc.rooms.heartbeat.useMutation();

  const steps = set?.data.steps ?? [];
  const step = steps[stepIndex];
  const stats = set ? setStats(set.data) : { pieces: 0, steps: 0, colors: 0 };
  const options = useMemo(() => {
    if (!set || !step) return [];
    return trayOptions(
      step.color,
      set.data.parts.map((part) => part.color),
      step.index * 37 + 11
    );
  }, [set, step]);

  const liveStars = computeLiveStars(events, misses, steps.length);
  const ghostCount = useMemo(() => {
    if (!ghost || !ghostEnabled || phase !== "racing") return 0;
    return ghost.events.filter((event) => event.t <= elapsed).length;
  }, [ghost, ghostEnabled, elapsed, phase]);
  const ghostBrickIds = useMemo(() => {
    if (!set || ghostCount === 0) return [];
    const ids: string[] = [];
    for (let index = 0; index < ghostCount && index < set.data.steps.length; index += 1) {
      ids.push(...set.data.steps[index].brickIds);
    }
    return ids;
  }, [set, ghostCount]);

  const ghostSplit = ghost?.events[stepIndex - 1]?.t ?? null;
  const ghostDelta = ghostSplit != null ? elapsed - ghostSplit : null;
  const ghostFinished = !!ghost && ghostEnabled && phase === "racing" && elapsed >= ghost.timeMs;
  const friendGhosts = room
    ? room.leaderboard.filter((entry) => entry.playerId !== player?.id).slice(0, 4)
    : [];
  const ghostPreview = ghostTarget ? friendGhostQuery.data : ghostQuery.data;

  useEffect(() => {
    if (phase !== "countdown" || paused) return;
    if (countdown > 0) {
      const timer = window.setTimeout(() => setCountdown((value) => value - 1), 700);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      startedAtRef.current = performance.now();
      setElapsed(0);
      setPhase("racing");
    }, 650);
    return () => window.clearTimeout(timer);
  }, [phase, countdown, paused]);

  useEffect(() => {
    if (phase !== "racing" || paused) return;
    const interval = window.setInterval(() => {
      setElapsed(performance.now() - startedAtRef.current);
    }, 80);
    return () => window.clearInterval(interval);
  }, [phase, paused]);

  useEffect(() => {
    return () => {
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!set || practiceAutoRef.current) return;
    practiceAutoRef.current = true;
    if (!hasSeenPractice()) setPracticeOpen(true);
  }, [set]);

  useEffect(() => {
    if (phase !== "finished") return;
    window.setTimeout(() => finishTitleRef.current?.focus(), 30);
  }, [phase]);

  useEffect(() => {
    const active = phase === "racing" || phase === "countdown";
    if (!active) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [phase]);

  useEffect(() => {
    if (!roomCode || !player) return;
    const isRacing = phase === "racing" || phase === "countdown";
    const send = (status: "lobby" | "racing") => {
      heartbeat.mutate({
        code: roomCode,
        playerId: player.id,
        playerName: player.name,
        status,
      });
    };
    send(isRacing ? "racing" : "lobby");
    if (!isRacing) return;
    const interval = window.setInterval(() => send("racing"), 10_000);
    return () => window.clearInterval(interval);
  }, [roomCode, player?.id, player?.name, phase]);

  useEffect(() => {
    function pauseNow() {
      if (phase !== "racing" && phase !== "countdown") return;
      if (paused) return;
      pausedAtRef.current = performance.now();
      setPaused(true);
    }
    function onVisibilityChange() {
      if (document.hidden) pauseNow();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", pauseNow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", pauseNow);
    };
  }, [phase, paused]);

  const submitMutation = trpc.runs.submit.useMutation({
    onMutate: () => setSubmitState("saving"),
    onSuccess: (data) => {
      setResult({
        stars: data.stars,
        rank: data.rank,
        personalBest: data.personalBest,
        leaderboard: data.leaderboard as LeaderboardEntry[],
      });
      setSubmitState("saved");
      if (roomCode) void utils.rooms.get.invalidate({ code: roomCode });
      void ghostQuery.refetch();
    },
    onError: (error) => {
      setSubmitState("error");
      toast.error(`Couldn't save the score: ${error.message}`);
    },
  });

  function submitResult(time: number, finalEvents: RunEvent[]) {
    if (!set) return;
    const identity = player ?? ensurePlayer(name);
    if (!player) setPlayer(identity);
    submitMutation.mutate({
      runId,
      setId: set.id,
      roomCode,
      ownerToken: ownerToken ?? undefined,
      playerId: identity.id,
      playerName: identity.name,
      timeMs: Math.max(1, Math.round(time)),
      misses,
      mode,
      events: finalEvents,
    });
  }

  function finishRace(finalEvents: RunEvent[], time: number) {
    setFinalTime(time);
    setElapsed(time);
    setStepIndex(steps.length);
    setPhase("finished");
    setSelectedColor(null);
    submitResult(time, finalEvents);
  }

  function placeStep() {
    if (phase !== "racing" || paused || !set || !step) return;
    if (selectedColor !== step.color) {
      setNote("Pick the matching part from the tray first.");
      return;
    }
    const time = Math.round(performance.now() - startedAtRef.current);
    const nextEvents = [...events, { step: step.index, t: time, misses }];
    if ("vibrate" in navigator) navigator.vibrate(12);
    setEvents(nextEvents);
    if (stepIndex + 1 >= steps.length) {
      finishRace(nextEvents, time);
      return;
    }
    setStepIndex((value) => value + 1);
    setSelectedColor(null);
    setNote("");
  }

  const placeRef = useRef(placeStep);
  placeRef.current = placeStep;
  const chooseRef = useRef(chooseColor);
  chooseRef.current = chooseColor;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[1-4]$/.test(event.key)) {
        const color = optionsRef.current[Number(event.key) - 1];
        if (color) {
          event.preventDefault();
          chooseRef.current(color);
        }
        return;
      }
      if (event.key !== "Enter") return;
      event.preventDefault();
      placeRef.current();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function startRace() {
    if (!set || starting) return;
    const identity = ensurePlayer(name);
    setPlayer(identity);
    setName(identity.name);
    setStarting(true);
    try {
      if (roomCode) {
        await joinMutation.mutateAsync({
          code: roomCode,
          playerId: identity.id,
          playerName: identity.name,
        });
      }
      let best: typeof ghost = null;
      if (mode === "race") {
        try {
          best = (await utils.runs.best.fetch({
            setId: set.id,
            playerId: identity.id,
            targetPlayerId: ghostTarget?.playerId,
            ownerToken: ownerToken ?? undefined,
            inviteCode: roomCode,
          })) as typeof ghost;
        } catch {
          best = null;
        }
      }
      setGhost(best ? { ...best, playerName: ghostTarget?.name ?? "Your ghost" } : null);
      if (ghostTarget && !best) {
        toast.info(`${ghostTarget.name} hasn't finished a race yet — racing without a ghost.`);
      }
      setPaused(false);
      setStepIndex(0);
      setMisses(0);
      setSelectedColor(null);
      setWrongColor(null);
      setNote("");
      setEvents([]);
      setFinalTime(0);
      setElapsed(0);
      setResult(null);
      setSubmitState("idle");
      setRunId(newRunId());
      setCountdown(3);
      setResetSignal((value) => value + 1);
      setPhase("countdown");
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setStarting(false);
    }
  }

  function chooseColor(color: BrickColor) {
    if (phase !== "racing" || paused || !step) return;
    if (color === step.color) {
      if ("vibrate" in navigator) navigator.vibrate(8);
      setSelectedColor(color);
      setWrongColor(null);
      setNote(`Now place the ${colorLabel(color).toLowerCase()} part.`);
      return;
    }
    setMisses((value) => value + 1);
    if ("vibrate" in navigator) navigator.vibrate([28, 40, 28]);
    setWrongColor(color);
    setNote(`Not this one — the ${colorLabel(color).toLowerCase()} part doesn't go here.`);
    if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
    wrongTimerRef.current = window.setTimeout(() => setWrongColor(null), 500);
  }

  function backToLobby() {
    setPhase("lobby");
    setStepIndex(0);
    setMisses(0);
    setSelectedColor(null);
    setWrongColor(null);
    setNote("");
    setEvents([]);
    setElapsed(0);
    setFinalTime(0);
    setResult(null);
    setSubmitState("idle");
    setGhost(null);
    setPaused(false);
    setRunId(newRunId());
    if (roomCode) void utils.rooms.get.invalidate({ code: roomCode });
  }

  function resumeRace() {
    if (paused && phase === "racing" && startedAtRef.current > 0) {
      startedAtRef.current += performance.now() - pausedAtRef.current;
    }
    setPaused(false);
  }

  async function handleShareResult() {
    if (!set) return;
    setSharingCard(true);
    try {
      const outcome = await shareResultCard({
        title: set.title,
        playerName: player?.name ?? name,
        timeMs: finalTime,
        stars: finishedStars,
        misses,
        steps: steps.length,
        pieces: stats.pieces,
        roomCode,
        inviteUrl: roomCode ? `${window.location.origin}/j/${roomCode}` : null,
        journey: isJourney,
        ghostTimeMs: ghost && ghostEnabled ? ghost.timeMs : null,
      });
      toast.success(
        outcome === "shared"
          ? "Result shared."
          : "Result card downloaded — share it with your friends."
      );
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setSharingCard(false);
    }
  }

  function trapFinishFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function copyInvite() {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/j/${roomCode}`
      );
      toast.success("Invite link copied — send it to a friend.");
    } catch {
      toast.error("Copy failed. Share the room code instead: " + roomCode);
    }
  }

  if (roomCode && roomQuery.isLoading) return <LoadingStage label="Opening the build room…" />;
  if (roomCode && roomQuery.error) {
    return (
      <ProblemCard
        title="This invite doesn't work"
        message={roomQuery.error.message}
        retry={() => roomQuery.refetch()}
        backHref="/"
      />
    );
  }
  if (!roomCode && setQuery.isLoading) return <LoadingStage label="Warming up the bricks…" />;
  if (!roomCode && setQuery.error) {
    return (
      <ProblemCard
        title="This build is private"
        message={`${setQuery.error.message} Open the invite link from the builder, or use the browser where you created it.`}
        retry={() => setQuery.refetch()}
        backHref="/"
      />
    );
  }
  if (!set) return <LoadingStage label="Laying out the baseplate…" />;

  const backHref = roomCode
    ? `/room/${roomCode}`
    : set.canEdit
      ? `/studio/${set.id}`
      : "/";
  const progress = steps.length ? stepIndex / steps.length : 0;
  const isJourney = mode === "journey";
  const finishedStars = starsFromEvents(events, steps.length);

  return (
    <div className="min-h-screen bg-paper pb-10">
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-5 sm:py-7">
        <div className="sr-only" role="status" aria-live="polite">
          {phase === "racing" && step
            ? `Step ${stepIndex + 1} of ${steps.length}. Choose ${colorLabel(step.color)} and place ${
                step.brickIds.length
              } ${step.brickIds.length === 1 ? "brick" : "bricks"}. ${
                misses
              } ${misses === 1 ? "miss" : "misses"}.`
            : phase === "countdown"
              ? `Race starts in ${countdown}.`
              : phase === "finished"
                ? `Finished. ${finishedStars} ${finishedStars === 1 ? "star" : "stars"}, ${misses} ${
                    misses === 1 ? "miss" : "misses"
                  }.`
                : ""}
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-cobalt"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
          <div className="flex items-center gap-2">
            {roomCode ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-cream px-3 py-1 font-mono text-xs font-semibold">
                <Users className="h-3.5 w-3.5" /> {room?.name ?? `ROOM ${roomCode}`}
              </span>
            ) : (
              <span className="rounded-full border-2 border-ink bg-cream px-3 py-1 font-mono text-xs font-semibold">
                SOLO PRACTICE
              </span>
            )}
            <span className="rounded-full border-2 border-ink bg-sun px-3 py-1 font-mono text-xs font-semibold">
              {roomCode ? roomCode : set.status.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="mb-4">
          <h1 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">
            {set.title}
          </h1>
          <p className="mt-1 text-sm text-muted-ink">
            {stats.steps} steps · {stats.pieces} pieces · by {set.ownerName || "the builder"}
            {room ? ` · ${room.members.length} ${room.members.length === 1 ? "builder" : "builders"} in the room` : ""}
          </p>
        </div>

        {(phase === "racing" || phase === "countdown") ? (
          <div className="sticky top-0 z-30 -mx-4 mb-3 flex items-center justify-between gap-2 border-y-2 border-ink/15 bg-paper/95 px-4 py-2 backdrop-blur lg:hidden">
            <div>
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-muted-ink">
                {isJourney ? "Journey" : "Time"}
              </p>
              <p className={`font-mono text-xl font-bold leading-tight ${isJourney ? "text-grass" : "text-ink"}`}>
                {isJourney ? "NO CLOCK" : formatClock(elapsed)}
              </p>
            </div>
            <div className="text-center">
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-muted-ink">Step</p>
              <p className="font-mono text-sm font-bold">
                {Math.min(stepIndex + 1, steps.length)}/{steps.length}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-muted-ink">
                {isJourney ? "Done" : "Stars"}
              </p>
              {isJourney ? (
                <p className="font-mono text-sm font-bold text-grass">{Math.round(progress * 100)}%</p>
              ) : (
                <Stars value={liveStars} size="sm" />
              )}
            </div>
            {ghost ? (
              <button
                type="button"
                onClick={() => setGhostEnabled((value) => !value)}
                aria-pressed={ghostEnabled}
                className={`grid h-11 min-w-11 place-items-center rounded-xl border-2 border-ink px-2 ${
                  ghostEnabled ? "bg-cobalt text-white" : "bg-cream text-ink"
                }`}
                title={ghostEnabled ? "Turn ghost off" : "Turn ghost on"}
              >
                <Ghost className="h-4 w-4" />
                <span className="sr-only">{ghostEnabled ? "Ghost on" : "Ghost off"}</span>
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(340px,1fr)]">
          <section className="panel overflow-hidden">
            <div className="relative h-[260px] sm:h-[380px] lg:h-[540px]">
              <LazyBrickScene
                data={set.data}
                placedStepCount={phase === "lobby" ? steps.length : stepIndex}
                activeStepIndex={phase === "racing" ? stepIndex : null}
                ghostBrickIds={ghostBrickIds}
                highlightColor={step?.color ?? null}
                onGhostBrickClick={placeStep}
                interactive
                autoRotate={phase === "lobby" || phase === "finished"}
                resetSignal={resetSignal}
                ariaLabel={`${set.title} 3D brick build`}
              />

              {phase === "lobby" ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-between gap-2 bg-gradient-to-t from-paper/90 to-transparent p-3">
                  <span className="rounded-full border-2 border-ink bg-paper px-3 py-1 font-mono text-[11px] font-semibold">
                    PREVIEW · drag to orbit
                  </span>
                  <span className="hidden rounded-full border-2 border-ink bg-paper px-3 py-1 font-mono text-[11px] font-semibold sm:inline">
                    {set.data.grid.w} × {set.data.grid.d} studs
                  </span>
                </div>
              ) : null}

              {phase === "racing" || phase === "countdown" ? (
                <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
                  <span className="hidden rounded-full border-2 border-ink bg-paper/95 px-3 py-1.5 font-mono text-xs font-semibold sm:inline-flex">
                    STEP {Math.min(stepIndex + 1, steps.length)}/{steps.length}
                  </span>
                  <div className="flex items-center gap-2">
                    {ghost ? (
                      <>
                        <span className="hidden items-center gap-1.5 rounded-full border-2 border-ink bg-cobalt px-3 py-1.5 font-mono text-xs font-semibold text-white sm:inline-flex">
                          <Ghost className="h-3.5 w-3.5" />
                          GHOST {formatTime(ghost.timeMs)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setGhostEnabled((value) => !value)}
                          aria-pressed={ghostEnabled}
                          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
                            ghostEnabled ? "bg-cobalt text-white" : "bg-paper text-ink"
                          }`}
                        >
                          <Ghost className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">{ghostEnabled ? "Ghost on" : "Ghost off"}</span>
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setResetSignal((value) => value + 1)}
                      className="rounded-full border-2 border-ink bg-paper/95 p-2"
                      aria-label="Reset camera"
                      title="Reset camera"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : null}

              {phase === "countdown" ? (
                <div className="absolute inset-0 grid place-items-center bg-paper/55 backdrop-blur-[2px]">
                  <div className="text-center">
                    <p className="font-mono text-xs font-semibold uppercase tracking-[0.3em] text-ink/60">
                      {countdown > 0 ? "Get ready" : "Build!"}
                    </p>
                    <p
                      key={countdown}
                      className="animate-count font-display text-[7rem] font-bold leading-none text-cobalt drop-shadow-[4px_4px_0_rgba(23,23,31,0.18)]"
                    >
                      {countdown > 0 ? countdown : "GO"}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-ink">
                      Tap the glowing bricks when you've picked the right part.
                    </p>
                  </div>
                </div>
              ) : null}

              {paused ? (
                <div className="absolute inset-0 z-20 grid place-items-center bg-paper/85 p-4 backdrop-blur-sm">
                  <div className="panel w-full max-w-xs p-5 text-center">
                    <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl border-[3px] border-ink bg-sun shadow-brick">
                      <Pause className="h-5 w-5" />
                    </span>
                    <h2 className="mt-3 font-display text-2xl font-bold">Race paused</h2>
                    <p className="mt-1 text-xs text-muted-ink">
                      The clock stopped when you left the tab. Resume when you're ready.
                    </p>
                    <button
                      type="button"
                      onClick={resumeRace}
                      className="btn-brick mt-4 w-full justify-center bg-cobalt text-white"
                    >
                      <Play className="h-4 w-4" /> Resume race
                    </button>
                  </div>
                </div>
              ) : null}

              {ghostFinished ? (
                <div className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-sun px-3 py-2 text-xs font-semibold shadow-brick">
                  <Ghost className="h-3.5 w-3.5" />
                  {ghost?.playerName ?? "Your ghost"} finished — keep going!
                </div>
              ) : null}

              {phase === "racing" && ghostDelta != null ? (
                <div className="absolute bottom-3 left-3 rounded-xl border-2 border-ink bg-paper/95 px-3 py-2 text-xs font-semibold shadow-brick">
                  <span className="inline-flex items-center gap-1.5">
                    <Ghost className="h-3.5 w-3.5 text-cobalt" />
                    {ghostDelta <= 0
                      ? `Ahead of ghost by ${formatTime(Math.abs(ghostDelta))}`
                      : `Ghost ahead by ${formatTime(ghostDelta)}`}
                  </span>
                </div>
              ) : null}
            </div>
          </section>

          <aside className="space-y-4">
            {phase === "lobby" ? (
              <div className="panel p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border-[3px] border-ink bg-brick text-white shadow-brick">
                    <Play className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-2xl font-semibold">Ready to build?</h2>
                    <p className="text-xs text-muted-ink">Race the clock or take a calm journey.</p>
                  </div>
                </div>

                <label className="mt-5 block text-xs font-bold uppercase tracking-wider text-muted-ink" htmlFor="race-name">
                  Your builder name
                </label>
                <input
                  id="race-name"
                  className="brick-input mt-1.5 w-full"
                  value={name}
                  maxLength={24}
                  placeholder="e.g. Brick Maya"
                  onChange={(event) => setName(event.target.value)}
                  onBlur={() => {
                    if (name.trim()) {
                      const identity = ensurePlayer(name);
                      setPlayer(identity);
                      setName(identity.name);
                    }
                  }}
                />

                <div className="mt-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-ink">Mode</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={mode === "race"}
                      onClick={() => setMode("race")}
                      className={`rounded-xl border-[3px] border-ink px-3 py-3 text-left transition ${
                        mode === "race" ? "bg-sun shadow-brick" : "bg-cream hover:bg-paper-deep"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-display text-sm font-semibold">
                        <Flag className="h-4 w-4" /> Race
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-ink">Timer + accuracy stars</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={mode === "journey"}
                      onClick={() => setMode("journey")}
                      className={`rounded-xl border-[3px] border-ink px-3 py-3 text-left transition ${
                        mode === "journey" ? "bg-grass/20 shadow-brick" : "bg-cream hover:bg-paper-deep"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-display text-sm font-semibold">
                        <Wind className="h-4 w-4" /> Journey
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-ink">No clock pressure</span>
                    </button>
                  </div>
                </div>

                <div className="mt-5 rounded-xl border-2 border-dashed border-ink/30 bg-cream/70 p-3 text-xs text-muted-ink">
                  {mode === "race" ? (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <Ghost className="h-4 w-4 text-cobalt" />
                          {ghostTarget ? `${ghostTarget.name}'s ghost:` : "Your best ghost:"}{" "}
                          {ghostPreview ? (
                            <>
                              <strong className="text-ink">{formatTime(ghostPreview.timeMs)}</strong>
                              <Stars value={ghostPreview.stars} size="sm" />
                            </>
                          ) : ghostTarget && friendGhostQuery.isLoading ? (
                            <span>loading…</span>
                          ) : (
                            <span>no finished race yet</span>
                          )}
                        </span>
                        {ghostPreview ? (
                          <button
                            type="button"
                            onClick={() => setGhostEnabled((value) => !value)}
                            aria-pressed={ghostEnabled}
                            className={`shrink-0 rounded-full border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                              ghostEnabled ? "bg-cobalt text-white" : "bg-paper text-ink"
                            }`}
                          >
                            {ghostEnabled ? "On" : "Off"}
                          </button>
                        ) : null}
                      </div>
                      {friendGhosts.length ? (
                        <div className="mt-2.5 border-t-2 border-dashed border-ink/15 pt-2">
                          <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-muted-ink">
                            Race a friend's ghost
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => setGhostTarget(null)}
                              aria-pressed={!ghostTarget}
                              className={`rounded-full border-2 border-ink px-2 py-1 text-[10px] font-semibold ${
                                !ghostTarget ? "bg-cobalt text-white" : "bg-paper text-ink"
                              }`}
                            >
                              Mine
                            </button>
                            {friendGhosts.map((entry) => (
                              <button
                                key={entry.playerId}
                                type="button"
                                onClick={() => setGhostTarget({ playerId: entry.playerId, name: entry.playerName })}
                                aria-pressed={ghostTarget?.playerId === entry.playerId}
                                className={`rounded-full border-2 border-ink px-2 py-1 text-[10px] font-semibold ${
                                  ghostTarget?.playerId === entry.playerId ? "bg-cobalt text-white" : "bg-paper text-ink"
                                }`}
                              >
                                {entry.playerName} · {formatTime(entry.timeMs)}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Wind className="h-4 w-4 text-grass" /> Journey mode hides the clock. Your finish is saved quietly and kept off the race board.
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void startRace()}
                  disabled={starting || !name.trim()}
                  className="btn-brick mt-5 w-full justify-center bg-cobalt text-base text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {starting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />}
                  {starting ? "Joining room…" : mode === "race" ? "Start the race" : "Begin the journey"}
                </button>
                <button
                  type="button"
                  onClick={() => setPracticeOpen(true)}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-muted-ink hover:text-cobalt"
                >
                  <Hand className="h-3.5 w-3.5" /> First time? Practice the two taps (60 seconds)
                </button>

                <div className="mt-4 space-y-2 text-xs text-muted-ink">
                  <p className="flex items-start gap-2">
                    <MousePointerClick className="mt-0.5 h-4 w-4 shrink-0 text-cobalt" />
                    Pick the part shown, then tap the glowing bricks in the 3D view.
                  </p>
                  <p className="flex items-start gap-2">
                    <Hand className="mt-0.5 h-4 w-4 shrink-0 text-cobalt" />
                    Drag to orbit. Every wrong part adds a miss and lowers your stars.
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-wide text-muted-ink/80">
                    Keys 1–4 pick · Enter places · tab away pauses
                  </p>
                </div>

                {room ? (
                  <Link
                    href={`/room/${room.code}`}
                    className="mt-4 flex items-center justify-between rounded-xl border-2 border-ink bg-cream px-3 py-2 text-sm font-semibold hover:bg-paper-deep"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Trophy className="h-4 w-4 text-sun" /> Room leaderboard
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : null}
              </div>
            ) : null}

            {phase === "countdown" ? (
              <div className="panel p-6 text-center">
                <p className="font-display text-2xl font-semibold">Bricks at the ready</p>
                <p className="mt-2 text-sm text-muted-ink">
                  Your first part is a {step ? colorLabel(step.color).toLowerCase() : "mystery"} 1×1
                  {step ? ` ${colorSymbol(step.color)}` : ""}. The tray appears when the countdown ends.
                </p>
              </div>
            ) : null}

            {phase === "racing" && step ? (
              <>
                <div className="panel p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-ink">
                        {isJourney ? "Journey mode" : "Finish time"}
                      </p>
                      {isJourney ? (
                        <p className="font-display text-3xl font-semibold text-grass">No clock</p>
                      ) : (
                        <p className="timer-digits text-4xl font-semibold text-ink">
                          {formatClock(elapsed)}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-ink">
                        {isJourney ? "Progress" : "Live stars"}
                      </p>
                      {isJourney ? (
                        <p className="font-mono text-lg font-semibold">{Math.round(progress * 100)}%</p>
                      ) : (
                        <Stars value={liveStars} size="md" />
                      )}
                      {!isJourney ? (
                        <p className="mt-0.5 text-[11px] text-muted-ink">
                          {misses} {misses === 1 ? "miss" : "misses"}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5" aria-hidden="true">
                    {steps.map((item, index) => (
                      <span
                        key={item.index}
                        className={`h-2.5 flex-1 rounded-full border border-ink/30 ${
                          index < stepIndex
                            ? "bg-grass"
                            : index === stepIndex
                              ? "animate-pulse bg-sun"
                              : "bg-cream"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-muted-ink">
                    STEP {stepIndex + 1} OF {steps.length} · {step.brickIds.length} ×{" "}
                    {colorSymbol(step.color)} {colorLabel(step.color).toLowerCase()}
                  </p>
                </div>

                <div className="panel sticky bottom-2 z-20 p-4 sm:p-5 lg:static">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-semibold">Pick the part</h2>
                    <span className="rounded-full border-2 border-ink bg-cream px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                      {step.brickIds.length} PIECE{step.brickIds.length === 1 ? "" : "S"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-ink">
                    Which colour matches step {stepIndex + 1}? Tap the card. Symbols work too.
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    {options.map((color, index) => {
                      const isCorrect = color === step.color;
                      const isSelected = selectedColor === color;
                      return (
                        <button
                          key={color}
                          type="button"
                          aria-pressed={isSelected}
                          aria-label={`Option ${index + 1}: ${colorLabel(color)}`}
                          onClick={() => chooseColor(color)}
                          className={`part-card relative flex min-h-[64px] items-center gap-2.5 px-3 py-3.5 text-left transition ${
                            isSelected ? "part-card--correct" : ""
                          } ${wrongColor === color ? "animate-shake border-brick bg-brick/10" : ""}`}
                        >
                          <BrickIcon color={color} variant="1x1" className="h-10 w-10 shrink-0" />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold capitalize">
                              <span aria-hidden="true" className="mr-1.5 inline-block w-4 text-center">
                                {colorSymbol(color)}
                              </span>
                              {colorLabel(color)}
                            </span>
                            <span className="block font-mono text-[10px] uppercase tracking-wide text-muted-ink">
                              1 × 1 · KEY {index + 1}
                            </span>
                          </span>
                          {isSelected ? (
                            <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full border-2 border-ink bg-grass text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          ) : null}
                          {isCorrect && selectedColor === step.color ? (
                            <span className="absolute bottom-1.5 right-2 font-mono text-[9px] font-bold uppercase text-grass">
                              match
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={placeStep}
                    disabled={selectedColor !== step.color}
                    className="btn-brick mt-3 w-full justify-center bg-cobalt py-3.5 text-base text-white disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Sparkles className="h-4 w-4" />
                    Place {step.brickIds.length === 1 ? "the brick" : `${step.brickIds.length} bricks`}
                  </button>

                  <p
                    aria-live="polite"
                    className={`mt-2 min-h-[1.25rem] text-xs ${wrongColor ? "font-semibold text-brick" : "text-muted-ink"}`}
                  >
                    {note || "Tap the glowing bricks in the 3D view, or press 1–4 then Enter."}
                  </p>
                </div>
              </>
            ) : null}
          </aside>
        </div>
      </main>

      <PracticeRace
        data={set.data}
        open={practiceOpen}
        onOpenChange={setPracticeOpen}
        onComplete={() => {
          markPracticeSeen();
          toast.success("Practice done — start the real race when you're ready.");
        }}
      />

      {phase === "finished" ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="finish-title"
          onKeyDown={trapFinishFocus}
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/45 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-lg animate-pop overflow-hidden rounded-[2rem] border-[3px] border-ink bg-paper p-6 shadow-brick sm:p-8">
            {!isJourney ? <Confetti /> : null}
            <div className="relative">
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3 py-1 font-mono text-[11px] font-bold uppercase ${
                    isJourney ? "bg-grass/25 text-ink" : "bg-sun"
                  }`}
                >
                  {isJourney ? <Wind className="h-3.5 w-3.5" /> : <Flag className="h-3.5 w-3.5" />}
                  {isJourney ? "Journey complete" : "Build complete"}
                </span>
                <span className="font-mono text-[11px] text-muted-ink">{set.title}</span>
              </div>

              <h2
                id="finish-title"
                ref={finishTitleRef}
                tabIndex={-1}
                className="mt-4 font-display text-4xl font-bold leading-tight outline-none"
              >
                {isJourney ? "You took your time." : "Built it!"}
              </h2>
              <p className="mt-1 text-sm text-muted-ink">
                {isJourney
                  ? "A calm finish. The build is assembled and your progress is saved."
                  : misses === 0
                    ? "A clean run — every part in its place."
                    : `${misses} ${misses === 1 ? "miss" : "misses"} along the way. Still a solid build.`}
              </p>

              <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border-[3px] border-ink bg-cream px-4 py-4">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-ink">
                    {isJourney ? "Journey finish" : "Finish time"}
                  </p>
                  {isJourney ? (
                    <>
                      <p className="font-display text-3xl font-semibold leading-none text-grass">
                        No clock
                      </p>
                      <p className="mt-1 text-[11px] text-muted-ink">Kept off the race board.</p>
                    </>
                  ) : (
                    <p className="timer-digits text-5xl font-semibold leading-none">
                      {formatTime(finalTime)}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-ink">
                    {isJourney ? "Build quality" : "Accuracy stars"}
                  </p>
                  <Stars value={finishedStars} size="xl" animate={!isJourney} />
                  <p className="mt-1 font-mono text-[11px] text-muted-ink">
                    {accuracyPct(events, steps.length)}% clean steps
                  </p>
                </div>
              </div>

              {!isJourney && ghost && ghostEnabled ? (
                <p
                  className={`mt-2 flex items-center justify-center gap-1.5 text-center text-xs font-semibold ${
                    finalTime <= ghost.timeMs ? "text-grass" : "text-muted-ink"
                  }`}
                >
                  <Ghost className="h-3.5 w-3.5" />
                  {finalTime === ghost.timeMs
                    ? `Dead heat with ${ghost.playerName ?? "your ghost"}.`
                    : finalTime < ghost.timeMs
                      ? `You beat ${ghost.playerName ?? "your ghost"} by ${formatTime(ghost.timeMs - finalTime)}.`
                      : `${ghost.playerName ?? "Your ghost"} won by ${formatTime(finalTime - ghost.timeMs)}.`}
                </p>
              ) : null}

              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border-2 border-ink/15 bg-paper-deep/60 px-2 py-2">
                  <p className="font-display text-xl font-semibold">{steps.length}</p>
                  <p className="font-mono text-[9px] uppercase text-muted-ink">steps</p>
                </div>
                <div className="rounded-xl border-2 border-ink/15 bg-paper-deep/60 px-2 py-2">
                  <p className="font-display text-xl font-semibold">{misses}</p>
                  <p className="font-mono text-[9px] uppercase text-muted-ink">misses</p>
                </div>
                <div className="rounded-xl border-2 border-ink/15 bg-paper-deep/60 px-2 py-2">
                  <p className="font-display text-xl font-semibold">{stats.pieces}</p>
                  <p className="font-mono text-[9px] uppercase text-muted-ink">pieces</p>
                </div>
              </div>

              {events.length ? (
                <details className="mt-3 rounded-xl border-2 border-ink/15 bg-cream/60 p-3">
                  <summary className="cursor-pointer font-mono text-[10px] font-bold uppercase tracking-wider text-muted-ink">
                    Step splits{ghost && ghostEnabled && !isJourney ? " vs ghost" : ""}
                  </summary>
                  <div className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1">
                    {events.map((event, index) => {
                      const split = event.t - (index > 0 ? events[index - 1].t : 0);
                      const ghostEvent = ghost?.events[index];
                      const ghostSplit = ghostEvent
                        ? ghostEvent.t - (index > 0 ? (ghost?.events[index - 1]?.t ?? 0) : 0)
                        : null;
                      const delta = ghostSplit != null ? split - ghostSplit : null;
                      return (
                        <div
                          key={`${event.step}-${index}`}
                          className="flex items-center justify-between gap-2 font-mono text-[11px]"
                        >
                          <span className="text-muted-ink">Step {index + 1}</span>
                          <span className="font-semibold">{formatTime(split)}</span>
                          {delta != null ? (
                            <span className={delta <= 0 ? "text-grass" : "text-brick"}>
                              {delta <= 0 ? "−" : "+"}
                              {formatTime(Math.abs(delta))}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </details>
              ) : null}

              <div className="mt-4 min-h-[2.5rem]">
                {submitState === "saving" ? (
                  <p className="flex items-center gap-2 text-sm text-muted-ink">
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving your score…
                  </p>
                ) : null}
                {submitState === "saved" ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-grass">
                      <Check className="h-4 w-4" /> {isJourney ? "Journey saved" : "Score saved"}
                    </span>
                    {result?.personalBest && !isJourney ? (
                      <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-sun px-2 py-0.5 text-[11px]">
                        <Sparkles className="h-3 w-3" /> New personal best
                      </span>
                    ) : null}
                    {!isJourney && roomCode && result?.rank ? (
                      <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-cobalt px-2 py-0.5 text-[11px] text-white">
                        <Medal className="h-3 w-3" /> #{result.rank} in the room
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {submitState === "error" ? (
                  <div className="rounded-xl border-2 border-brick bg-brick/10 p-3 text-sm">
                    <p className="font-semibold text-ink">
                      Couldn't save the score. Your result is safe on this screen.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitState("saving");
                        submitResult(finalTime, events);
                      }}
                      className="btn-brick mt-2 bg-brick px-3 py-1.5 text-xs text-white"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Retry saving
                    </button>
                  </div>
                ) : null}
                {!roomCode && submitState === "saved" ? (
                  <p className="text-xs text-muted-ink">
                    Solo practice is saved to this browser's player. Create a room to race friends.
                  </p>
                ) : null}
              </div>

              {!isJourney && roomCode && result?.leaderboard.length ? (
                <div className="mt-4 rounded-xl border-2 border-ink/15 bg-cream/70 p-3">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-ink">
                    Room standings
                  </p>
                  <div className="mt-1.5 space-y-1">
                    {result.leaderboard.slice(0, 3).map((entry) => (
                      <div
                        key={entry.playerId}
                        className={`flex items-center justify-between gap-2 text-sm ${
                          entry.playerId === player?.id ? "font-bold" : ""
                        }`}
                      >
                        <span className="truncate">
                          {entry.rank}. {entry.playerName}
                          {entry.isCreator ? " · creator" : ""}
                        </span>
                        <span className="flex shrink-0 items-center gap-2 font-mono text-xs">
                          {formatTime(entry.timeMs)}
                          <Stars value={entry.stars} size="sm" />
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void handleShareResult()}
                  disabled={sharingCard}
                  className="btn-brick w-full justify-center bg-cream text-ink disabled:opacity-60"
                >
                  {sharingCard ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
                  {sharingCard ? "Drawing your card…" : "Share result card"}
                </button>
                <button
                  type="button"
                  onClick={backToLobby}
                  className="btn-brick w-full justify-center bg-cobalt text-white"
                >
                  <RotateCcw className="h-4 w-4" /> Race again
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={roomCode ? `/room/${roomCode}` : set.canEdit ? `/studio/${set.id}` : "/"}
                    className="btn-brick justify-center bg-cream text-ink"
                  >
                    <Trophy className="h-4 w-4" /> Leaderboard
                  </Link>
                  {roomCode ? (
                    <button
                      type="button"
                      onClick={() => void copyInvite()}
                      className="btn-brick justify-center bg-sun text-ink"
                    >
                      <Copy className="h-4 w-4" /> Invite a friend
                    </button>
                  ) : (
                    <Link
                      href={set.canEdit ? `/studio/${set.id}` : "/"}
                      className="btn-brick justify-center bg-sun text-ink"
                    >
                      <ArrowRight className="h-4 w-4" /> {set.canEdit ? "Studio" : "Home"}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <span className="sr-only" aria-live="polite">
        {phase === "finished"
          ? `Finished in ${formatTime(finalTime)} with ${finishedStars} stars`
          : `Step ${Math.min(stepIndex + 1, steps.length)} of ${steps.length}`}
      </span>
    </div>
  );
}
