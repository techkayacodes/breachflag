"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

// A form's submit button that shows it's working: a spinner and "Saving…"
// while the action runs, and can't be pressed twice. When a form has several
// buttons (name and value), only the one that was pressed shows the spinner.
export function SubmitButton({
  children,
  pending: pendingLabel,
  className,
  name,
  value,
}: {
  children: ReactNode;
  /** What the button says while it works, such as "Saving…". */
  pending?: string;
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending, data } = useFormStatus();
  const mine = pending && (!name || data?.get(name) === value);
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-busy={mine || undefined}
      className={`${className ?? ""} inline-flex items-center justify-center gap-2 transition active:scale-[0.97] disabled:cursor-wait ${pending && !mine ? "opacity-60" : ""}`}
    >
      {mine && <Spinner />}
      {mine && pendingLabel ? pendingLabel : children}
    </button>
  );
}

function Spinner() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" className="animate-spin motion-reduce:animate-none">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
