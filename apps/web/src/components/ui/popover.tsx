import type { ReactNode } from "react";

interface PopoverProps {
  trigger: ReactNode;
  children: ReactNode;
  align?: "start" | "end";
  className?: string;
}

export function Popover({ trigger, children, align = "start", className = "" }: PopoverProps) {
  return (
    <details className={`group relative inline-block ${className}`}>
      <summary className="list-none [&::-webkit-details-marker]:hidden">{trigger}</summary>
      <div className={`absolute z-30 mt-2 min-w-48 rounded-lg border border-line bg-surface-raised p-2 shadow-panel ${align === "end" ? "right-0" : "left-0"}`}>
        {children}
      </div>
    </details>
  );
}
