// The BreachFlag mark: three matching chevrons, lightest at the back.
// The darkest piece is the site's red (Tailwind red-600); the others are lighter
// shades of the same red (red-500, red-400).
const PIECES: [number, string][] = [
  [16.5, "#f87171"],
  [32, "#ef4444"],
  [47.5, "#dc2626"],
];

export function LogoMark({ height = 16, className }: { height?: number; className?: string }) {
  const width = (height * 55) / 32;
  return (
    <svg aria-hidden="true" viewBox="4.5 16 55 32" width={width} height={height} className={className}>
      {PIECES.map(([a, fill]) => (
        <polygon
          key={a}
          points={`${a},16 ${a + 12},16 ${a},32 ${a + 12},48 ${a},48 ${a - 12},32`}
          fill={fill}
        />
      ))}
    </svg>
  );
}
