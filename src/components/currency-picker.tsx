"use client";

import { CURRENCIES, CURRENCY_NAMES, type Currency } from "@/lib/prices";

/** A row of currency buttons. */
export function CurrencyPicker({ value, onChange }: { value: Currency; onChange: (c: Currency) => void }) {
  return (
    <div role="radiogroup" aria-label="Currency" className="inline-flex flex-wrap gap-1 rounded-lg border border-zinc-800 p-1">
      {CURRENCIES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          onClick={() => onChange(c)}
          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 ${
            c === value ? "bg-white text-zinc-900" : "text-zinc-400 hover:text-white"
          }`}
        >
          {CURRENCY_NAMES[c]}
        </button>
      ))}
    </div>
  );
}
