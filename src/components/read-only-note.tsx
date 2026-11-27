// One line, used wherever we ask for access: BreachFlag only ever reads.
export function ReadOnlyNote({ className = "" }: { className?: string }) {
  return (
    <p className={`flex items-center gap-2 text-sm text-zinc-400 ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="3" y="7" width="10" height="7" rx="1.5" />
        <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
      </svg>
      Read-only. BreachFlag never changes your code, database or settings.
    </p>
  );
}
