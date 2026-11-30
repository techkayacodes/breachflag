"use client";

import { useState } from "react";

// Copies text and says so: the label changes to "Copied ✓" for a moment.
export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          // Clipboard blocked: the text is on screen to copy by hand.
        }
      }}
      className={`shrink-0 rounded-md px-2.5 py-1 text-xs transition active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button ${done ? "text-green-300" : "text-zinc-300"} ${className ?? ""}`}
    >
      <span aria-live="polite">{done ? "Copied ✓" : label}</span>
    </button>
  );
}
