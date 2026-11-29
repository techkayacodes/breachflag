"use client";

// "Try a quick check first": the free `npx breachflag` check, as a line people
// paste into Claude, Cursor or any AI coding assistant, or run themselves.
// The box shows "[my app]" as a placeholder; the copied text says "my app",
// which works as it is when pasted in the app's own project.
import { useState } from "react";

const PROMPT = "Run npx breachflag on my app and fix everything high";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          // Clipboard blocked: the text is on screen to copy by hand.
        }
      }}
      aria-label={label}
      className="shrink-0 rounded-md px-2.5 py-1 text-xs text-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button"
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export function QuickCheck() {
  return (
    <div className="mt-8 max-w-[34rem] rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
      <p className="text-sm font-medium text-zinc-200">Want a quick check first? No sign-up.</p>
      <p className="mt-1 text-sm text-zinc-400">Paste this into Claude, Cursor or any AI coding assistant:</p>
      <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-black px-3 py-2.5">
        <code className="text-[13px] text-zinc-100">
          Run npx breachflag on <span className="text-red-400">[my app]</span> and fix everything high
        </code>
        <CopyButton text={PROMPT} label="Copy the prompt" />
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
        Or run it yourself in your app&rsquo;s folder:
        <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-[13px] text-zinc-200">npx breachflag</code>
        <CopyButton text="npx breachflag" label="Copy the command" />
      </p>
      <p className="mt-3 text-xs text-zinc-500">
        Needs Node.js. Getting &ldquo;command not found&rdquo;? Install it free from{" "}
        <a
          href="https://nodejs.org"
          target="_blank"
          rel="noopener noreferrer"
          className="text-zinc-300 underline underline-offset-2 hover:text-white"
        >
          nodejs.org
        </a>{" "}
        (about 2 minutes) and restart your AI assistant, or skip it and run the full scan with GitHub instead.
      </p>
    </div>
  );
}
