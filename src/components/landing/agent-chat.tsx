"use client";

import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo";
import { useClock, useInView, usePrefersReducedMotion } from "./motion";

// The MCP example chat. Types itself out once it scrolls into view.

type Item =
  | { kind: "you"; text: string }
  | { kind: "tool"; text: string; wait: number }
  | { kind: "reply"; node: ReactNode }
  | { kind: "pause"; ms: number };

const TOOLS = ["get_issues", "get_fix_prompt", "check_before_merge", "what_changed", "rescan"];

const TYPE_MS = 22; // per character
const LINE_MS = 130; // between reply lines

const SCRIPT: Item[] = [
  { kind: "you", text: "Anything from BreachFlag I should fix before launch?" },
  { kind: "pause", ms: 250 },
  { kind: "tool", text: 'breachflag.get_issues("my-saas-app")', wait: 700 },
  { kind: "reply", node: <p>3 high issues, 5 medium:</p> },
  { kind: "reply", node: <Row head issue="Issue" where="Where" /> },
  { kind: "reply", node: <Row issue="Profiles table readable by anyone" where="0001.sql:4" /> },
  { kind: "reply", node: <Row issue="AI chat endpoint has no limit" where="api/chat.ts" /> },
  { kind: "reply", node: <Row issue="Users can’t delete their account" where="" /> },
  { kind: "reply", node: <p className="mt-2">Want me to fix the profiles table first?</p> },
  { kind: "pause", ms: 600 },
  { kind: "you", text: "Yes, then ask BreachFlag to check again." },
  { kind: "pause", ms: 250 },
  { kind: "tool", text: 'breachflag.rescan("my-saas-app")', wait: 1100 },
  {
    kind: "reply",
    node: (
      <p>
        Fixed. BreachFlag rescanned: <span className="text-zinc-100">the profiles table is now private.</span>
      </p>
    ),
  },
];

// One row of the issues table the agent shows, like the markdown table it
// writes after running BreachFlag.
function Row({ issue, where, head = false }: { issue: string; where: string; head?: boolean }) {
  return (
    <span
      className={`mt-1 grid grid-cols-[3.5rem_1fr_auto] gap-3 border-b border-white/10 py-1 text-[12px] ${head ? "text-zinc-500" : "text-zinc-300"}`}
    >
      <span className={head ? "" : "text-red-500"}>{head ? "" : "● High"}</span>
      <span>{issue}</span>
      <span className="text-zinc-500">{where}</span>
    </span>
  );
}

// When each item starts and how long it takes.
const TIMED = (() => {
  let at = 300;
  return SCRIPT.map((item) => {
    const len = item.kind === "you" ? item.text.length * TYPE_MS : item.kind === "tool" ? item.wait : item.kind === "pause" ? item.ms : LINE_MS;
    const start = at;
    at += len;
    return { item, start, len };
  });
})();
const END = TIMED[TIMED.length - 1].start + TIMED[TIMED.length - 1].len;

function Prompt() {
  return <span className="text-zinc-500">&gt; </span>;
}

export function AgentChat() {
  const [ref, inView] = useInView<HTMLElement>(0.4);
  const reduced = usePrefersReducedMotion();
  const clock = useClock(inView && !reduced);
  const t = reduced ? END : Math.min(clock, END);

  return (
    <figure
      ref={ref}
      className="glass flex h-full flex-col overflow-hidden rounded-2xl font-mono text-[13px] leading-relaxed"
      aria-label="Example: a coding agent using BreachFlag"
    >
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3 font-sans text-[13px] text-zinc-500">
        Your coding agent
        <span className="flex items-center gap-1.5 text-xs">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-zinc-300" />
          BreachFlag connected, read-only
        </span>
      </figcaption>
      <div className="min-h-0 flex-1 overflow-hidden px-5 py-4">
        {TIMED.map(({ item, start, len }, i) => {
          if (item.kind === "pause") return null;
          const begun = t >= start;
          const finished = t >= start + len;
          const gap = i > 0 && (item.kind === "you" || item.kind === "tool" || (item.kind === "reply" && SCRIPT[i - 1].kind === "tool")) ? "mt-3" : "";

          if (item.kind === "you") {
            const n = Math.floor(Math.min(1, Math.max(0, (t - start) / len)) * item.text.length);
            return (
              <p key={i} className={`text-zinc-100 ${gap}`} style={{ visibility: begun ? "visible" : "hidden" }}>
                <Prompt />
                {item.text.slice(0, n)}
                {begun && !finished && <span className="ml-px inline-block h-[1.05em] w-[7px] translate-y-[2px] animate-pulse bg-zinc-300" aria-hidden="true" />}
                <span className="invisible">{item.text.slice(n)}</span>
              </p>
            );
          }
          if (item.kind === "tool") {
            return (
              <p key={i} className={`flex items-center gap-2 text-zinc-500 ${gap}`} style={{ visibility: begun ? "visible" : "hidden" }}>
                {finished ? (
                  <LogoMark height={9} />
                ) : (
                  <span aria-hidden="true" className="inline-block h-[9px] w-[15px] animate-pulse rounded-sm bg-red-500/40" />
                )}
                {item.text}
              </p>
            );
          }
          return (
            <div
              key={i}
              className={`text-zinc-300 transition-all duration-200 ${gap}`}
              style={{ opacity: begun ? 1 : 0, transform: begun ? "none" : "translateY(3px)" }}
            >
              {item.node}
            </div>
          );
        })}
      </div>
      <div className="border-t border-white/10 px-5 py-3 font-sans text-xs text-zinc-500">
        <p>Tools your agent can use</p>
        <p className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[11px]">
          {TOOLS.map((tool) => (
            <span key={tool} className="rounded border border-white/10 px-1.5 py-0.5 text-zinc-400">
              {tool}
            </span>
          ))}
        </p>
      </div>
    </figure>
  );
}
