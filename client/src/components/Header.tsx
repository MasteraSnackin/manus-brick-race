import { useState } from "react";
import { CircleHelp, Lock } from "lucide-react";
import { Link } from "wouter";
import { HowToPlay } from "./HowToPlay";
import { Logo } from "./Logo";

export function Header() {
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <>
      <header className="sticky top-0 z-40 border-b-2 border-ink/10 bg-paper/90 backdrop-blur-md">
        <div className="container flex h-16 items-center justify-between gap-3">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm font-semibold md:flex">
            <a href="/#create" className="text-ink/75 transition-colors hover:text-cobalt">
              Create a set
            </a>
            <a href="/#demos" className="text-ink/75 transition-colors hover:text-cobalt">
              Demo races
            </a>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="inline-flex items-center gap-1.5 text-ink/75 transition-colors hover:text-cobalt"
            >
              <CircleHelp className="h-4 w-4" />
              How to play
            </button>
          </nav>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border-2 border-ink/15 bg-cream px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-ink sm:inline-flex">
              <Lock className="h-3 w-3" />
              Friends only
            </span>
            <Link href="/#create" className="btn-brick btn-brick--sm">
              Start a build
            </Link>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="btn-brick btn-brick--ghost btn-brick--sm md:hidden"
              aria-label="How to play"
            >
              <CircleHelp className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>
      <HowToPlay open={helpOpen} onOpenChange={setHelpOpen} />
    </>
  );
}
