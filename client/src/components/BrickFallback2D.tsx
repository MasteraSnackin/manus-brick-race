import { useMemo } from "react";
import { BrickSetData, colorHex, colorLabel } from "@shared/brick";

interface BrickFallback2DProps {
  data: BrickSetData;
  placedStepCount: number;
  activeStepIndex: number | null;
  ghostBrickIds?: string[];
  onGhostBrickClick?: (brickId: string) => void;
  ariaLabel?: string;
}

export function BrickFallback2D({
  data,
  placedStepCount,
  activeStepIndex,
  ghostBrickIds,
  onGhostBrickClick,
  ariaLabel = "2D brick build preview",
}: BrickFallback2DProps) {
  const stepByBrick = useMemo(() => {
    const map = new Map<string, number>();
    data.steps.forEach((step) => {
      step.brickIds.forEach((id) => map.set(id, step.index));
    });
    return map;
  }, [data.steps]);

  const ghostIds = useMemo(() => new Set(ghostBrickIds ?? []), [ghostBrickIds]);
  const unit = Math.max(7, Math.min(18, 460 / Math.max(data.grid.w, data.grid.d)));
  const centerX = (data.grid.w - 1) / 2;
  const centerY = (data.grid.d - 1) / 2;
  const centerZ = data.grid.h / 2;

  const visibleBricks = data.bricks
    .map((brick) => {
      const stepIndex = stepByBrick.get(brick.id) ?? -1;
      const active = stepIndex === activeStepIndex;
      const assembled = stepIndex >= 0 && stepIndex < placedStepCount;
      return { brick, stepIndex, active, assembled };
    })
    .filter(({ active, assembled, brick }) => active || assembled || ghostIds.has(brick.id))
    .sort(
      (a, b) =>
        a.brick.z - b.brick.z ||
        a.brick.x + a.brick.y - (b.brick.x + b.brick.y)
    );

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-2xl bg-cream/40"
      role="img"
      aria-label={`${ariaLabel}. A simplified 2D isometric view is shown because WebGL is unavailable.`}
    >
      <div className="absolute inset-0 grid place-items-center">
        <div className="relative h-full w-full">
          {visibleBricks.map(({ brick, active, assembled }) => {
            const left = `calc(50% + ${(brick.x - brick.y - (centerX - centerY)) * unit}px)`;
            const top = `calc(50% + ${
              ((brick.x + brick.y - centerX - centerY) * unit) / 2 -
              (brick.z - centerZ) * unit * 0.92
            }px)`;
            const isGhost = ghostIds.has(brick.id) && !assembled && !active;
            const className = `absolute h-[13px] w-[22px] -translate-x-1/2 -translate-y-1/2 rounded-[3px] border-2 ${
              active
                ? "animate-pulse border-ink ring-2 ring-sun"
                : isGhost
                  ? "border-dashed border-ink/45 opacity-55"
                  : "border-ink/50"
            }`;
            const style = {
              left,
              top,
              backgroundColor: colorHex(brick.color),
              zIndex: brick.z * 1000 + brick.x + brick.y,
            };
            const label = `${active ? "Place " : ""}${colorLabel(brick.color)} brick at ${brick.x + 1}, ${
              brick.y + 1
            }, layer ${brick.z + 1}`;

            if (active && onGhostBrickClick) {
              return (
                <button
                  key={brick.id}
                  type="button"
                  aria-label={label}
                  title={label}
                  onClick={() => onGhostBrickClick(brick.id)}
                  className={className}
                  style={style}
                >
                  <span className="pointer-events-none absolute left-1 top-[-5px] h-[5px] w-[18px] rounded-t-[3px] border-x-2 border-t-2 border-ink/40 bg-white/20" />
                </button>
              );
            }
            return (
              <span key={brick.id} aria-hidden="true" className={className} style={style}>
                <span className="pointer-events-none absolute left-1 top-[-5px] h-[5px] w-[18px] rounded-t-[3px] border-x-2 border-t-2 border-ink/40 bg-white/20" />
              </span>
            );
          })}
        </div>
      </div>
      <span className="absolute bottom-2 left-2 rounded-full border-2 border-ink/20 bg-paper/90 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-muted-ink">
        2D fallback · {placedStepCount}/{data.steps.length} steps
      </span>
    </div>
  );
}
