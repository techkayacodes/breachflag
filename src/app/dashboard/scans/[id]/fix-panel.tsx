"use client";

import { useState } from "react";

const BUTTON =
  "rounded-lg px-4 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

// "Fix with your AI": one prompt to paste into the user's own coding agent.
// BreachFlag only reads the repository; the user's agent makes the changes.
export function FixPanel({ prompt, count }: { prompt: string; count: number }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setOpen(true); // clipboard blocked: show the text so it can be copied by hand
    }
  }

  return (
    <div className="mt-6 rounded-xl border border-zinc-700 p-5">
      <p className="font-medium">Fix {count === 1 ? "this issue" : `all ${count} issues`} with your AI</p>
      <p className="mt-1 text-sm text-zinc-400">
        Copy one prompt and paste it into Claude, Cursor, Lovable, Bolt, Replit or whatever builds your app. It lists
        every open issue, where it is and how to fix it. Scan again afterwards to check.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={copy} className={`${BUTTON} bg-white text-zinc-900 hover:bg-zinc-200`}>
          {copied ? "Copied" : "Copy fix prompt"}
        </button>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={`${BUTTON} border border-zinc-700 text-zinc-200 hover:bg-zinc-900`}
        >
          {open ? "Hide prompt" : "Show prompt"}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {copied ? "Fix prompt copied" : ""}
      </p>
      {open && (
        <textarea
          readOnly
          value={prompt}
          aria-label="Fix prompt"
          onFocus={(e) => e.currentTarget.select()}
          className="mt-4 h-72 w-full resize-y rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
        />
      )}
    </div>
  );
}
