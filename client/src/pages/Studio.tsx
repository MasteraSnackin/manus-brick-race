import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Unlock,
  Users,
  Wand2,
} from "lucide-react";
import { Header } from "@/components/Header";
import { LazyBrickScene } from "@/components/LazyBrickScene";
import { BrickIcon } from "@/components/BrickIcon";
import {
  BRICK_PALETTE,
  BrickColor,
  BrickSetData,
  ChatMessage,
  colorLabel,
  LeaderboardEntry,
} from "@shared/brick";
import { downloadBuildCsv } from "@/lib/exportBuild";
import { trpc } from "@/lib/trpc";
import {
  ensurePlayer,
  getCreatorName,
  getOwnerToken,
  rememberOwnerToken,
} from "@/lib/identity";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface StudioSetDto {
  id: string;
  title: string;
  description: string;
  sourceType: string;
  accent: BrickColor;
  thumbnail: string | null;
  status: "draft" | "locked";
  revisionCount: number;
  isDemo: boolean;
  canEdit: boolean;
  ownerName: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  data: BrickSetData;
  chat: ChatMessage[];
}

interface RoomDto {
  code: string;
  name: string;
  setId: string;
  creatorName: string;
  members: Array<{ playerId: string; name: string; isCreator: boolean }>;
  leaderboard: LeaderboardEntry[];
}

function StepBadge({ number, tone = "cobalt" }: { number: number; tone?: "cobalt" | "red" }) {
  return (
    <span
      className={`relative inline-flex h-7 min-w-9 items-center justify-center rounded-[6px] border-2 border-ink px-2 font-display text-xs font-bold text-white ${
        tone === "red" ? "bg-brick" : "bg-cobalt"
      }`}
    >
      <span className="absolute -top-[3px] left-1.5 h-1.5 w-1.5 rounded-full border border-ink bg-inherit" />
      <span className="absolute -top-[3px] right-1.5 h-1.5 w-1.5 rounded-full border border-ink bg-inherit" />
      {number}
    </span>
  );
}

function StatusBadge({ status }: { status: "draft" | "locked" }) {
  return status === "locked" ? (
    <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink/15 bg-ink px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-paper">
      <Lock className="h-3 w-3" /> Locked
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink/15 bg-sun px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-ink">
      <Unlock className="h-3 w-3" /> Draft
    </span>
  );
}

function PrivateSetPanel({
  onSubmit,
  wrongKey,
}: {
  onSubmit: (token: string) => void;
  wrongKey: boolean;
}) {
  const [value, setValue] = useState("");
  return (
    <div className="container flex min-h-[60vh] items-center justify-center py-12">
      <div className="panel w-full max-w-md p-6 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-ink/15 bg-paper">
          <KeyRound className="h-6 w-6 text-cobalt" />
        </span>
        <h1 className="mt-4 font-display text-3xl font-bold">This set is private</h1>
        <p className="mt-2 text-sm text-muted-ink">
          {wrongKey
            ? "That creator key doesn’t match this set. Check the key and try again."
            : "Open this studio in the browser that created the set, or paste the creator key you saved."}
        </p>
        <form
          className="mt-5 flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (value.trim().length >= 8) onSubmit(value.trim());
          }}
        >
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="Paste creator key"
            className="brick-input text-center font-mono text-xs"
            aria-label="Creator key"
          />
          <button type="submit" className="btn-brick" disabled={value.trim().length < 8}>
            Open studio
          </button>
        </form>
        <Link href="/" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-muted-ink hover:text-ink">
          <ArrowLeft className="h-3 w-3" /> Back home
        </Link>
      </div>
    </div>
  );
}

function ChatPanel({
  set,
  onRevised,
}: {
  set: StudioSetDto;
  onRevised: (next: StudioSetDto) => void;
}) {
  const [message, setMessage] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const revise = trpc.sets.revise.useMutation();
  const locked = set.status === "locked";

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [set.chat.length, revise.isPending]);

  const send = (text: string) => {
    const value = text.trim();
    if (value.length < 2 || revise.isPending || locked) return;
    setMessage("");
    revise.mutate(
      { id: set.id, ownerToken: getOwnerToken(set.id) ?? "", message: value },
      {
        onSuccess: (result) => {
          onRevised(result.set as StudioSetDto);
          toast.success("Build updated");
        },
        onError: (error) => {
          setMessage(value);
          toast.error(error.message);
        },
      }
    );
  };

  const suggestions = ["More red", "Make it taller", "Simplify it", "Rainbow", "Mirror it", "Add a base"];

  return (
    <div className="panel flex min-h-0 flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b-2 border-ink/10 bg-cream px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-ink/15 bg-cobalt text-white">
            <MessageCircle className="h-4 w-4" />
          </span>
          <div>
            <p className="font-display text-sm font-bold">Revise by chat</p>
            <p className="text-[11px] text-muted-ink">
              {set.revisionCount} {set.revisionCount === 1 ? "revision" : "revisions"} · deterministic design assistant
            </p>
          </div>
        </div>
        {locked ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-ink px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-paper">
            <Lock className="h-3 w-3" /> Locked
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-grass/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-grass">
            <Sparkles className="h-3 w-3" /> Editable
          </span>
        )}
      </div>

      <div ref={scrollRef} className="scroll-thin max-h-[340px] min-h-[220px] flex-1 space-y-3 overflow-y-auto bg-paper/60 p-4">
        {set.chat.map((entry, index) => (
          <div
            key={`${entry.at}-${index}`}
            className={`flex ${entry.role === "creator" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl border-2 px-3 py-2 text-sm leading-relaxed ${
                entry.role === "creator"
                  ? "rounded-br-sm border-ink bg-cobalt text-white"
                  : "rounded-bl-sm border-ink/10 bg-cream text-ink"
              }`}
            >
              {entry.role === "assistant" && (
                <span className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-ink">
                  <BrickIcon color="yellow" variant="1x1" className="h-3.5 w-3.5" /> Design assistant
                </span>
              )}
              {entry.text}
            </div>
          </div>
        ))}
        {revise.isPending && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-2xl border-2 border-ink/10 bg-cream px-3 py-2 text-sm text-muted-ink">
              <Loader2 className="h-4 w-4 animate-spin text-cobalt" />
              Restacking bricks…
            </div>
          </div>
        )}
      </div>

      <div className="border-t-2 border-ink/10 bg-cream p-3">
        {!locked && (
          <div className="scroll-thin mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => send(suggestion)}
                disabled={revise.isPending}
                className="shrink-0 rounded-full border border-ink/15 bg-paper px-2.5 py-1 text-[11px] font-semibold text-ink/75 transition-colors hover:border-cobalt hover:text-cobalt disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            send(message);
          }}
        >
          <input
            value={message}
            onChange={(event) => setMessage(event.target.value.slice(0, 240))}
            placeholder={locked ? "Locked — every racer builds this exact set" : "Ask for a change…"}
            className="brick-input flex-1"
            disabled={locked || revise.isPending}
            aria-label="Revision message"
          />
          <button
            type="submit"
            className="btn-brick px-3"
            disabled={locked || revise.isPending || message.trim().length < 2}
            aria-label="Send revision"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        {locked && (
          <p className="mt-2 text-[11px] text-muted-ink">
            Locked builds can’t change, so leaderboard times stay comparable.
          </p>
        )}
      </div>
    </div>
  );
}

function LockCard({ set, onLocked }: { set: StudioSetDto; onLocked: (next: StudioSetDto) => void }) {
  const [open, setOpen] = useState(false);
  const lock = trpc.sets.lock.useMutation();
  return (
    <div className="panel panel-sun p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-ink/20 bg-cream">
          <Lock className="h-5 w-5 text-ink" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">Lock this build</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-ink">
            Locking freezes the design so every racer assembles the same set. You
            can still race it and invite friends.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-brick btn-brick--sm" onClick={() => setOpen(true)}>
              <Lock className="h-3.5 w-3.5" /> Lock build
            </button>
            {set.revisionCount === 0 && (
              <span className="text-[11px] text-muted-ink">
                Tip: try one chat revision first.
              </span>
            )}
          </div>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="border-2 border-ink bg-paper sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Lock {set.title}?</DialogTitle>
            <DialogDescription className="text-muted-ink">
              {set.data.bricks.length} pieces · {set.data.steps.length} steps will be
              frozen. Revisions stop, and every room race uses this exact build.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <button type="button" className="btn-brick btn-brick--ghost" onClick={() => setOpen(false)}>
              Keep revising
            </button>
            <button
              type="button"
              className="btn-brick"
              disabled={lock.isPending}
              onClick={() => {
                const token = getOwnerToken(set.id);
                if (!token) {
                  toast.error("Creator key missing. Reopen this studio from its creator browser.");
                  return;
                }
                lock.mutate(
                  { id: set.id, ownerToken: token },
                  {
                    onSuccess: (next) => {
                      onLocked(next as StudioSetDto);
                      setOpen(false);
                      toast.success("Build locked — ready for racers.");
                    },
                    onError: (error) => toast.error(error.message),
                  }
                );
              }}
            >
              {lock.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Lock it
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InvitePanel({ set }: { set: StudioSetDto }) {
  const token = getOwnerToken(set.id) ?? "";
  const [room, setRoom] = useState<RoomDto | null>(null);
  const [roomName, setRoomName] = useState(`${set.title} room`);
  const existing = trpc.rooms.forSet.useQuery(
    { setId: set.id, ownerToken: token },
    { enabled: Boolean(token) && set.status === "locked", refetchOnWindowFocus: false }
  );
  const create = trpc.rooms.create.useMutation();

  useEffect(() => {
    if (existing.data && !room) setRoom(existing.data as RoomDto);
  }, [existing.data, room]);

  const activeRoom = room ?? (existing.data as RoomDto | undefined) ?? null;
  const link = activeRoom ? `${window.location.origin}/j/${activeRoom.code}` : "";

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Copy failed — select the text manually.");
    }
  };

  return (
    <div className="panel p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-ink/15 bg-brick text-white">
          <Users className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">Invite friends to race</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-ink">
            The invite code is the key to this room. It doesn’t make the build
            public or list it anywhere.
          </p>
        </div>
      </div>

      {activeRoom ? (
        <div className="mt-4 space-y-3">
          <div className="rounded-2xl border-2 border-ink/15 bg-paper p-3 text-center">
            <p className="label-kicker">Room code</p>
            <p className="code-digits mt-1 font-display text-3xl font-bold text-cobalt">
              {activeRoom.code}
            </p>
            <p className="mt-0.5 text-xs text-muted-ink">{activeRoom.name}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-brick flex-1" onClick={() => copy(link, "Invite link")}>
              <Copy className="h-3.5 w-3.5" /> Copy link
            </button>
            <button
              type="button"
              className="btn-brick btn-brick--ghost"
              onClick={() => copy(activeRoom.code, "Room code")}
            >
              Code
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/race/${set.id}?room=${activeRoom.code}`} className="btn-brick btn-brick--red btn-brick--sm">
              <Play className="h-3 w-3" /> Race now
            </Link>
            <Link href={`/room/${activeRoom.code}`} className="btn-brick btn-brick--ghost btn-brick--sm">
              Open room <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <p className="text-[11px] text-muted-ink">
            {activeRoom.members.length} {activeRoom.members.length === 1 ? "builder" : "builders"} in the room ·{" "}
            {activeRoom.leaderboard.length} on the board
          </p>
        </div>
      ) : (
        <form
          className="mt-4 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!token) {
              toast.error("Creator key missing.");
              return;
            }
            const player = ensurePlayer(set.ownerName ?? getCreatorName() ?? "Builder");
            create.mutate(
              {
                setId: set.id,
                ownerToken: token,
                playerId: player.id,
                playerName: player.name,
                name: roomName.trim() || `${set.title} room`,
              },
              {
                onSuccess: (created) => {
                  setRoom(created as RoomDto);
                  toast.success("Room created — share the code.");
                },
                onError: (error) => toast.error(error.message),
              }
            );
          }}
        >
          <label className="label-kicker" htmlFor="room-name">
            Room name
          </label>
          <input
            id="room-name"
            value={roomName}
            onChange={(event) => setRoomName(event.target.value.slice(0, 60))}
            className="brick-input"
          />
          <button type="submit" className="btn-brick w-full" disabled={create.isPending || existing.isLoading}>
            {create.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Creating room…
              </>
            ) : (
              <>
                <Users className="h-4 w-4" /> Create invite room
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}

function CreatorKeyCard({ set }: { set: StudioSetDto }) {
  const token = getOwnerToken(set.id);
  const [revealed, setRevealed] = useState(false);
  if (!token) return null;
  return (
    <div className="panel-flat p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-cobalt" />
          <div>
            <p className="text-xs font-bold">Creator key</p>
            <p className="text-[10px] text-muted-ink">Opens this studio on any browser. Keep it private.</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={revealed ? "Hide creator key" : "Reveal creator key"}
            className="rounded-lg p-1.5 text-muted-ink hover:bg-ink/5"
            onClick={() => setRevealed((value) => !value)}
          >
            {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
          <button
            type="button"
            aria-label="Copy creator key"
            className="rounded-lg p-1.5 text-muted-ink hover:bg-ink/5"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(token);
                toast.success("Creator key copied");
              } catch {
                toast.error("Copy failed");
              }
            }}
          >
            <Copy className="h-4 w-4" />
          </button>
        </div>
      </div>
      <p className="mt-2 break-all rounded-lg bg-paper px-2 py-1.5 font-mono text-[10px] text-muted-ink">
        {revealed ? token : "••••••••••••••••••••••••••••••••"}
      </p>
    </div>
  );
}

export default function Studio() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? "";
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const [token, setToken] = useState<string | null>(() => getOwnerToken(id));
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [tab, setTab] = useState<"steps" | "parts">("steps");

  useEffect(() => {
    setToken(getOwnerToken(id));
    setPreviewCount(null);
    setTab("steps");
  }, [id]);

  const query = trpc.sets.get.useQuery(
    { id, ownerToken: token ?? undefined },
    { enabled: Boolean(id), retry: false, refetchOnWindowFocus: false }
  );
  const set = query.data as StudioSetDto | undefined;
  const remix = trpc.sets.remix.useMutation();
  const steps = set?.data.steps ?? [];
  const stepCount = steps.length;
  const effectivePreview = previewCount === null ? stepCount : Math.min(previewCount, stepCount);
  const activeStep = effectivePreview < stepCount ? effectivePreview : null;

  async function handleRemix() {
    if (!set) return;
    try {
      const result = await remix.mutateAsync({
        id: set.id,
        ownerToken: token ?? undefined,
        creatorName: getCreatorName() || undefined,
      });
      rememberOwnerToken(result.set.id, result.ownerToken);
      toast.success("Your remix is ready — this copy is yours.");
      navigate(`/studio/${result.set.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't remix this build.");
    }
  }

  const cacheSet = (next: StudioSetDto) => {
    utils.sets.get.setData({ id, ownerToken: token ?? undefined }, next as never);
  };

  const errorMessage = query.error?.message ?? "";
  const isForbidden = query.error?.data?.code === "FORBIDDEN" || /private|creator/i.test(errorMessage);
  const isNotFound = query.error?.data?.code === "NOT_FOUND";

  if (!id) {
    navigate("/");
    return null;
  }

  return (
    <div className="min-h-screen">
      <Header />
      {query.isLoading ? (
        <div className="container py-10">
          <div className="panel h-[60vh] animate-pulse bg-cream/60" />
        </div>
      ) : query.isError ? (
        isNotFound ? (
          <div className="container flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
            <BrickIcon color="red" variant="2x2" className="h-16 w-16 opacity-70" />
            <h1 className="font-display text-3xl font-bold">Build not found</h1>
            <p className="max-w-sm text-sm text-muted-ink">
              This link may be old, or the build was created in another profile.
            </p>
            <Link href="/" className="btn-brick">
              Back home
            </Link>
          </div>
        ) : isForbidden ? (
          <PrivateSetPanel
            wrongKey={Boolean(token)}
            onSubmit={(value) => {
              setToken(value);
              rememberOwnerToken(id, value);
            }}
          />
        ) : (
          <div className="container flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
            <p className="font-display text-2xl font-bold">We couldn’t load this studio</p>
            <p className="max-w-md text-sm text-muted-ink">{errorMessage || "Please try again."}</p>
            <button type="button" className="btn-brick" onClick={() => query.refetch()}>
              <RefreshCw className="h-4 w-4" /> Retry
            </button>
          </div>
        )
      ) : !set ? null : (
        <main className="container py-5 lg:py-7">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-ink">
                <Link href="/" className="inline-flex items-center gap-1 hover:text-ink">
                  <ArrowLeft className="h-3 w-3" /> Home
                </Link>
                <span>/</span>
                <span>Studio</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">{set.title}</h1>
                <StatusBadge status={set.status} />
                {set.isDemo && (
                  <span className="rounded-full border border-ink/15 bg-paper-deep px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-ink">
                    Demo · read-only
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-muted-ink">
                {set.data.bricks.length} pieces · {stepCount} steps · {set.data.parts.length} colours
                {set.ownerName ? ` · by ${set.ownerName}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {set.status === "locked" && (
                <Link href={`/race/${set.id}`} className="btn-brick btn-brick--red">
                  <Play className="h-4 w-4" /> Race this build
                </Link>
              )}
              <button
                type="button"
                onClick={() => void handleRemix()}
                disabled={remix.isPending}
                className="btn-brick btn-brick--ghost disabled:opacity-60"
              >
                {remix.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
                {set.canEdit ? "Duplicate" : "Remix this build"}
              </button>
              {set.canEdit && set.status === "locked" && (
                <a href="#invite" className="btn-brick btn-brick--ghost">
                  <Users className="h-4 w-4" /> Invite
                </a>
              )}
              {!set.canEdit && (
                <Link href="/" className="btn-brick btn-brick--ghost">
                  Make your own
                </Link>
              )}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(360px,0.85fr)] lg:items-start">
            <div className="min-w-0 space-y-4">
              <div className="panel overflow-hidden">
                <div className="stage-glow relative h-[360px] sm:h-[460px] lg:h-[540px]">
                  <LazyBrickScene
                    data={set.data}
                    placedStepCount={effectivePreview}
                    activeStepIndex={activeStep}
                    onGhostBrickClick={
                      activeStep !== null
                        ? () => {
                            setPreviewCount(activeStep + 1);
                          }
                        : undefined
                    }
                    interactive
                    autoRotate={activeStep === null}
                    resetSignal={resetSignal}
                    className="h-full w-full"
                  />
                  <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border-2 border-ink/15 bg-cream/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-ink backdrop-blur">
                      {activeStep === null
                        ? `All ${stepCount} steps assembled`
                        : `Previewing step ${activeStep + 1} / ${stepCount}`}
                    </span>
                    <span className="rounded-full border border-ink/15 bg-cream/80 px-2 py-0.5 text-[10px] font-semibold text-muted-ink backdrop-blur">
                      {set.data.baseplate ? `Base ${set.data.baseplate.w}×${set.data.baseplate.d}` : "No baseplate"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setResetSignal((value) => value + 1)}
                    className="absolute right-3 top-3 rounded-xl border-2 border-ink/15 bg-cream/90 px-3 py-1.5 text-[11px] font-bold backdrop-blur hover:border-cobalt"
                  >
                    Reset view
                  </button>
                  {activeStep !== null && (
                    <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl border-2 border-ink/15 bg-cream/90 px-3 py-1.5 text-[11px] font-semibold backdrop-blur">
                      Tap a glowing brick to place that step
                    </div>
                  )}
                </div>

                <div className="border-t-2 border-ink/10 bg-cream p-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label="Previous step"
                      className="rounded-lg border-2 border-ink/15 bg-paper p-1.5 hover:border-cobalt disabled:opacity-40"
                      onClick={() => setPreviewCount(Math.max(0, effectivePreview - 1))}
                      disabled={effectivePreview === 0}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <div className="flex-1">
                      <input
                        type="range"
                        min={0}
                        max={stepCount}
                        value={effectivePreview}
                        onChange={(event) => setPreviewCount(Number(event.target.value))}
                        className="w-full accent-[#2447D8]"
                        aria-label="Assembled steps"
                      />
                      <div className="mt-0.5 flex justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-ink">
                        <span>0 assembled</span>
                        <span>{stepCount} assembled</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Next step"
                      className="rounded-lg border-2 border-ink/15 bg-paper p-1.5 hover:border-cobalt disabled:opacity-40"
                      onClick={() => setPreviewCount(Math.min(stepCount, effectivePreview + 1))}
                      disabled={effectivePreview === stepCount}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      className="btn-brick btn-brick--ghost btn-brick--sm"
                      onClick={() => setPreviewCount(null)}
                    >
                      Show all
                    </button>
                  </div>
                </div>
              </div>

              <div className="panel overflow-hidden">
                <div className="flex items-center gap-1 border-b-2 border-ink/10 bg-cream p-1.5">
                  <button
                    type="button"
                    onClick={() => setTab("steps")}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                      tab === "steps" ? "bg-ink text-paper" : "text-muted-ink hover:text-ink"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" /> Steps ({stepCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("parts")}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                      tab === "parts" ? "bg-ink text-paper" : "text-muted-ink hover:text-ink"
                    }`}
                  >
                    <BrickIcon color="yellow" variant="1x1" className="h-4 w-4" /> Parts (
                    {set.data.bricks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBuildCsv(set.data, set.title)}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-muted-ink hover:bg-paper hover:text-ink"
                    title="Download parts and steps as CSV"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>

                {tab === "steps" ? (
                  <div className="grid max-h-[330px] gap-2 overflow-y-auto p-3 sm:grid-cols-2">
                    {steps.map((step) => {
                      const isActive = step.index === activeStep;
                      return (
                        <button
                          key={step.index}
                          type="button"
                          onClick={() => setPreviewCount(step.index)}
                          className={`flex items-center gap-2.5 rounded-xl border-2 px-2.5 py-2 text-left transition-colors ${
                            isActive
                              ? "border-cobalt bg-cobalt/5"
                              : "border-ink/10 bg-paper/60 hover:border-cobalt/40"
                          }`}
                        >
                          <StepBadge number={step.index + 1} tone={isActive ? "red" : "cobalt"} />
                          <span
                            className="h-4 w-4 shrink-0 rounded-full border-2 border-ink/40"
                            style={{ backgroundColor: BRICK_PALETTE[step.color].hex }}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-bold">{step.title}</span>
                            <span className="block text-[10px] text-muted-ink">
                              {step.brickIds.length} {step.brickIds.length === 1 ? "brick" : "bricks"}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="max-h-[330px] overflow-y-auto p-3">
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {set.data.parts.map((part) => (
                        <div
                          key={part.color}
                          className="flex items-center gap-2 rounded-xl border-2 border-ink/10 bg-paper/60 px-2.5 py-2"
                        >
                          <BrickIcon color={part.color} variant="1x1" className="h-9 w-9" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold">{colorLabel(part.color)}</p>
                            <p className="text-[10px] text-muted-ink">
                              × {part.count} · 1×1 brick{part.count === 1 ? "" : "s"}
                            </p>
                          </div>
                        </div>
                      ))}
                      {set.data.baseplate && (
                        <div className="flex items-center gap-2 rounded-xl border-2 border-dashed border-ink/20 bg-paper/40 px-2.5 py-2">
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-ink/15 bg-paper-deep text-[9px] font-bold">
                            {set.data.baseplate.w}×{set.data.baseplate.d}
                          </span>
                          <div>
                            <p className="text-xs font-bold">Baseplate</p>
                            <p className="text-[10px] text-muted-ink">Included</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {set.canEdit ? (
                <>
                  {set.status === "draft" ? (
                    <>
                      <ChatPanel set={set} onRevised={cacheSet} />
                      <LockCard set={set} onLocked={cacheSet} />
                    </>
                  ) : (
                    <div id="invite" className="scroll-mt-24">
                      <InvitePanel set={set} />
                    </div>
                  )}
                  <CreatorKeyCard set={set} />
                </>
              ) : (
                <div className="panel p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-ink/15 bg-sun">
                      <Wand2 className="h-5 w-5 text-ink" />
                    </span>
                    <div>
                      <h2 className="font-display text-lg font-bold">Demo build</h2>
                      <p className="mt-1 text-xs leading-relaxed text-muted-ink">
                        This is a prebuilt sample. Spin it, scrub the steps, then
                        race it. Make your own to revise and invite friends.
                      </p>
                      <Link href="/#create" className="btn-brick btn-brick--sm mt-3">
                        Make my own
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              <div className="panel-flat p-4">
                <h2 className="font-display text-base font-bold">Build notes</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-ink">{set.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {set.data.parts.map((part) => (
                    <span
                      key={part.color}
                      className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-paper px-2 py-0.5 text-[10px] font-semibold"
                    >
                      <span
                        className="h-2 w-2 rounded-full border border-ink/40"
                        style={{ backgroundColor: BRICK_PALETTE[part.color].hex }}
                      />
                      {colorLabel(part.color)} × {part.count}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
