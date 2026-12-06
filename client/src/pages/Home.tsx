import { useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import {
  ArrowRight,
  Camera,
  Check,
  Clock,
  Download,
  FileJson,
  ImagePlus,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trophy,
  Upload,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { Header } from "@/components/Header";
import { LazyBrickScene } from "@/components/LazyBrickScene";
import { BrickIcon, BrickStack, ColorDots } from "@/components/BrickIcon";
import { HowToPlay } from "@/components/HowToPlay";
import { trpc } from "@/lib/trpc";
import {
  exportCreatorKeys,
  getCreatorName,
  hasSeenHelp,
  importCreatorKeys,
  listOwnedSets,
  markHelpSeen,
  rememberOwnerToken,
  setCreatorName,
} from "@/lib/identity";
import { creatorKeyBackupFilename } from "@/lib/keyVault";
import { prepareImage, PreparedImage } from "@/lib/image";
import { formatTime } from "@shared/brick";

function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="label-kicker">{children}</p>;
}

function Stat({
  icon: Icon,
  value,
  label,
}: {
  icon: typeof Layers;
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-ink/15 bg-cream">
        <Icon className="h-4 w-4 text-cobalt" />
      </span>
      <span>
        <span className="block font-display text-lg font-bold leading-none">{value}</span>
        <span className="text-xs text-muted-ink">{label}</span>
      </span>
    </div>
  );
}

function Hero() {
  const demo = trpc.sets.get.useQuery(
    { id: "demo-rocket" },
    { refetchOnWindowFocus: false, staleTime: 60_000 }
  );
  const stats = demo.data
    ? { pieces: demo.data.data.bricks.length, steps: demo.data.data.steps.length }
    : null;

  return (
    <section className="relative overflow-hidden border-b-2 border-ink/10">
      <div className="pointer-events-none absolute -right-24 top-10 h-72 w-72 rounded-full bg-sun/30 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 bottom-0 h-64 w-64 rounded-full bg-cobalt/10 blur-3xl" />
      <div className="container relative grid gap-10 py-10 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:py-16">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-ink/15 bg-cream px-3 py-1.5 text-xs font-semibold">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-grass" />
            A Manus playground for builders
            <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-paper">
              friends only
            </span>
          </div>
          <h1 className="mt-6 font-display text-[3.3rem] font-bold leading-[0.92] sm:text-6xl lg:text-[4.6rem]">
            Your picture,
            <br />
            <span className="relative inline-block">
              stacked.
              <span className="absolute -bottom-1 left-0 -z-10 h-4 w-[94%] -rotate-1 rounded-sm bg-sun sm:h-5" />
            </span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-ink">
            Turn a photo or a one-line idea into a brick set — parts list, build
            steps and a 3D preview included. Revise it by chat, lock it, then race
            friends to snap it together.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#create" className="btn-brick btn-brick--lg">
              Start a build
              <ArrowRight className="h-4 w-4" />
            </a>
            <Link href="/race/demo-rocket" className="btn-brick btn-brick--ghost btn-brick--lg">
              <Play className="h-4 w-4" />
              Race the demo
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-7 gap-y-3">
            <Stat icon={Layers} value="8–16" label="build steps" />
            <Stat icon={Users} value="2–8" label="friends per room" />
            <Stat icon={Clock} value="~60s" label="per race" />
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-xl lg:mx-0">
          <div className="absolute -left-2 top-5 z-20 -rotate-6 rounded-xl border-2 border-ink bg-brick px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white shadow-brick">
            Private rooms
          </div>
          <div className="absolute -right-1 bottom-12 z-20 rotate-3 rounded-xl border-2 border-ink bg-sun px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink shadow-brick">
            <span className="inline-flex items-center gap-1">
              3 stars <Star className="h-3.5 w-3.5 fill-ink" /> clean build
            </span>
          </div>
          <div className="panel overflow-hidden">
            <div className="stage-glow relative h-[330px] sm:h-[410px]">
              {demo.data ? (
                <LazyBrickScene
                  data={demo.data.data}
                  autoRotate
                  interactive
                  placedStepCount={demo.data.data.steps.length}
                  className="h-full w-full"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  {demo.isLoading ? (
                    <Loader2 className="h-8 w-8 animate-spin text-cobalt" />
                  ) : (
                    <p className="max-w-xs text-center text-sm text-muted-ink">
                      Demo build unavailable right now. Start your own above.
                    </p>
                  )}
                </div>
              )}
              <div className="pointer-events-none absolute left-4 top-4 rounded-full border-2 border-ink/15 bg-cream/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-ink backdrop-blur">
                Demo · {demo.data?.title ?? "Orbit Rocket"}
              </div>
              {stats && (
                <div className="pointer-events-none absolute bottom-4 left-4 rounded-xl border-2 border-ink/15 bg-cream/90 px-3 py-1.5 text-xs font-semibold backdrop-blur">
                  {stats.pieces} pieces · {stats.steps} steps
                </div>
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between px-1 text-xs text-muted-ink">
            <span>Drag to spin · scroll to zoom</span>
            <Link href="/race/demo-rocket" className="ink-link">
              Race it →
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function FirstRunTip() {
  const [visible, setVisible] = useState(() => !hasSeenHelp());
  const [helpOpen, setHelpOpen] = useState(false);
  if (!visible) return null;
  return (
    <>
      <div className="container mt-6">
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border-2 border-ink/15 bg-[#fff6d8] px-4 py-3 sm:flex-row sm:items-center">
          <p className="flex items-start gap-2 text-sm">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brick" />
            <span>
              <strong>New here?</strong> Build a set from a photo, then invite a
              friend to race it. The demo room is open if you want to try racing
              first.
            </span>
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="btn-brick btn-brick--sm"
              onClick={() => {
                setHelpOpen(true);
                markHelpSeen();
              }}
            >
              Show me how
            </button>
            <button
              type="button"
              aria-label="Dismiss tip"
              className="rounded-lg p-1.5 text-muted-ink hover:bg-ink/5"
              onClick={() => {
                markHelpSeen();
                setVisible(false);
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
      <HowToPlay open={helpOpen} onOpenChange={setHelpOpen} />
    </>
  );
}

const PROMPT_IDEAS = ["Rocket", "Cozy house", "Heart", "Castle", "Robot", "Cat"];

function CreatorCard() {
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<"image" | "prompt">("image");
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [name, setName] = useState(() => getCreatorName());
  const [prepared, setPrepared] = useState<PreparedImage | null>(null);
  const [complexity, setComplexity] = useState<"quick" | "standard" | "detailed">("standard");
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const create = trpc.sets.create.useMutation();

  const canGenerate =
    !create.isPending &&
    !preparing &&
    ((tab === "image" && prepared) || (tab === "prompt" && prompt.trim().length >= 3));

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setPreparing(true);
    try {
      const result = await prepareImage(file);
      setPrepared(result);
      if (!title) setTitle("");
    } catch (uploadError) {
      setPrepared(null);
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
    } finally {
      setPreparing(false);
    }
  };

  const generate = () => {
    if (!canGenerate) return;
    setError(null);
    const creatorName = name.trim() || "Builder";
    setCreatorName(creatorName);
    create.mutate(
      {
        sourceType: tab,
        prompt: tab === "prompt" ? prompt.trim() : undefined,
        image: tab === "image" ? prepared?.grid : undefined,
        thumbnail: tab === "image" ? prepared?.thumbnail : undefined,
        title: title.trim() || undefined,
        creatorName,
        complexity,
      },
      {
        onSuccess: (data) => {
          rememberOwnerToken(data.set.id, data.ownerToken);
          toast.success(`${data.set.title} is ready to revise.`);
          navigate(`/studio/${data.set.id}`);
        },
        onError: (mutationError) => setError(mutationError.message),
      }
    );
  };

  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b-2 border-ink/10 bg-cream px-4 py-3">
        <div className="flex rounded-xl border-2 border-ink/15 bg-paper p-1">
          <button
            type="button"
            onClick={() => {
              setTab("image");
              setError(null);
            }}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              tab === "image" ? "bg-ink text-paper" : "text-muted-ink hover:text-ink"
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Upload a photo
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("prompt");
              setError(null);
            }}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              tab === "prompt" ? "bg-ink text-paper" : "text-muted-ink hover:text-ink"
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" />
            Type a prompt
          </button>
        </div>
        <span className="hidden text-[10px] font-bold uppercase tracking-[0.14em] text-muted-ink sm:block">
          Step 1 · Capture
        </span>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {tab === "image" ? (
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => handleFile(event.target.files?.[0])}
            />
            {prepared ? (
              <div className="flex items-center gap-3 rounded-2xl border-2 border-ink/15 bg-paper p-3">
                <img
                  src={prepared.thumbnail}
                  alt="Your uploaded photo preview"
                  className="h-20 w-20 rounded-xl border-2 border-ink/15 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{prepared.fileName}</p>
                  <p className="text-xs text-muted-ink">
                    We’ll sample it into an 8×8 stud mosaic.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      className="btn-brick btn-brick--ghost btn-brick--sm"
                      onClick={() => fileRef.current?.click()}
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-muted-ink hover:bg-ink/5"
                      onClick={() => setPrepared(null)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  handleFile(event.dataTransfer.files?.[0]);
                }}
                className={`flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-10 text-center transition-colors ${
                  dragging
                    ? "border-cobalt bg-cobalt/5"
                    : "border-ink/25 bg-paper hover:border-cobalt hover:bg-cobalt/5"
                }`}
              >
                {preparing ? (
                  <Loader2 className="h-8 w-8 animate-spin text-cobalt" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-ink/15 bg-cream">
                    <Upload className="h-5 w-5 text-cobalt" />
                  </span>
                )}
                <span className="font-display text-base font-bold">
                  {preparing ? "Reading your photo…" : "Drop a photo here, or browse"}
                </span>
                <span className="text-xs text-muted-ink">
                  JPG, PNG or WebP · up to 8 MB · stays private
                </span>
              </button>
            )}
          </div>
        ) : (
          <div>
            <label className="label-kicker" htmlFor="build-prompt">
              What should we build?
            </label>
            <textarea
              id="build-prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value.slice(0, 280))}
              placeholder="A sleepy orange cat on a tiny hill"
              rows={3}
              className="brick-input mt-1.5 resize-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-muted-ink">Try:</span>
              {PROMPT_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setPrompt(idea)}
                  className="rounded-full border border-ink/15 bg-cream px-2.5 py-1 text-[11px] font-semibold text-ink/75 transition-colors hover:border-cobalt hover:text-cobalt"
                >
                  {idea}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-muted-ink">
              {prompt.trim().length}/280 · keywords map to a library of 12 brick
              models; unknown ideas get a deterministic surprise.
            </p>
          </div>
        )}

        <div>
          <p className="label-kicker">Build pace</p>
          <div className="mt-1.5 grid grid-cols-3 gap-2" role="group" aria-label="Build pace">
            {[
              { value: "quick", label: "Quick", hint: "8×8 · 6–8 steps" },
              { value: "standard", label: "Standard", hint: "10×10 · up to 12" },
              { value: "detailed", label: "Detailed", hint: "12×12 · up to 16" },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={complexity === option.value}
                onClick={() => setComplexity(option.value as typeof complexity)}
                className={`rounded-xl border-2 px-2 py-2 text-left transition ${
                  complexity === option.value
                    ? "border-ink bg-sun shadow-brick"
                    : "border-ink/15 bg-paper hover:border-cobalt/50"
                }`}
              >
                <span className="block text-xs font-bold">{option.label}</span>
                <span className="block text-[10px] text-muted-ink">{option.hint}</span>
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-muted-ink">
            Photos get a larger, more detailed mosaic at a slower pace; prompts
            keep the same step budgets.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label-kicker" htmlFor="build-title">
              Build title <span className="font-normal lowercase tracking-normal">(optional)</span>
            </label>
            <input
              id="build-title"
              value={title}
              onChange={(event) => setTitle(event.target.value.slice(0, 60))}
              placeholder="e.g. Rocket for Ada"
              className="brick-input mt-1.5"
            />
          </div>
          <div>
            <label className="label-kicker" htmlFor="creator-name">
              Your name
            </label>
            <input
              id="creator-name"
              value={name}
              onChange={(event) => setName(event.target.value.slice(0, 24))}
              placeholder="Builder"
              className="brick-input mt-1.5"
            />
          </div>
        </div>

        {error && (
          <div className="flex items-start justify-between gap-3 rounded-xl border-2 border-brick/40 bg-[#fff1ef] px-3 py-2.5 text-sm">
            <span className="text-brick">{error}</span>
            <button
              type="button"
              onClick={generate}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-ink underline underline-offset-2"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        )}

        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <p className="flex items-center gap-1.5 text-[11px] text-muted-ink">
            <Lock className="h-3.5 w-3.5" />
            Only you and invited room members can see this build.
          </p>
          <button
            type="button"
            onClick={generate}
            disabled={!canGenerate}
            className="btn-brick w-full sm:w-auto"
          >
            {create.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Stacking bricks…
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                Generate my brick set
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function CreatorSection() {
  return (
    <section id="create" className="container scroll-mt-20 py-12 lg:py-16">
      <div className="grid gap-7 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
        <div className="lg:sticky lg:top-24">
          <Kicker>Creator studio · step 1</Kicker>
          <h2 className="mt-2 font-display text-4xl font-bold leading-[0.98] sm:text-5xl">
            Bring an idea.
            <br />
            Leave with a build.
          </h2>
          <p className="mt-4 max-w-md text-muted-ink">
            The generator is deterministic and demo-safe: no AI key needed. Every
            result comes with a parts list, ordered steps and a 3D model you can
            spin.
          </p>
          <ul className="mt-6 space-y-3 text-sm">
            {[
              ["Photo → adaptive 8–12 stud mosaic", "Sampled at 24×24, eye-matched to the closest brick colours, with a selective raised relief."],
              ["Prompt → 12-model library", "Rocket, house, tree, heart, duck, robot, castle, flower, car, trophy, cat, mountain."],
              ["Chat revisions", "Recolour, stretch, simplify, mirror or add a base — then lock."],
            ].map(([heading, body]) => (
              <li key={heading} className="flex gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-grass/15">
                  <Check className="h-3.5 w-3.5 text-grass" />
                </span>
                <span>
                  <strong className="text-ink">{heading}.</strong>{" "}
                  <span className="text-muted-ink">{body}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex items-center gap-2 rounded-xl border-2 border-ink/10 bg-cream px-3 py-2 text-xs text-muted-ink">
            <KeyRound className="h-4 w-4 text-cobalt" />
            Your browser keeps a creator key for each build. Copy it from the
            studio to open the same set elsewhere.
          </div>
        </div>
        <CreatorCard />
      </div>
    </section>
  );
}

function YourBuilds() {
  const [owned, setOwned] = useState(() => listOwnedSets());
  const [search, setSearch] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mine = trpc.sets.listMine.useQuery(
    { items: owned },
    { enabled: owned.length > 0, refetchOnWindowFocus: false }
  );
  const builds = mine.data ?? [];
  const visibleBuilds = builds.filter((set) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return `${set.title} ${set.status}`.toLowerCase().includes(query);
  });

  function downloadBackup() {
    if (owned.length === 0) return;
    const blob = new Blob([exportCreatorKeys()], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = creatorKeyBackupFilename();
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast.success("Creator keys downloaded — keep this file private.");
  }

  async function importBackup(file: File) {
    try {
      const result = importCreatorKeys(await file.text());
      setOwned(listOwnedSets());
      if (result.imported === 0) {
        toast.success(
          `No new keys found${result.skipped ? ` — ${result.skipped} duplicate or invalid entries skipped` : ""}.`
        );
      } else {
        toast.success(
          `Imported ${result.imported} creator ${result.imported === 1 ? "key" : "keys"}${
            result.skipped ? ` · ${result.skipped} skipped` : ""
          }.`
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't import that key file.");
    }
  }

  return (
    <section className="border-y-2 border-ink/10 bg-paper-deep/40 py-12">
      <div className="container">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Kicker>Your workbench</Kicker>
            <h2 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
              Your builds
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-muted-ink">
              Saved on this browser · {owned.length} {owned.length === 1 ? "build" : "builds"}
            </p>
            <button
              type="button"
              onClick={downloadBackup}
              disabled={owned.length === 0}
              className="btn-brick btn-brick--ghost btn-brick--sm disabled:opacity-45"
              title="Download a private backup of your creator keys"
            >
              <Download className="h-3.5 w-3.5" /> Export keys
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-brick btn-brick--ghost btn-brick--sm"
              title="Import creator keys from a backup file"
            >
              <FileJson className="h-3.5 w-3.5" /> Import keys
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Choose a creator-key backup file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importBackup(file);
                event.target.value = "";
              }}
            />
          </div>
        </div>

        {owned.length > 0 ? (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <label className="relative min-w-[220px] max-w-sm flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-ink" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search your builds"
                aria-label="Search your builds"
                className="brick-input w-full py-2 pl-9 pr-3 text-sm"
              />
            </label>
            <p className="text-xs text-muted-ink">
              <KeyRound className="mr-1 inline h-3.5 w-3.5" /> Export a private key backup before
              clearing browser data or switching devices.
            </p>
          </div>
        ) : null}

        {owned.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink/20 bg-cream/60 px-6 py-10 text-center">
            <BrickIcon color="yellow" variant="2x2" className="h-12 w-12 opacity-70" />
            <p className="font-display text-lg font-bold">No builds yet</p>
            <p className="max-w-sm text-sm text-muted-ink">
              Upload a photo or type an idea above. Your first set lands here with
              its creator key.
            </p>
            <a href="#create" className="btn-brick btn-brick--sm mt-2">
              Make my first build
            </a>
          </div>
        ) : mine.isLoading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {owned.slice(0, 3).map((item) => (
              <div key={item.id} className="panel h-48 animate-pulse bg-cream/60" />
            ))}
          </div>
        ) : (mine.data?.length ?? 0) === 0 ? (
          <p className="mt-6 rounded-xl border-2 border-ink/10 bg-cream px-4 py-3 text-sm text-muted-ink">
            The saved keys on this browser don’t match any live build. They may
            have been created in another profile.
          </p>
        ) : visibleBuilds.length === 0 ? (
          <p className="mt-6 rounded-xl border-2 border-ink/10 bg-cream px-4 py-3 text-sm text-muted-ink">
            No builds match “{search.trim()}”. Try a different title.
          </p>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleBuilds.map((set) => (
              <div key={set.id} className="panel flex flex-col overflow-hidden">
                <div className="stage-glow relative flex h-32 items-center justify-center border-b-2 border-ink/10">
                  {set.thumbnail ? (
                    <img
                      src={set.thumbnail}
                      alt={`${set.title} source photo`}
                      className="h-24 w-24 rounded-xl border-2 border-ink/15 object-cover shadow-brick"
                    />
                  ) : (
                    <BrickStack parts={set.parts} accent={set.accent} className="h-24 w-28" />
                  )}
                  <span className="absolute right-2 top-2 rounded-full border border-ink/15 bg-cream px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-ink">
                    {set.status}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h3 className="font-display text-xl font-bold leading-tight">{set.title}</h3>
                  <p className="text-xs text-muted-ink">
                    {set.pieces} pieces · {set.steps} steps · {set.colors} colours
                  </p>
                  <ColorDots parts={set.parts} />
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    <Link href={`/studio/${set.id}`} className="btn-brick btn-brick--ghost btn-brick--sm">
                      Open studio
                    </Link>
                    {set.status === "locked" && (
                      <Link href={`/race/${set.id}`} className="btn-brick btn-brick--red btn-brick--sm">
                        <Play className="h-3 w-3" /> Race
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function DemoBuilds() {
  const demos = trpc.sets.demos.useQuery(undefined, {
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  });
  const room = trpc.rooms.get.useQuery(
    { code: "DEMO" },
    { refetchOnWindowFocus: false, staleTime: 30_000 }
  );

  return (
    <section id="demos" className="container scroll-mt-20 py-12 lg:py-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Kicker>No upload needed</Kicker>
          <h2 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
            Demo builds
          </h2>
          <p className="mt-2 max-w-xl text-sm text-muted-ink">
            Prebuilt, locked and ready to race. The Demo Builders room already has
            three sample times on the board.
          </p>
        </div>
        <Link href="/j/DEMO" className="btn-brick btn-brick--sun btn-brick--sm">
          <Users className="h-3.5 w-3.5" /> Join the demo room
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(demos.data ?? []).map((set) => (
          <div key={set.id} className="panel group flex flex-col overflow-hidden">
            <div className="stage-glow relative flex h-36 items-center justify-center border-b-2 border-ink/10">
              <BrickStack
                parts={set.parts}
                accent={set.accent}
                className="h-28 w-32 transition-transform duration-300 group-hover:-translate-y-1 group-hover:scale-105"
              />
              <span className="absolute left-2 top-2 rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-paper">
                Demo
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-2 p-4">
              <h3 className="font-display text-xl font-bold">{set.title}</h3>
              <p className="line-clamp-2 text-xs leading-relaxed text-muted-ink">
                {set.description}
              </p>
              <p className="text-xs font-semibold">
                {set.pieces} pieces · {set.steps} steps
              </p>
              <ColorDots parts={set.parts} />
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                <Link href={`/race/${set.id}`} className="btn-brick btn-brick--red btn-brick--sm">
                  <Play className="h-3 w-3" /> Race demo
                </Link>
                <Link
                  href={`/studio/${set.id}`}
                  className="btn-brick btn-brick--ghost btn-brick--sm"
                >
                  View build
                </Link>
              </div>
            </div>
          </div>
        ))}
        {demos.isLoading &&
          [0, 1, 2].map((key) => (
            <div key={key} className="panel h-64 animate-pulse bg-cream/60" />
          ))}
        {demos.isError && (
          <div className="panel col-span-full flex items-center justify-between gap-3 p-4 text-sm">
            <span className="text-brick">Demo builds couldn’t load.</span>
            <button
              type="button"
              onClick={() => demos.refetch()}
              className="btn-brick btn-brick--sm"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        )}
      </div>

      {room.data && room.data.leaderboard.length > 0 && (
        <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl border-2 border-ink/15 bg-cream px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-ink/15 bg-sun/40">
              <Star className="h-5 w-5 fill-ink text-ink" />
            </span>
            <div>
              <p className="font-display text-base font-bold">
                Demo Builders · room code <span className="code-digits text-cobalt">DEMO</span>
              </p>
              <p className="text-xs text-muted-ink">
                Fastest sample: {room.data.leaderboard[0].playerName} at{" "}
                {formatTime(room.data.leaderboard[0].timeMs)} ·{" "}
                {room.data.leaderboard[0].stars}★
              </p>
            </div>
          </div>
          <Link href="/room/DEMO" className="btn-brick btn-brick--ghost btn-brick--sm">
            See the leaderboard <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { icon: Camera, title: "Capture", body: "Drop a photo or type a one-line idea." },
    { icon: Wand2, title: "Generate & revise", body: "Spin the 3D build, then chat a change." },
    { icon: Lock, title: "Lock & invite", body: "Share a room code with your friends." },
    { icon: Trophy, title: "Race & compare", body: "Times, stars and a best-run ghost." },
  ];
  return (
    <section className="border-t-2 border-ink/10 bg-ink py-12 text-paper">
      <div className="container">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-paper/50">
              The loop
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
              Capture → Generate → Revise → Lock → Race
            </h2>
          </div>
          <p className="max-w-sm text-sm text-paper/60">
            Desktop is the workbench for building. A phone is enough to open an
            invite and race a short set.
          </p>
        </div>
        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <div
              key={step.title}
              className="rounded-2xl border-2 border-paper/15 bg-paper/5 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sun text-ink">
                  <step.icon className="h-5 w-5" />
                </span>
                <span className="font-display text-3xl font-bold text-paper/25">
                  0{index + 1}
                </span>
              </div>
              <h3 className="mt-3 font-display text-lg font-bold">{step.title}</h3>
              <p className="mt-1 text-sm text-paper/60">{step.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t-2 border-ink/10 bg-paper py-8">
      <div className="container flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <BrickIcon color="blue" variant="1x2" className="h-7 w-14" />
          <div className="text-xs text-muted-ink">
            <p className="font-display text-sm font-bold text-ink">Manus Brick Race</p>
            <p>Digital-only fan project. Not affiliated with the LEGO Group.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-ink">
          <a href="#create" className="hover:text-ink">
            Create
          </a>
          <Link href="/j/DEMO" className="hover:text-ink">
            Demo room
          </Link>
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3" /> Uploads stay private
          </span>
        </div>
      </div>
    </footer>
  );
}

export default function Home() {
  return (
    <div className="min-h-screen">
      <Header />
      <main>
        <Hero />
        <FirstRunTip />
        <CreatorSection />
        <YourBuilds />
        <DemoBuilds />
        <HowItWorks />
      </main>
      <Footer />
    </div>
  );
}
