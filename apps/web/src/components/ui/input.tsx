import type { InputHTMLAttributes } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Input({ label, hint, error, id, className = "", ...props }: InputProps) {
  const inputId = id ?? (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, "-") : undefined);
  const messageId = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className="grid gap-1.5">
      {label ? <label htmlFor={inputId} className="text-xs font-medium text-ink-secondary">{label}</label> : null}
      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={messageId}
        className={`min-h-10 rounded-lg border bg-surface px-3 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-accent focus:outline-none ${error ? "border-danger" : "border-line"} ${className}`}
        {...props}
      />
      {error ? <p id={messageId} className="text-xs text-danger">{error}</p> : hint ? <p id={messageId} className="text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}
