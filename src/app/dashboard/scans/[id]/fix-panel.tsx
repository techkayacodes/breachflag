"use client";

import { useState, type ReactNode } from "react";

const BUTTON =
  "rounded-lg px-4 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

// "Fix with your AI": one prompt to paste into the user's own coding agent.
// BreachFlag only reads the repository; the user's agent makes the changes.
// `scanAgain` is the page's own scan button, shown as the last step.
export function FixPanel({ prompt, count, scanAgain }: { prompt: string; count: number; scanAgain?: ReactNode }) {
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
    <div className="glass mt-6 rounded-xl p-5">
      <p className="font-medium">Fix {count === 1 ? "this issue" : `all ${count} issues`} with your AI</p>
      <ol className="mt-3 space-y-1 text-sm text-zinc-400">
        <li>
          <span className="text-zinc-200">1.</span> Copy the prompt. It lists every open issue, where it is and how to fix it.
        </li>
        <li>
          <span className="text-zinc-200">2.</span> Paste it into Claude, Cursor, Lovable, Base44, Bolt or whatever builds your app,
          and let it make the changes.
        </li>
        <li>
          <span className="text-zinc-200">3.</span> Once the changes are pushed, scan again to see what&apos;s fixed.
        </li>
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-3">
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
        {scanAgain}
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
          className="mt-4 h-72 w-full resize-y glass-inset rounded-lg p-3 font-mono text-xs text-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
        />
      )}
    </div>
  );
}
