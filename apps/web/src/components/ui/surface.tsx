import type { HTMLAttributes } from "react";

interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Surface({ interactive = false, className = "", ...props }: SurfaceProps) {
  return (
    <div
      className={`rounded-xl border border-line bg-surface ${interactive ? "transition-colors hover:border-white/15 hover:bg-surface-raised" : ""} ${className}`}
      {...props}
    />
  );
}