import { useEffect, useMemo, useState } from "react";
import { Check, Hand, MousePointerClick, RotateCcw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LazyBrickScene } from "./LazyBrickScene";
import { BrickIcon } from "./BrickIcon";
import {
  BrickColor,
  BrickSetData,
  colorLabel,
  trayOptions,
} from "@shared/brick";
import { markPracticeSeen } from "@/lib/identity";

export function PracticeRace({
  data,
  open,
  onOpenChange,
  onComplete,
}: {
  data: BrickSetData;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: () => void;
}) {
  const steps = useMemo(() => data.steps.slice(0, 3), [data]);
  const [stepIndex, setStepIndex] = useState(0);
  const [selected, setSelected] = useState<BrickColor | null>(null);
  const [wrong, setWrong] = useState<BrickColor | null>(null);
  const [note, setNote] = useState("");

  const step = steps[stepIndex];
  const done = stepIndex >= steps.length;
  const options = useMemo(() => {
    if (!step) return [];
    return trayOptions(
      step.color,
      data.parts.map((part) => part.color),
      step.index * 37 + 11
    );
  }, [data.parts, step]);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    setSelected(null);
    setWrong(null);
    setNote("");
  }, [open]);

  function choose(color: BrickColor) {
    if (!step) return;
    if (color === step.color) {
      setSelected(color);
      setWrong(null);
      setNote(`Now tap the glowing bricks or press Place.`);
      return;
    }
    setWrong(color);
    setNote(`Not the ${colorLabel(color).toLowerCase()} one — look for ${colorLabel(step.color).toLowerCase()}.`);
    window.setTimeout(() => setWrong(null), 450);
  }

  function place() {
    if (!step || selected !== step.color) {
      setNote("Pick the matching part card first.");
      return;
    }
    if (stepIndex + 1 >= steps.length) {
      setStepIndex(steps.length);
      return;
    }
    setStepIndex((value) => value + 1);
    setSelected(null);
    setNote("");
  }

  function reset() {
    setStepIndex(0);
    setSelected(null);
    setWrong(null);
    setNote("");
  }

  function finish() {
    markPracticeSeen();
    onComplete();
    onOpenChange(false);
  }

  function handleOpenChange(next: boolean) {
    if (!next) markPracticeSeen();
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto border-2 border-ink bg-paper p-0 sm:max-w-lg">
        <div className="border-b-2 border-ink/10 bg-cream px-5 py-4">
          <p className="label-kicker">60-second practice</p>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-bold">Learn the two taps</DialogTitle>
            <DialogDescription className="text-muted-ink">
              Pick the part, then tap the glowing bricks. No timer, no score — just the rhythm.
            </DialogDescription>
          </DialogHeader>
        </div>

        {done ? (
          <div className="px-5 py-7 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border-[3px] border-ink bg-grass text-white shadow-brick">
              <Check className="h-8 w-8" />
            </span>
            <h3 className="mt-4 font-display text-3xl font-bold">You've got it.</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-ink">
              In the real race the clock starts after a countdown. Wrong part cards add a miss and lower
              your accuracy stars, so take the extra second to match the colour.
            </p>
            <button type="button" onClick={finish} className="btn-brick mt-5 w-full justify-center bg-cobalt text-white">
              Start the real race
            </button>
            <button
              type="button"
              onClick={reset}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-ink hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Practice again
            </button>
          </div>
        ) : (
          <div className="space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border-2 border-ink bg-sun px-2.5 py-1 font-mono text-[10px] font-bold uppercase">
                Practice step {stepIndex + 1}/{steps.length}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-ink">
                <Hand className="h-3.5 w-3.5" /> Drag the model to orbit
              </span>
            </div>

            <div className="h-[190px] overflow-hidden rounded-2xl border-2 border-ink/15 bg-cream/60 sm:h-[230px]">
              <LazyBrickScene
                data={data}
                placedStepCount={stepIndex}
                activeStepIndex={step ? step.index : null}
                highlightColor={step?.color ?? null}
                onGhostBrickClick={place}
                interactive
                className="h-full w-full"
                ariaLabel="Practice brick build"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-base font-semibold">
                Which part goes on next?
              </p>
              <span className="font-mono text-[10px] text-muted-ink">
                {step ? colorLabel(step.color) : ""}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {options.map((color) => {
                const isSelected = selected === color;
                return (
                  <button
                    key={color}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => choose(color)}
                    className={`part-card flex items-center gap-2 px-2.5 py-2.5 text-left ${
                      isSelected ? "part-card--correct" : ""
                    } ${wrong === color ? "animate-shake border-brick bg-brick/10" : ""}`}
                  >
                    <BrickIcon color={color} variant="1x1" className="h-8 w-8 shrink-0" />
                    <span className="truncate text-xs font-semibold capitalize">{colorLabel(color)}</span>
                    {isSelected ? <Check className="ml-auto h-4 w-4 text-grass" /> : null}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={place}
              disabled={selected !== step?.color}
              className="btn-brick w-full justify-center bg-cobalt text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <MousePointerClick className="h-4 w-4" /> Place the brick
            </button>
            <p className={`min-h-[1.1rem] text-[11px] ${wrong ? "font-semibold text-brick" : "text-muted-ink"}`}>
              {note || "Tap the part card first, then the glowing bricks in the model."}
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
