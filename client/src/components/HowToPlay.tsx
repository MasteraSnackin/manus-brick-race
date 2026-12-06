import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BrickIcon } from "./BrickIcon";
import { Camera, MessageCircle, Lock, Trophy, Users } from "lucide-react";

export function HowToPlay({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-2 border-ink bg-paper p-0 sm:max-w-2xl">
        <div className="border-b-2 border-ink/10 bg-cream px-6 py-5">
          <DialogHeader>
            <p className="label-kicker">Two-minute primer</p>
            <DialogTitle className="font-display text-3xl font-bold">
              How to play
            </DialogTitle>
            <DialogDescription className="text-muted-ink">
              Build a set, lock it, then see who can snap it together fastest.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="grid gap-5 px-6 py-5 sm:grid-cols-2">
          <section className="rounded-2xl border-2 border-ink/10 bg-cream p-4">
            <h3 className="flex items-center gap-2 font-display text-lg font-bold">
              <Camera className="h-5 w-5 text-cobalt" />
              If you're building
            </h3>
            <ol className="mt-3 space-y-2.5 text-sm text-muted-ink">
              <li>
                <strong className="text-ink">1. Capture.</strong> Upload a photo
                or type a short idea.
              </li>
              <li>
                <strong className="text-ink">2. Generate.</strong> You get a
                parts list, steps and a 3D preview.
              </li>
              <li>
                <strong className="text-ink">3. Revise.</strong> Chat a change:
                “more red”, “taller”, “simpler”.
              </li>
              <li>
                <strong className="text-ink">4. Lock.</strong> Every racer will
                assemble exactly this build.
              </li>
              <li>
                <strong className="text-ink">5. Invite.</strong> Share the room
                link or code.
              </li>
            </ol>
          </section>

          <section className="rounded-2xl border-2 border-ink/10 bg-cream p-4">
            <h3 className="flex items-center gap-2 font-display text-lg font-bold">
              <Users className="h-5 w-5 text-brick" />
              If you're racing
            </h3>
            <ol className="mt-3 space-y-2.5 text-sm text-muted-ink">
              <li>
                <strong className="text-ink">1. Open the invite.</strong> No
                account needed.
              </li>
              <li>
                <strong className="text-ink">2. Add your name.</strong> Friends
                see it on the leaderboard.
              </li>
              <li>
                <strong className="text-ink">3. Race.</strong> Pick the matching
                colour, tap the glowing bricks, repeat.
              </li>
              <li>
                <strong className="text-ink">4. Compare.</strong> Finish time,
                accuracy stars, and a ghost of your best run.
              </li>
            </ol>
          </section>
        </div>

        <div className="mx-6 mb-6 grid gap-3 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-2xl border-2 border-ink/10 bg-[#fff6d8] p-4">
            <Trophy className="mt-0.5 h-6 w-6 shrink-0 text-ink" />
            <div className="text-sm">
              <p className="font-display font-bold">Stars = clean first tries</p>
              <p className="mt-1 text-muted-ink">
                3 stars at 90% clean steps, 2 at 70%, otherwise 1. The leaderboard
                sorts by finish time; stars then misses break ties.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border-2 border-ink/10 bg-cream p-4">
            <Lock className="mt-0.5 h-6 w-6 shrink-0 text-cobalt" />
            <div className="text-sm">
              <p className="font-display font-bold">Friends-only by design</p>
              <p className="mt-1 text-muted-ink">
                Uploads and sets are visible only to the creator and invited room
                members. Journey mode is a calm, untimed-feeling finish.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t-2 border-ink/10 bg-cream px-6 py-4 text-xs text-muted-ink">
          <span className="inline-flex items-center gap-2">
            <BrickIcon color="yellow" variant="1x1" className="h-5 w-5" />
            Digital-only fan project. Not affiliated with the LEGO Group.
          </span>
          <MessageCircle className="h-5 w-5 text-ink/40" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
