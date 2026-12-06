import { lazy, Suspense } from "react";
import { Loader2 } from "lucide-react";
import type { BrickSceneProps } from "./BrickScene";

const BrickScene = lazy(() =>
  import("./BrickScene").then((module) => ({ default: module.BrickScene }))
);

export function LazyBrickScene(props: BrickSceneProps) {
  return (
    <Suspense
      fallback={
        <div
          className={`grid place-items-center bg-cream/40 ${props.className ?? "h-full w-full"}`}
          role="status"
          aria-label="Loading 3D brick preview"
        >
          <div className="flex flex-col items-center gap-2 text-muted-ink">
            <Loader2 className="h-6 w-6 animate-spin text-cobalt" />
            <span className="font-mono text-[10px] uppercase tracking-wider">Loading 3D bricks…</span>
          </div>
        </div>
      }
    >
      <BrickScene {...props} />
    </Suspense>
  );
}
