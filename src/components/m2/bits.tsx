import type { ReactNode } from "react";
import { Info, Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";

export function AiLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 font-mono text-xs text-muted-foreground", className)}>
      <Sparkles aria-hidden className="size-3.5" />
      {children}
    </span>
  );
}

export function DemoNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <Info aria-hidden className="size-3.5 shrink-0" />
      {children}
    </p>
  );
}

const PALETTE = ["#2b4cff", "#4a6584", "#e8643c", "#1f9d6b", "#c9a227", "#8a4fd8"];

// Anonymous avatar: same seed always gives the same shapes, so no photo is needed for blind matching.
export function GeoAvatar({ seed, className }: { seed: number; className?: string }) {
  const c = (n: number) => PALETTE[(seed * (n + 7)) % PALETTE.length];
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={cn("rounded-full", className)}>
      <rect width="40" height="40" fill={c(0)} />
      <circle cx={10 + (seed % 20)} cy={12 + (seed % 16)} r="11" fill={c(1)} />
      <rect x={(seed * 3) % 22} y="22" width="18" height="18" fill={c(2)} transform={`rotate(${seed % 90} 20 20)`} />
    </svg>
  );
}
