import { useEffect, useId, useRef, type ReactNode } from "react";

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

export function Modal({ open, onOpenChange, title, description, children, className = "" }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => { event.preventDefault(); onOpenChange(false); }}
      onClose={() => onOpenChange(false)}
      className={`w-[min(92vw,32rem)] rounded-xl border border-line bg-surface p-0 text-ink shadow-panel backdrop:bg-black/65 ${className}`}
    >
      <div className="border-b border-line px-5 py-4">
        <h2 id={titleId} className="text-base font-semibold">{title}</h2>
        {description ? <p id={descriptionId} className="mt-1 text-sm text-ink-secondary">{description}</p> : null}
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
