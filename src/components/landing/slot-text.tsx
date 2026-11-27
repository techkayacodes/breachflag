"use client";

import { useInView, usePrefersReducedMotion } from "./motion";

// Text that rolls into place like a slot machine reel when it scrolls into
// view. Each character spins through a few others and lands, left to right.

const DIGITS = "0123456789";
const LETTERS = "ABCDEFGHKMNPRSTVWXYZ";
const SPINS = 5;

function reel(ch: string, i: number) {
  const pool = /\d/.test(ch) ? DIGITS : /[a-z]/i.test(ch) ? LETTERS : null;
  if (!pool) return [ch];
  // Fixed per position so server and browser agree.
  const out: string[] = [];
  for (let k = 0; k < SPINS; k++) {
    const c = pool[(i * 7 + k * 3 + ch.charCodeAt(0)) % pool.length];
    out.push(/[a-z]/.test(ch) ? c.toLowerCase() : c);
  }
  return [...out, ch];
}

export function SlotText({ text, className = "" }: { text: string; className?: string }) {
  const [ref, inView] = useInView<HTMLSpanElement>(0.3);
  const reduced = usePrefersReducedMotion();
  const landed = inView || reduced;

  return (
    <span ref={ref} className={className} aria-label={text}>
      <span aria-hidden="true" className="inline-flex">
        {[...text].map((ch, i) => {
          const strip = reel(ch, i);
          if (strip.length === 1) return <span key={i} className="whitespace-pre">{ch}</span>;
          const shift = landed ? (strip.length - 1) / strip.length : 0;
          return (
            <span key={i} className="relative inline-block h-[1.1em] overflow-hidden align-bottom leading-[1.1]">
              {/* Keeps the final character's width, so spacing never jumps */}
              <span className="invisible">{ch}</span>
              <span
                className="absolute inset-x-0 top-0 flex flex-col items-center"
                style={{
                  transform: `translateY(-${shift * 100}%)`,
                  transition: reduced ? "none" : `transform 520ms cubic-bezier(0.2, 0.9, 0.25, 1) ${i * 45}ms`,
                }}
              >
                {strip.map((c, k) => (
                  <span key={k} className="block h-[1.1em]">
                    {c}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
