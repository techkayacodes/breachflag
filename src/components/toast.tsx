"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// A pop-up confirmation after a form is sent, such as "Saved". Actions
// redirect back with a code in the address (?status=saved); this shows the
// matching message, then tidies the code out of the address so a refresh
// doesn't show it again. Good news fades after a few seconds; problems stay
// until closed, since they usually say what to do next.

export type ToastMessages = Record<string, { text: string; bad?: boolean }>;

export function Toast({ param, messages }: { param: string; messages: ToastMessages }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const code = params.get(param);
  const [shown, setShown] = useState<{ text: string; bad?: boolean; id: number } | null>(null);
  const [seen, setSeen] = useState<string | null>(null);

  // A new code in the address: show its message (React's "adjust state when
  // a value changes" pattern, so there's no flash of the old state).
  if (code !== seen) {
    setSeen(code);
    const msg = code ? messages[code] : undefined;
    if (msg) setShown({ ...msg, id: (shown?.id ?? 0) + 1 });
  }

  // Then tidy the code out of the address.
  useEffect(() => {
    if (!code || !messages[code]) return;
    const next = new URLSearchParams(params.toString());
    next.delete(param);
    const query = next.toString();
    window.history.replaceState(null, "", `${pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, [code, messages, param, params, pathname]);

  useEffect(() => {
    if (!shown || shown.bad) return;
    const t = setTimeout(() => setShown(null), 4000);
    return () => clearTimeout(t);
  }, [shown]);

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center sm:inset-x-auto sm:right-6 sm:bottom-6">
      {shown && (
        <div
          key={shown.id}
          role={shown.bad ? "alert" : "status"}
          className={`pointer-events-auto flex max-w-sm items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-2xl animate-[toast-in_180ms_ease-out] motion-reduce:animate-none ${
            shown.bad ? "border-red-900 bg-red-950 text-red-100" : "border-zinc-700 bg-zinc-900 text-zinc-100"
          }`}
        >
          <span aria-hidden="true" className={`mt-0.5 ${shown.bad ? "text-red-400" : "text-green-400"}`}>
            {shown.bad ? "✕" : "✓"}
          </span>
          <p className="flex-1">
            <span className="sr-only">{shown.bad ? "Problem: " : "Done: "}</span>
            {shown.text}
          </p>
          <button
            type="button"
            onClick={() => setShown(null)}
            aria-label="Close"
            className="-mr-1 rounded px-1 text-zinc-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
